create or replace function public.apply_payment_event(p_id text,p_type text,p_data jsonb) returns void language plpgsql security definer set search_path=public as $$
declare p payments; o orders; amount numeric; currency text;
begin
 insert into payment_events(id,event_type,payload) values(p_id,p_type,p_data) on conflict do nothing;
 if not found then return; end if;
 select * into p from payments where checkout_id=p_data->>'checkout_id' or charge_id=p_data->>'charge_id' or refund_id=p_data->>'refund_id';
 if not found then raise exception 'Unknown checkout or charge; retry after checkout reconciliation'; end if;
 select * into o from orders where id=p.order_id for update;
 select * into p from payments where order_id=o.id for update;
 if p_type in ('collection.succeeded','checkout.completed') then
   if p_type='checkout.completed' then
     if p_data->>'payment_status' is distinct from 'paid' or p_data->'charge'->>'status' is distinct from 'succeeded' then return; end if;
     p_data:=p_data||jsonb_build_object('charge_id',p_data->'charge'->>'id');
   end if;
   amount:=(p_data->>'amount')::numeric; currency:=p_data->>'currency';
   if amount is null or currency is distinct from 'NGN' or amount*100<>o.total_kobo or (p_type='collection.succeeded' and upper(coalesce(p_data->>'status',''))<>'SUCCEEDED') then
     if o.payment_status in ('paid','refunded','refund_required','refund_processing','refund_failed','manual_reimbursement','reimbursed') then return; end if;
     perform release_stock(o.id);
     update payments set charge_id=coalesce(p_data->>'charge_id',charge_id),provider_status='amount_mismatch',updated_at=now() where order_id=o.id;
     update orders set payment_status='refund_required',status='payment_exception',exception_reason='Paid amount or currency differs from order quote',updated_at=now() where id=o.id;
     return;
   end if;
   update payments set charge_id=coalesce(p_data->>'charge_id',charge_id),provider_status='succeeded',updated_at=now() where order_id=o.id;
   if o.payment_status in ('paid','refund_required','refunded','refund_processing','refund_failed','manual_reimbursement','reimbursed') then return; end if;
   if o.status<>'awaiting_payment' or o.reserved_until<=now() or o.stock_released then
     perform release_stock(o.id);
     update orders set status='payment_exception',payment_status='refund_required',updated_at=now() where id=o.id;
   else update orders set status='placed',payment_status='paid',reserved_until=null,updated_at=now() where id=o.id; end if;
 elsif p_type='collection.underpaid' then
   if o.payment_status in ('paid','refund_required','refunded','refund_processing','refund_failed','manual_reimbursement','reimbursed') then return; end if;
   update payments set charge_id=coalesce(p_data->>'charge_id',charge_id),provider_status='underpaid',updated_at=now() where order_id=o.id;
   perform release_stock(o.id);
   update orders set status='payment_exception',payment_status='underpaid',updated_at=now() where id=o.id;
 elsif p_type='collection.failed' then
   if o.status='awaiting_payment' then update payments set provider_status='attempt_failed',updated_at=now() where order_id=o.id; end if;
 elsif p_type='checkout.expired' then
   if o.status='awaiting_payment' then perform release_stock(o.id); update orders set status='cancelled',payment_status='failed',updated_at=now() where id=o.id; end if;
 elsif p_type like 'refund.%' then
   if p.refund_status='paid' then return; end if;
   if p.refund_status='failed' and p_type='refund.created' then return; end if;
   if p.refund_reference is not null and p_data ? 'reference' and p_data->>'reference'<>p.refund_reference::text then return; end if;
   update payments set refund_id=coalesce(p_data->>'refund_id',refund_id),refund_status=case p_type when 'refund.paid' then 'paid' when 'refund.failed' then 'failed' else 'processing' end,updated_at=now() where order_id=o.id;
   update orders set payment_status=case p_type when 'refund.paid' then 'refunded' when 'refund.failed' then 'refund_failed' else 'refund_processing' end,updated_at=now() where id=o.id;
 end if;
end $$;
create or replace function public.finish_refund(p_order_id uuid,p_refund_id text) returns void language plpgsql security definer set search_path=public as $$
declare p payments;
begin
 perform 1 from orders where id=p_order_id for update;
 update payments set refund_id=p_refund_id,refund_status=case when refund_status in ('paid','failed') then refund_status else 'processing' end where order_id=p_order_id returning * into p;
 update orders set payment_status=case p.refund_status when 'paid' then 'refunded' when 'failed' then 'refund_failed' else 'refund_processing' end
 where id=p_order_id and payment_status<>'reimbursed';
end $$;
revoke execute on function apply_payment_event(text,text,jsonb),finish_refund(uuid,text) from public;
grant execute on function apply_payment_event(text,text,jsonb),finish_refund(uuid,text) to service_role;
