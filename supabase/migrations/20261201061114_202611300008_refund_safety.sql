create function public.prepare_refund(p_order_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare p payments; o orders;
begin
 select * into o from orders where id=p_order_id for update;
 if not found or o.payment_status not in ('refund_required','refund_failed','underpaid') then raise exception 'Refund is not pending'; end if;
 select * into p from payments where order_id=p_order_id for update;
 if p.charge_id is null then raise exception 'Payment charge missing'; end if;
 if p.refund_reference is null or p.refund_status='failed' then
   update payments set refund_reference=gen_random_uuid(),refund_status='creating' where order_id=p_order_id returning * into p;
 end if;
 return to_jsonb(p);
end $$;
create function public.finish_refund(p_order_id uuid,p_refund_id text) returns void language plpgsql security definer set search_path=public as $$
begin
 perform 1 from orders where id=p_order_id for update;
 update payments set refund_id=p_refund_id,refund_status=case when refund_status in ('paid','failed') then refund_status else 'processing' end where order_id=p_order_id;
 update orders set payment_status='refund_processing' where id=p_order_id and payment_status in ('refund_required','underpaid','refund_failed');
end $$;
revoke execute on function prepare_refund(uuid),finish_refund(uuid,text) from public;
grant execute on function prepare_refund(uuid),finish_refund(uuid,text) to service_role;
