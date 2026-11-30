import {verifySignature} from './signature.ts';
Deno.test('Bachs raw body signature, rotations, freshness and tampering',async()=>{
 const raw='{"id":"evt_test","data":{"amount":"12200.00"}}';
 const time=Date.now();const timestamp=Math.floor(time/1000);const secret='test-secret';
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const digest=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${timestamp}.${raw}`));
 const signature=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
 const header=`t=${timestamp},v1=${'0'.repeat(64)},v1=${signature}`;
 if(!await verifySignature(raw,header,secret,time))throw new Error('Valid rotation signature rejected');
 if(await verifySignature(raw+' ',header,secret,time))throw new Error('Tampered body accepted');
 if(await verifySignature(raw,header,secret,time+301000))throw new Error('Stale signature accepted');
 if(await verifySignature(raw,header,'wrong',time))throw new Error('Wrong secret accepted');
 if(await verifySignature(raw,'t=NaN,v1=00',secret,time))throw new Error('Malformed signature accepted');
});
