import {admin,checked,env,json,serve} from '../_shared/http.ts';
import {verifySignature} from '../_shared/signature.ts';
serve(async request=>{
 const raw=await request.text();
 if(!await verifySignature(raw,request.headers.get('X-Bachs-Signature-V2'),env('BACHS_WEBHOOK_SECRET'))) return json({error:'Invalid webhook signature'},401);
 const event=JSON.parse(raw);
 if(typeof event.id!=='string'||typeof event.type!=='string'||!event.data)throw new Error('Invalid event');
 const supported=['collection.succeeded','checkout.completed','collection.failed','collection.underpaid','checkout.expired','refund.created','refund.paid','refund.failed'];
 if(!supported.includes(event.type))return json({received:true});
 checked(await admin().rpc('apply_payment_event',{p_id:event.id,p_type:event.type,p_data:event.data}));
 return json({received:true});
});
