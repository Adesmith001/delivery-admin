create function public.operations_summary() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
 if not is_staff() then raise exception 'Staff access required'; end if;
 return (select jsonb_build_object(
  'open_count',count(*) filter(where status not in ('delivered','cancelled')),
  'exception_count',count(*) filter(where status in ('payment_exception','delivery_exception')),
  'open_over_40min_count',count(*) filter(where status not in ('delivered','cancelled') and created_at<now()-interval '40 minutes'),
  'unreconciled_cash_kobo',coalesce(sum(total_kobo) filter(where cash_collected and not cash_reconciled),0),
  'pending_refund_count',count(*) filter(where payment_status in ('refund_required','refund_processing','refund_failed','underpaid','manual_reimbursement'))
 ) from orders);
end $$;
revoke execute on function operations_summary() from public,anon,authenticated;
grant execute on function operations_summary() to authenticated,service_role;
