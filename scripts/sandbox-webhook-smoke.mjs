import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHmac} from 'node:crypto';
const [phase,orderId]=process.argv.slice(2);
const statePath='test-results/sandbox-fixture.json';
if(!process.env.BACHS_API_KEY?.startsWith('sk_sandbox_'))throw new Error('Sandbox credentials required');
const base='https://xknjwjqrhbeeziniyzkl.supabase.co/functions/v1';
if(phase==='create'){
 if(!/^[0-9a-f-]{36}$/.test(orderId??''))throw new Error('Supply the temporary fixture order UUID');
 const response=await fetch('https://sandbox-api.bachs.io/v1/checkout-sessions',{method:'POST',headers:{Authorization:'Bearer '+process.env.BACHS_API_KEY,'Content-Type':'application/json','Idempotency-Key':'fixture-'+orderId},body:JSON.stringify({pricing:{currency:'NGN',amount:'2200.00'},customer:{email:'backend.http.smoke@example.com'},success_url:base+'/payment-return?order_id='+orderId,cancel_url:base+'/payment-return?order_id='+orderId})});
 const payload=await response.json();if(!response.ok)throw new Error(payload.detail??'Sandbox checkout failed');
 const checkout=payload.data??payload;await mkdir('test-results',{recursive:true});
 await writeFile(statePath,JSON.stringify({order_id:orderId,checkout_id:checkout.checkout_id,checkout_url:checkout.checkout_url},null,2));
 console.log(JSON.stringify({status:response.status,checkout_id:checkout.checkout_id,private_state:statePath}));
}else if(phase==='send'){
 const state=JSON.parse(await readFile(statePath,'utf8'));
 if(!process.env.BACHS_WEBHOOK_SECRET)throw new Error('Webhook signing secret required');
 const timestamp=Math.floor(Date.now()/1000);
 const raw=JSON.stringify({id:'evt_backend_http_smoke_'+state.order_id,type:'collection.succeeded',created_at:new Date().toISOString(),data:{checkout_id:state.checkout_id,charge_id:'ch_backend_http_smoke_'+state.order_id,amount:'2200.00',currency:'NGN',status:'SUCCEEDED'}});
 const signature=createHmac('sha256',process.env.BACHS_WEBHOOK_SECRET).update(timestamp+'.'+raw).digest('hex');
 const response=await fetch(base+'/bachs-webhook',{method:'POST',headers:{'Content-Type':'application/json','X-Bachs-Signature-V2':'t='+timestamp+',v1='+signature},body:raw});
 console.log(JSON.stringify({status:response.status,body:await response.json(),fixture:state.order_id,source:'locally signed integration fixture'}));
 if(!response.ok)process.exitCode=1;
}else throw new Error('Use create ORDER_UUID or send');
