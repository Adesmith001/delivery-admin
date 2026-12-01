create function public.set_rider_availability(p_available boolean) returns void language plpgsql security definer set search_path=public as $$
begin
 perform require_user(); if not exists(select 1 from profiles where id=auth.uid() and role='rider') then raise exception 'Rider access required'; end if;
 insert into riders(id,available,heartbeat_at) values(auth.uid(),p_available,now()) on conflict(id) do update set available=excluded.available,heartbeat_at=now();
end $$;
create function public.update_location(p_lat double precision,p_lng double precision,p_accuracy double precision) returns void language plpgsql security definer set search_path=public as $$
begin
 perform require_user(); if not exists(select 1 from riders where id=auth.uid() and available) then raise exception 'Go online to share your location'; end if;
 if p_accuracy is null or p_lat is null or p_lng is null then raise exception 'Invalid coordinates'; end if;
 insert into rider_locations values(auth.uid(),p_lat,p_lng,p_accuracy,now()) on conflict(rider_id) do update set lat=excluded.lat,lng=excluded.lng,accuracy=excluded.accuracy,recorded_at=now();
 update riders set heartbeat_at=now() where id=auth.uid();
end $$;
create function public.assign_rider(p_order_id uuid,p_rider_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare o orders;
begin
 if not is_staff() then raise exception 'Staff access required'; end if;
 select * into o from orders where id=p_order_id for update;
 if not found or o.status not in ('placed','preparing','ready') then raise exception 'Order cannot be assigned'; end if;
 perform 1 from riders r join profiles p on p.id=r.id where r.id=p_rider_id and r.available and p.active and p.role='rider' for update of r;
 if not found then raise exception 'Rider unavailable'; end if;
 if exists(select 1 from orders where rider_id=p_rider_id and id<>p_order_id and status in ('placed','preparing','ready','picked_up')) then raise exception 'Rider has an active delivery'; end if;
 update offers set status='cancelled' where (order_id=p_order_id or rider_id=p_rider_id) and status='pending';
 update orders set rider_id=p_rider_id,updated_at=now() where id=p_order_id returning * into o;
 insert into notification_outbox(user_id,title,body,order_id) values(p_rider_id,'Delivery assigned','A delivery has been assigned to you.',o.id);
 return to_jsonb(o);
end $$;
create function public.respond_offer(p_offer_id uuid,p_accept boolean) returns jsonb language plpgsql security definer set search_path=public as $$
declare f offers; o orders;
begin
 perform require_user();
 -- Lock order before offer, matching dispatcher lock order.
 select * into o from orders where id=(select order_id from offers where id=p_offer_id and rider_id=auth.uid()) for update;
 select * into f from offers where id=p_offer_id and rider_id=auth.uid() for update;
 if not found then raise exception 'Offer unavailable'; end if;
 if f.status='accepted' and o.rider_id=auth.uid() then return to_jsonb(o); end if;
 if f.status<>'pending' or f.expires_at<=now() then raise exception 'Offer expired'; end if;
 if not p_accept then update offers set status='declined' where id=f.id; return null; end if;
 perform 1 from riders where id=auth.uid() and available for update;
 if not found or o.status<>'ready' or o.rider_id is not null then raise exception 'Delivery unavailable'; end if;
 if exists(select 1 from orders where rider_id=auth.uid() and status in ('placed','preparing','ready','picked_up')) then raise exception 'You already have an active delivery'; end if;
 update orders set rider_id=auth.uid(),updated_at=now() where id=o.id returning * into o;
 update offers set status='accepted' where id=f.id;
 return to_jsonb(o);
end $$;
create function public.transition_order(p_order_id uuid,p_status text,p_pin text default null,p_cash_collected boolean default false) returns jsonb language plpgsql security definer set search_path=public as $$
declare o orders; expected text;
begin
 perform require_user(); select * into o from orders where id=p_order_id for update;
 if not found then raise exception 'Order unavailable'; end if;
 if p_status in ('preparing','ready') then
   if not is_staff() then raise exception 'Staff access required'; end if;
   expected:=case p_status when 'preparing' then 'placed' else 'preparing' end;
 elsif p_status in ('picked_up','delivered','delivery_exception') then
   if o.rider_id is distinct from auth.uid() then raise exception 'Assigned rider access required'; end if;
   expected:=case when p_status='picked_up' then 'ready' else 'picked_up' end;
 else raise exception 'Invalid order transition'; end if;
 if o.status=p_status then return to_jsonb(o); end if;
 if o.status<>expected then raise exception 'Order state changed; refresh and retry'; end if;
 if p_status='delivered' then
   if o.payment_method='cash' and not coalesce(p_cash_collected,false) then raise exception 'Confirm the full cash amount was collected'; end if;
   select pin into expected from order_secrets where order_id=o.id;
   if p_pin is distinct from expected then raise exception 'Delivery PIN is incorrect'; end if;
 end if;
 update orders set status=p_status,cash_collected=(cash_collected or (p_status='delivered' and payment_method='cash')),payment_status=case when p_status='delivered' and payment_method='cash' then 'collected' else payment_status end,updated_at=now() where id=o.id returning * into o;
 insert into notification_outbox(user_id,title,body,order_id) values(o.customer_id,'Order update','Your order is now '||replace(p_status,'_',' ')||'.',o.id);
 return to_jsonb(o);
end $$;
create function public.reconcile_cash(p_order_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare o orders;
begin
 if not is_manager() then raise exception 'Manager access required'; end if;
 update orders set cash_reconciled=true,updated_at=now() where id=p_order_id and payment_method='cash' and cash_collected returning * into o;
 if not found then raise exception 'Collected cash order required'; end if; return to_jsonb(o);
end $$;
create function public.resolve_exception(p_order_id uuid,p_reason text,p_status text) returns jsonb language plpgsql security definer set search_path=public as $$
declare o orders;
begin
 if not is_staff() or length(trim(p_reason))<8 then raise exception 'Staff access and explanation required'; end if;
 select * into o from orders where id=p_order_id for update;
 if not found or o.status<>'delivery_exception' or p_status not in ('cancelled','delivered') then raise exception 'Invalid resolution'; end if;
 update orders set status=p_status,exception_reason=p_reason,payment_status=case when p_status='cancelled' and payment_status='paid' then 'refund_required' when p_status='delivered' and payment_method='cash' then 'collected' else payment_status end,cash_collected=(cash_collected or (p_status='delivered' and payment_method='cash')),updated_at=now() where id=o.id returning * into o;
 -- Returned food is not automatically restocked. Staff record usable inventory separately.
 return to_jsonb(o);
end $$;
revoke execute on all functions in schema public from public;
grant execute on function set_rider_availability(boolean),update_location(double precision,double precision,double precision),assign_rider(uuid,uuid),respond_offer(uuid,boolean),transition_order(uuid,text,text,boolean),reconcile_cash(uuid),resolve_exception(uuid,text,text) to authenticated;
grant execute on all functions in schema public to service_role;


