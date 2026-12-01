import {account,checked,env,json,serve} from '../_shared/http.ts';
serve(async request=>{
 const {client}=await account(request,['manager']);const {email,name,role}=await request.json();
 if(typeof email!=='string'||!email.includes('@')||typeof name!=='string'||!['rider','dispatcher','manager'].includes(role)) throw new Error('Valid email, name and staff role required');
 const result=await client.auth.admin.inviteUserByEmail(email,{data:{name},redirectTo:env('STAFF_INVITE_REDIRECT')});
 if(result.error)throw new Error(result.error.message);
 const user=result.data.user;if(!user)throw new Error('Invite did not create a user');
 checked(await client.from('profiles').update({role,name}).eq('id',user.id));
 if(role==='rider') checked(await client.from('riders').upsert({id:user.id}));
 return json({user_id:user.id});
});
