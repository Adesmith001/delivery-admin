import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir,writeFile} from 'node:fs/promises';
const db=new PGlite();
await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}');create function auth.uid() returns uuid language sql as $$select null::uuid$$;");
for(const file of (await readdir('supabase/migrations')).sort()){
 if(file.includes('storage')||file.includes('schedule_delivery_jobs'))continue;
 await db.exec((await readFile('supabase/migrations/'+file,'utf8')).replace('create extension if not exists pgcrypto;',''));
}
const {rows:columns}=await db.query("select table_name,column_name,udt_name,is_nullable,column_default,is_identity from information_schema.columns where table_schema='public' order by table_name,ordinal_position");
const types={bool:'boolean',int2:'number',int4:'number',int8:'number',float4:'number',float8:'number',numeric:'number',jsonb:'Json',json:'Json',void:'undefined'};
const ts=type=>types[type]??'string';
let output='// Generated from migration catalogs by scripts/generate-types.mjs.\nexport type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];\nexport interface Database { public: { Tables: {\n';
for(const table of new Set(columns.map(c=>c.table_name))){
 const fields=columns.filter(c=>c.table_name===table);
 output+=' '+table+': {\n';
 for(const kind of ['Row','Insert','Update']){
  output+='  '+kind+': {\n';
  for(const c of fields){
   const optional=kind==='Update'||kind==='Insert'&&(c.column_default!==null||c.is_nullable==='YES'||c.is_identity==='YES');
   output+='   '+c.column_name+(optional?'?':'')+': '+ts(c.udt_name)+(c.is_nullable==='YES'?' | null':'')+';\n';
  }
  output+='  };\n';
 }
 output+='  Relationships: [];\n };\n';
}
output+='}; Views: Record<string, never>; Functions: {\n';
const {rows:procedures}=await db.query("select p.proname,p.proargnames,p.pronargdefaults,p.proargtypes::oid[] as argtypes,t.typname as result,p.proretset from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_type t on t.oid=p.prorettype where n.nspname='public' order by p.proname");
for(const p of procedures){
 if(p.result==='trigger'||!p.proargnames&&p.argtypes?.length)continue;
 const args=[];
 for(let i=0;i<(p.proargnames?.length??0);i++){
  const result=await db.query('select typname from pg_type where oid=$1',[p.argtypes[i]]);
  args.push(p.proargnames[i]+(i>=p.proargnames.length-p.pronargdefaults?'?':'')+': '+ts(result.rows[0].typname));
 }
 output+=' '+p.proname+': { Args: '+(args.length?'{ '+args.join('; ')+' }':'Record<string, never>')+'; Returns: '+ts(p.result)+(p.proretset?'[]':'')+' };\n';
}
output+='}; Enums: Record<string, never>; CompositeTypes: Record<string, never> } }\n';
await writeFile('contracts/database.types.ts',output);
await db.close();
console.log('Generated database types from migration catalog.');
