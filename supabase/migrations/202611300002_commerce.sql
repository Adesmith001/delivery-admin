create function public.quote_order(p_lines jsonb,p_address_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare a addresses; z zones; l jsonb; p products; m modifiers; qty integer; unit integer; total bigint:=0; selections jsonb; result jsonb:='[]'; seen text[]:='{}'; mid text;
begin
 perform require_user();
 select * into a from addresses where id=p_address_id and customer_id=auth.uid(); if not found then raise exception 'Address unavailable'; end if;
 select * into z from zones where active and distance_m(lat,lng,a.lat,a.lng)<=radius_m order by fee_kobo,id limit 1; if not found then raise exception 'Outside delivery area'; end if;
 if jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines) not between 1 and 50 then raise exception 'Basket must contain 1 to 50 lines'; end if;
 for l in select value from jsonb_array_elements(p_lines) loop
   qty:=(l->>'quantity')::integer; if qty is null or qty not between 1 and 99 then raise exception 'Invalid quantity'; end if;
   if (l->>'product_id')=any(seen) then raise exception 'Combine product quantities before checkout'; end if; seen:=array_append(seen,l->>'product_id');
   select * into p from products where id=l->>'product_id' and active; if not found or p.stock<qty then raise exception 'Product unavailable or insufficient stock'; end if;
   unit:=p.price_kobo; selections:='[]';
   if l ? 'modifier_ids' and jsonb_typeof(l->'modifier_ids')<>'array' then raise exception 'Invalid modifiers'; end if;
   for mid in select distinct value from jsonb_array_elements_text(coalesce(l->'modifier_ids','[]')) loop
     select * into m from modifiers where id=mid::uuid and product_id=p.id and active; if not found then raise exception 'Modifier unavailable'; end if;
     unit:=unit+m.price_kobo; selections:=selections||jsonb_build_array(jsonb_build_object('id',m.id,'name',m.name,'price_kobo',m.price_kobo));
   end loop;
   total:=total+unit::bigint*qty; if total>100000000 then raise exception 'Order exceeds maximum amount'; end if;
   result:=result||jsonb_build_array(jsonb_build_object('product_id',p.id,'name',p.name,'quantity',qty,'unit_kobo',unit,'modifiers',selections));
 end loop;
 return jsonb_build_object('lines',result,'subtotal_kobo',total,'fee_kobo',z.fee_kobo,'total_kobo',total+z.fee_kobo,'zone_id',z.id);
end $$;
create function public.place_order(p_lines jsonb,p_address_id uuid,p_payment_method text,p_request_id uuid,p_expected_total_kobo integer default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare q jsonb; a addresses; o orders; l jsonb; uid uuid:=require_user();
begin
 if p_request_id is null or p_payment_method not in ('cash','bachs') then raise exception 'Invalid checkout request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||p_request_id::text,0));
 select * into o from orders where customer_id=uid and request_id=p_request_id; if found then return to_jsonb(o); end if;
 perform 1 from products where id in(select value->>'product_id' from jsonb_array_elements(p_lines)) order by id for update;
 q:=quote_order(p_lines,p_address_id); select * into a from addresses where id=p_address_id;
 if p_expected_total_kobo is not null and (q->>'total_kobo')::integer<>p_expected_total_kobo then raise exception 'Prices changed; review the updated quote'; end if;
 insert into orders(customer_id,request_id,status,payment_method,subtotal_kobo,fee_kobo,total_kobo,address,reserved_until)
 values(uid,p_request_id,case when p_payment_method='cash' then 'placed' else 'awaiting_payment' end,p_payment_method,(q->>'subtotal_kobo')::integer,(q->>'fee_kobo')::integer,(q->>'total_kobo')::integer,to_jsonb(a),case when p_payment_method='bachs' then now()+interval '15 minutes' end) returning * into o;
 insert into order_secrets values(o.id,lpad(floor(random()*1000000)::text,6,'0'));
 for l in select value from jsonb_array_elements(q->'lines') loop
   update products set stock=stock-(l->>'quantity')::integer where id=l->>'product_id';
   insert into order_items(order_id,product_id,name,quantity,unit_kobo,modifiers) values(o.id,l->>'product_id',l->>'name',(l->>'quantity')::integer,(l->>'unit_kobo')::integer,l->'modifiers');
 end loop;
 if p_payment_method='bachs' then insert into payments(order_id) values(o.id); end if;
 return to_jsonb(o);
end $$;
create function public.release_stock(p_order_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if exists(select 1 from orders where id=p_order_id and not stock_released for update) then
 update products p set stock=p.stock+i.quantity from order_items i where i.order_id=p_order_id and i.product_id=p.id;
 update orders set stock_released=true where id=p_order_id;
 end if;
end $$;
create function public.cancel_order(p_order_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare o orders;
begin
 perform require_user(); select * into o from orders where id=p_order_id for update;
 if not found or not(o.customer_id=auth.uid() or is_staff()) then raise exception 'Order unavailable'; end if;
 if o.status='cancelled' then return to_jsonb(o); end if;
 if not(o.status in ('placed','awaiting_payment') or (is_staff() and o.status in ('preparing','ready'))) then raise exception 'Order can no longer be cancelled'; end if;
 perform release_stock(o.id);
 update offers set status='cancelled' where order_id=o.id and status='pending';
 update orders set status='cancelled',payment_status=case when payment_status='paid' then 'refund_required' else payment_status end,updated_at=now() where id=o.id returning * into o;
 return to_jsonb(o);
end $$;
create function public.track_order(p_order_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare o orders; loc jsonb; data jsonb;
begin
 perform require_user(); select * into o from orders where id=p_order_id;
 if not found or not(o.customer_id=auth.uid() or coalesce(o.rider_id=auth.uid(),false) or is_staff()) then raise exception 'Order unavailable'; end if;
 data:=to_jsonb(o);
 if o.customer_id=auth.uid() then data:=data||jsonb_build_object('pin',(select pin from order_secrets where order_id=o.id)); end if;
 if o.status='picked_up' or is_staff() then select to_jsonb(r) into loc from rider_locations r where rider_id=o.rider_id; end if;
 return jsonb_build_object('order',data,'location',loc);
end $$;
create function public.set_profile(p_user_id uuid,p_name text,p_phone text,p_role text,p_active boolean) returns void language plpgsql security definer set search_path=public as $$
begin
 if not is_manager() then raise exception 'Manager access required'; end if;
 if p_user_id=auth.uid() and (p_role<>'manager' or not p_active) then raise exception 'Cannot remove your own manager access'; end if;
 update profiles set name=p_name,phone=p_phone,role=p_role,active=p_active where id=p_user_id;
 if p_role='rider' then insert into riders(id) values(p_user_id) on conflict do nothing; end if;
 if p_role<>'rider' or not p_active then update riders set available=false where id=p_user_id; end if;
end $$;
revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on function is_staff(),is_manager(),require_user(),distance_m(double precision,double precision,double precision,double precision) to authenticated;
grant execute on function quote_order(jsonb,uuid),place_order(jsonb,uuid,text,uuid,integer),cancel_order(uuid),track_order(uuid),set_profile(uuid,text,text,text,boolean) to authenticated;
grant execute on all functions in schema public to service_role;
