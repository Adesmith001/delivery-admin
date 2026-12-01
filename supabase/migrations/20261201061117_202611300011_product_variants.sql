create or replace function public.quote_order(p_lines jsonb,p_address_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare a addresses; z zones; l jsonb; p products; m modifiers; qty integer; unit integer; total bigint:=0; selections jsonb; result jsonb:='[]'; seen text[]:='{}'; mid text;
begin
 perform require_user();
 select * into a from addresses where id=p_address_id and customer_id=auth.uid(); if not found then raise exception 'Address unavailable'; end if;
 select * into z from zones where active and distance_m(lat,lng,a.lat,a.lng)<=radius_m order by fee_kobo,id limit 1; if not found then raise exception 'Outside delivery area'; end if;
 if jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines) not between 1 and 50 then raise exception 'Basket must contain 1 to 50 lines'; end if;
 for l in select value from jsonb_array_elements(p_lines) loop
   qty:=(l->>'quantity')::integer; if qty is null or qty not between 1 and 99 then raise exception 'Invalid quantity'; end if;

   select * into p from products where id=l->>'product_id' and active; if not found or p.stock<(select sum((value->>'quantity')::integer) from jsonb_array_elements(p_lines) where value->>'product_id'=p.id) then raise exception 'Product unavailable or insufficient stock'; end if;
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
create or replace function public.release_stock(p_order_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if exists(select 1 from orders where id=p_order_id and not stock_released for update) then
 update products p set stock=p.stock+i.quantity from (select product_id,sum(quantity)::integer quantity from order_items where order_id=p_order_id group by product_id) i where i.product_id=p.id;
 update orders set stock_released=true where id=p_order_id;
 end if;
end $$;
revoke execute on function release_stock(uuid) from public;
grant execute on function release_stock(uuid) to service_role;

