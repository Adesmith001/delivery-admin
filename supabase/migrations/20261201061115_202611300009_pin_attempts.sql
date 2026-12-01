create or replace function public.transition_order(p_order_id uuid,p_status text,p_pin text default null,p_cash_collected boolean default false) returns jsonb language plpgsql security definer set search_path=public as $$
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
   if p_pin is distinct from expected then
     update orders set pin_attempts=pin_attempts+1,status=case when pin_attempts>=4 then 'delivery_exception' else status end,exception_reason=case when pin_attempts>=4 then 'PIN verification failed five times. Staff resolution required.' else exception_reason end where id=o.id;
     return jsonb_build_object('error','Delivery PIN is incorrect. After five attempts, contact staff.');
   end if;
 end if;
 update orders set status=p_status,cash_collected=(cash_collected or (p_status='delivered' and payment_method='cash')),payment_status=case when p_status='delivered' and payment_method='cash' then 'collected' else payment_status end,updated_at=now() where id=o.id returning * into o;
 insert into notification_outbox(user_id,title,body,order_id) values(o.customer_id,'Order update','Your order is now '||replace(p_status,'_',' ')||'.',o.id);
 return to_jsonb(o);
end $$;

