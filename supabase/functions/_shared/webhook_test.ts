import {handleWebhook} from './webhook.ts';
Deno.test('early webhook retries after missing checkout and commits once reconciled',async()=>{
 const secret='test-secret';const timestamp=Math.floor(Date.now()/1000);
 const raw=JSON.stringify({id:'evt_early',type:'collection.succeeded',data:{checkout_id:'chk_early',amount:'12200.00',currency:'NGN'}});
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const digest=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${timestamp}.${raw}`));
 const signature=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
 const request=()=>new Request('http://localhost/webhook',{method:'POST',headers:{'X-Bachs-Signature-V2':`t=${timestamp},v1=${signature}`},body:raw});
 const early=await handleWebhook(request(),secret,()=>Promise.reject(new Error('Unknown checkout')));
 if(early.status!==503)throw new Error('Missing checkout must produce a retryable server error');
 let processed=0;
 const retry=await handleWebhook(request(),secret,()=>{processed++;return Promise.resolve();});
 if(retry.status!==200||processed!==1)throw new Error('Reconciled retry was not processed');
 const invalid=await handleWebhook(request(),'wrong',()=>{throw new Error('Must not execute');});
 if(invalid.status!==401)throw new Error('Invalid signature must be refused');
});
