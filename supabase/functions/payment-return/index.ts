export function paymentReturn(request:Request){
 if(request.method!=='GET')return new Response('GET required',{status:405});
 const order=new URL(request.url).searchParams.get('order_id');
 const valid=order&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(order);
 const href='delivery-customer:///?view=orders'+(valid?'&order='+order:'');
 // Supabase's shared domain serves HTML as text. Redirect directly to the installed app.
 return new Response('Open Store to check your payment and order.\n'+href,{status:302,headers:{Location:href,'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
if(import.meta.main)Deno.serve(paymentReturn);
