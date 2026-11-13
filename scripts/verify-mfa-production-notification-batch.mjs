import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {runNotificationBatch} from './mfa-production-notifications.mjs';
import {sql,target,runtimeState,refreshTestCredentials} from './mfa-production-like-runtime.mjs';
refreshTestCredentials();const runtime=runtimeState();
const logical='https://mfa.production-like.example.com';
const recipient=sql("SELECT id FROM auth.users WHERE raw_app_meta_data->>'mfa_production_like_fixture'='true' LIMIT 1");
sql(`SELECT p6one_admin.mfa_recovery_event(gen_random_uuid(),'${recipient}'::uuid,'${recipient}'::uuid,null,'ATTEMPT_DENIED',null,null,'WORKER_BATCH_TEST')`);
let receipt=false;
const server=createServer(async(req,res)=>{try{
 let raw='';for await(const chunk of req)raw+=chunk;
 const message=JSON.parse(raw);assert.equal(req.headers.authorization,'Bearer synthetic-transport-only');
 assert.match(message.recipient,/@hardening\.invalid$/);assert.ok(!raw.includes(runtime.admin));
 receipt=true;res.writeHead(202).end('{}');
}catch{res.writeHead(400).end('{}');}});
await new Promise(resolve=>server.listen(56534,'127.0.0.1',resolve));
try{
 const result=await runNotificationBatch({NODE_ENV:'production',P6ONE_MFA_RECOVERY_ENVIRONMENT:'production',P6ONE_MFA_RECOVERY_ENABLED:'1',
 NEXT_PUBLIC_SUPABASE_URL:logical,P6ONE_MFA_RECOVERY_AUTH_ORIGIN:logical,P6ONE_MFA_RECOVERY_DATABASE:target,
 SUPABASE_SERVICE_ROLE_KEY:runtime.admin,P6ONE_MFA_NOTIFICATION_ENDPOINT:'https://notify.production-like.example.com/security',
 P6ONE_MFA_NOTIFICATION_ORIGIN:'https://notify.production-like.example.com',P6ONE_MFA_NOTIFICATION_TOKEN:'synthetic-transport-only'},
 async(input,init)=>{
  const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
  if(url.origin===logical){url.protocol='http:';url.host=new URL(runtime.rest).host;url.pathname=url.pathname.replace('/rest/v1','');}
  else if(url.origin==='https://notify.production-like.example.com'){url.protocol='http:';url.host='127.0.0.1:56534';}
  else throw new Error('FIXTURE_EXTERNAL_TRANSPORT_REFUSED');
  return fetch(url,init);
 });
 assert.ok(receipt&&result.sent>0&&result.failed===0);
 console.log(JSON.stringify({MFA_PRODUCTION_PRIVATE_WORKER_BATCH:'PASS',sent:result.sent,noExternalDelivery:true}));
}finally{await new Promise(resolve=>server.close(resolve));}
