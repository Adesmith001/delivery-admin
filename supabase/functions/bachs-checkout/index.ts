import {account,bachs,checked,env,json,serve} from '../_shared/http.ts';
serve(async request=>{
 const {client,user}=await account(request);const {order_id}=await request.json();
 const order=checked(await client.from('orders').select('*').eq('id',order_id).eq('customer_id',user.id).single());
 if(order.payment_method!=='bachs'||order.status!=='awaiting_payment'||new Date(order.reserved_until).getTime()<=Date.now()) throw new Error('Payment reservation expired');
 const existing=checked(await client.from('payments').select('*').eq('order_id',order_id).single());
 if(existing.checkout_url)return json({checkout_url:existing.checkout_url,checkout_id:existing.checkout_id});
 const amount=`${Math.floor(order.total_kobo/100)}.${String(order.total_kobo%100).padStart(2,'0')}`;
 const checkout=await bachs('/checkout-sessions',{pricing:{currency:'NGN',amount},customer:{email:user.email},success_url:env('CUSTOMER_PAYMENT_RETURN_URL'),cancel_url:env('CUSTOMER_PAYMENT_CANCEL_URL')},`checkout-${order.id}`);
 if(!checkout.checkout_id||!checkout.checkout_url) throw new Error('Invalid checkout response');
 checked(await client.from('payments').update({checkout_id:checkout.checkout_id,checkout_url:checkout.checkout_url}).eq('order_id',order.id));
 return json({checkout_url:checkout.checkout_url,checkout_id:checkout.checkout_id});
});
