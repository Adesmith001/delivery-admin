export async function verifySignature(raw:string,header:string|null,secret:string,now=Date.now()):Promise<boolean>{
 if(!header)return false;
 const parts=header.split(',').map(part=>part.trim().split('='));
 const timestamp=parts.find(([key])=>key==='t')?.[1];
 if(!timestamp||!/^\d+$/.test(timestamp)||Math.abs(now/1000-Number(timestamp))>300)return false;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const message=new TextEncoder().encode(`${timestamp}.${raw}`);
 for(const [name,value] of parts){
  if(name!=='v1'||!value||!/^[a-fA-F0-9]{64}$/.test(value))continue;
  const bytes=Uint8Array.from(value.match(/../g)!.map(pair=>parseInt(pair,16)));
  if(await crypto.subtle.verify('HMAC',key,bytes,message))return true;
 }
 return false;
}
