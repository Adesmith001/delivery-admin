create function public.expire_reservations() returns integer language plpgsql security definer set search_path=public as $$
declare o orders; n integer:=0;
begin
 for o in select * from orders where status='awaiting_payment' and reserved_until<=now() for update skip locked loop
   perform release_stock(o.id);
   update orders set status='cancelled',payment_status='expired',updated_at=now() where id=o.id;
   n:=n+1;
 end loop; return n;
end $$;
create function public.apply_payment_event(p_id text,p_type text,p_data jsonb) returns void language plpgsql security definer set search_path=public as $$
declare p payments; o orders; amount numeric; currency text;
begin
 insert into payment_events(id,event_type,payload) values(p_id,p_type,p_data) on conflict do nothing;
 if not found then return; end if;
 select * into p from payments where checkout_id=p_data->>'checkout_id' or charge_id=p_data->>'charge_id' or refund_id=p_data->>'refund_id' for update;
 if not found then raise exception 'Unknown checkout or charge; retry after checkout reconciliation'; end if;
 select * into o from orders where id=p.order_id for update;
 if p_type in ('collection.succeeded','checkout.completed') then
   if p_type='checkout.completed' and not(p_data ? 'amount') then
     -- Checkout completion alone may omit payment values. Await collection.succeeded.
     return;
   end if;
   amount:=(p_data->>'amount')::numeric; currency:=p_data->>'currency';
   if amount is null or currency is distinct from 'NGN' or amount*100<>o.total_kobo then
     if o.payment_status in ('paid','refunded','refund_required','refund_processing','reimbursed') then return; end if;
     perform release_stock(o.id);
     update orders set payment_status='amount_mismatch',status='payment_exception',updated_at=now() where id=o.id;
     return;
   end if;
   update payments set charge_id=coalesce(p_data->>'charge_id',charge_id),provider_status='succeeded',updated_at=now() where order_id=o.id;
   if o.payment_status in ('paid','refund_required','refunded','manual_reimbursement','reimbursed') then return; end if;
   if o.status<>'awaiting_payment' or o.reserved_until<=now() or o.stock_released then
     perform release_stock(o.id);
     update orders set status='payment_exception',payment_status='refund_required',updated_at=now() where id=o.id;
   else update orders set status='placed',payment_status='paid',reserved_until=null,updated_at=now() where id=o.id; end if;
 elsif p_type='collection.underpaid' then
   update payments set charge_id=coalesce(p_data->>'charge_id',charge_id),provider_status='underpaid',updated_at=now() where order_id=o.id;
   if o.payment_status<>'paid' then perform release_stock(o.id); update orders set status='payment_exception',payment_status='underpaid',updated_at=now() where id=o.id; end if;
 elsif p_type in ('collection.failed','checkout.expired') then
   if o.status='awaiting_payment' then perform release_stock(o.id); update orders set status='cancelled',payment_status='failed',updated_at=now() where id=o.id; end if;
 elsif p_type like 'refund.%' then
   if p.refund_status='paid' then return; end if;
   update payments set refund_status=case p_type when 'refund.paid' then 'paid' when 'refund.failed' then 'failed' else 'processing' end,updated_at=now() where order_id=o.id;
   update orders set payment_status=case p_type when 'refund.paid' then 'refunded' when 'refund.failed' then 'refund_failed' else 'refund_processing' end,updated_at=now() where id=o.id;
 end if;
end $$;
create function public.record_reimbursement(p_order_id uuid,p_reference text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not is_manager() or length(trim(p_reference))<5 then raise exception 'Manager access and reimbursement reference required'; end if;
 update orders set payment_status='reimbursed',updated_at=now() where id=p_order_id and payment_status='manual_reimbursement';
 if not found then raise exception 'Manual reimbursement is not pending'; end if;
 insert into audit_events(actor_id,entity_id,action,details) values(auth.uid(),p_order_id::text,'manual_reimbursement',jsonb_build_object('reference',p_reference));
end $$;
revoke execute on all functions in schema public from public;
grant execute on function record_reimbursement(uuid,text) to authenticated;
grant execute on all functions in schema public to service_role;
