import {verifySignature} from './signature.ts';
type Event={id:string;type:string;data:Record<string,unknown>};
export async function handleWebhook(request:Request,secret:string,process:(event:Event)=>Promise<void>){
 const raw=await request.text();
 if(!await verifySignature(raw,request.headers.get('X-Bachs-Signature-V2'),secret))return Response.json({error:'Invalid webhook signature'},{status:401});
 let event:Event;
 try{event=JSON.parse(raw);}catch{return Response.json({error:'Invalid JSON'},{status:400});}
 if(typeof event.id!=='string'||typeof event.type!=='string'||!event.data)return Response.json({error:'Invalid event'},{status:400});
 const supported=['collection.succeeded','checkout.completed','collection.failed','collection.underpaid','checkout.expired','refund.created','refund.paid','refund.failed'];
 if(!supported.includes(event.type))return Response.json({received:true});
 try{await process(event);}catch(error){console.error(error);return Response.json({error:'Payment processing temporarily unavailable'},{status:503});}
 return Response.json({received:true});
}
