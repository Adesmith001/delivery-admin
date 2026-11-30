import { createClient } from 'npm:@supabase/supabase-js@2';
export const env = (key: string) => { const value = Deno.env.get(key); if (!value) throw new Error(`Missing ${key}`); return value; };
export const admin = () => createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}});
const headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json'};
export const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
export function serve(handler:(request:Request)=>Promise<Response>,errorStatus=400){
 Deno.serve(async request=>{
  if(request.method==='OPTIONS') return new Response(null,{status:204,headers});
  if(request.method!=='POST') return json({error:'POST required'},405);
  try{return await handler(request);}catch(error){console.error(error);return json({error:error instanceof Error?error.message:'Request failed'},errorStatus);}
 });
}
export async function account(request:Request,roles?:string[]){
 const client=admin();const token=request.headers.get('Authorization')?.replace(/^Bearer /,'');
 if(!token) throw new Error('Authentication required');
 const {data,error}=await client.auth.getUser(token);if(error||!data.user) throw new Error('Session expired');
 const {data:profile}=await client.from('profiles').select('*').eq('id',data.user.id).single();
 if(!profile?.active||roles&&!roles.includes(profile.role)) throw new Error('Access denied');
 return {client,user:data.user,profile};
}
export async function bachs(path:string,body?:unknown,key?:string){
 const secret=env('BACHS_API_KEY');const base=secret.startsWith('sk_sandbox_')?'https://sandbox-api.bachs.io':'https://api.bachs.io';
 if(!secret.startsWith('sk_sandbox_')&&!secret.startsWith('sk_live_')) throw new Error('Invalid Bachs key');
 const response=await fetch(base+'/v1'+path,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${secret}`,'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
 const result=await response.json();if(!response.ok) throw new Error(result.message??result.error?.message??'Bachs request failed');
 return result.data??result;
}
export function checked<T>({data,error}:{data:T;error: {message:string}|null}):T {if(error)throw new Error(error.message);return data;}
