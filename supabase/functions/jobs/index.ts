import {admin,checked,env,json,serve} from '../_shared/http.ts';
serve(async request=>{
 const expected=`Bearer ${env('JOBS_SECRET')}`;
 if(request.headers.get('Authorization')!==expected)return json({error:'Access denied'},401);
 const client=admin();
 const expired=checked(await client.rpc('expire_reservations'));
 const settings=checked(await client.from('settings').select('auto_dispatch').eq('id','store').single());
 if(!settings)throw new Error('Store settings missing');
 const dispatched=settings.auto_dispatch?checked(await client.rpc('dispatch_orders')):0;
 const notifications=checked(await client.rpc('claim_notifications'));
 let sent=0;
 for(const notification of notifications){
  const tokens=checked(await client.from('push_tokens').select('token').eq('user_id',notification.user_id))??[];
  if(tokens.length){
   const response=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:{'Content-Type':'application/json',...(Deno.env.get('EXPO_ACCESS_TOKEN')?{Authorization:`Bearer ${env('EXPO_ACCESS_TOKEN')}`}:{})},body:JSON.stringify(tokens.map(({token})=>({to:token,title:notification.title,body:notification.body,channelId:'deliveries',data:{order_id:notification.order_id}})))});
   if(!response.ok)continue;
   const result=await response.json();
   const tickets=Array.isArray(result.data)?result.data:[result.data];
   for(let index=0;index<tickets.length;index++){
    if(tickets[index]?.details?.error==='DeviceNotRegistered')checked(await client.from('push_tokens').delete().eq('token',tokens[index].token));
   }
   if(tickets.some((ticket:{status:string;details?:{error?:string}})=>ticket?.status!=='ok'&&ticket?.details?.error!=='DeviceNotRegistered'))continue;
  }
  checked(await client.from('notification_outbox').update({sent_at:new Date().toISOString()}).eq('id',notification.id));sent++;
 }
 return json({expired,dispatched,notifications_sent:sent});
});
