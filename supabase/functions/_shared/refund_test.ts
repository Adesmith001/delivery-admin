import {refundDisposition} from './refund.ts';
Deno.test('refund eligibility preserves existing provider refunds and pending payments',()=>{
 const base={status:'succeeded',is_refundable:false,payment_method:'NGN_BANK_TRANSFER'};
 for(const [payment,expected] of [
  [base,'manual'],
  [{...base,status:'processing'},'review'],
  [{...base,status:'refunded'},'complete'],
  [{...base,status:'auto_refunded'},'complete'],
  [{...base,refunds:['ref_existing']},'review'],
  [{...base,payment_method:'NGN_CARD'},'review'],
  [{...base,is_refundable:true,payment_method:'NGN_CARD'},'api'],
 ] as const){if(refundDisposition(payment)!==expected)throw new Error(`Incorrect disposition for ${JSON.stringify(payment)}`);}
});
