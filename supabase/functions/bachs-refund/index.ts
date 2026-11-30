import {account,bachs,checked,json,serve} from '../_shared/http.ts';
serve(async request=>{
 const {client}=await account(request,['manager']);const {order_id}=await request.json();
 const order=checked(await client.from('orders').select('*').eq('id',order_id).single());
 if(!['refund_required','refund_failed','underpaid'].includes(order.payment_status))throw new Error('Refund is not pending');
 const payment=checked(await client.rpc('prepare_refund',{p_order_id:order_id}));
 if(!payment.charge_id)throw new Error('No payment charge has been recorded');
 const detail=await bachs(`/payments/${encodeURIComponent(payment.charge_id)}`);
 if(!detail.is_refundable){
  checked(await client.from('orders').update({payment_status:'manual_reimbursement'}).eq('id',order_id));
  return json({manual_required:true});
 }
 const reference=payment.refund_reference;
 const result=await bachs('/refunds',{charge_id:payment.charge_id,reference,idempotency_key:reference,reason:'Order cancellation or payment exception'},reference);
 if(!result.refund_id)throw new Error('Refund response missing refund id');
 checked(await client.rpc('finish_refund',{p_order_id:order_id,p_refund_id:result.refund_id}));
 return json({refund_id:result.refund_id,status:'processing'});
});
