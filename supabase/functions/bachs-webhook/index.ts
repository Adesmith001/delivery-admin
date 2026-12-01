import {admin,checked,env,serve} from '../_shared/http.ts';
import {handleWebhook} from '../_shared/webhook.ts';
serve(request=>handleWebhook(request,env('BACHS_WEBHOOK_SECRET'),async event=>{
 checked(await admin().rpc('apply_payment_event',{p_id:event.id,p_type:event.type,p_data:event.data}));
}),503);
