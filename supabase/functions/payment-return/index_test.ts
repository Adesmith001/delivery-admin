import {paymentReturn} from './index.ts';
Deno.test('payment return retains safe order id and strips malformed input',async()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const response=paymentReturn(new Request('https://example.com/?order_id='+id));
 if(response.status!==302||!response.headers.get('Location')?.includes('&order='+id))throw new Error('Order link missing');
 const invalid=paymentReturn(new Request('https://example.com/?order_id='+encodeURIComponent('"><script>alert(1)</script>')));
 if((await invalid.text()).includes('<script>'))throw new Error('Unsafe query rendered');
 if(paymentReturn(new Request('https://example.com/',{method:'POST'})).status!==405)throw new Error('Unexpected method accepted');
});
