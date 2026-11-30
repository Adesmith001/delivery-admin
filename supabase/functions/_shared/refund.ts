export function refundDisposition(payment:{status:string;is_refundable:boolean|null;payment_method:string|null;refunds?:readonly string[]|null}){
 if(['refunded','auto_refunded'].includes(payment.status))return 'complete';
 if(payment.is_refundable===true)return 'api';
 if(['NGN_BANK_TRANSFER','BANK_TRANSFER'].includes(payment.payment_method??'')&&['succeeded','accepted','underpaid','overpaid'].includes(payment.status)&&!payment.refunds?.length)return 'manual';
 return 'review';
}
