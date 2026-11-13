import assert from 'node:assert/strict';
import test from 'node:test';
import {deliverMfaNotifications} from '../../src/lib/server/auth/mfaRecoveryNotificationDelivery.ts';
import {notificationWebhook,runNotificationBatch} from '../../scripts/mfa-production-notifications.mjs';
import {productionRecoverySql} from '../../scripts/lib/mfa-production-sql.mjs';

test('port is deterministic, explicit and cannot carry the QA branch',()=>{
 const config={database:'production_unit',authOrigin:'https://example.supabase.co',retentionDays:7};
 const a=productionRecoverySql(config);const b=productionRecoverySql(config);
 assert.equal(a.sql,b.sql);assert.equal(a.provenance,b.provenance);
 assert.doesNotMatch(a.sql,/p6one_business_completion_20261012a|current_database\(\).*5 minutes/);
 assert.doesNotMatch(a.sql,/mfa_test_clock|offset_seconds/);
 assert.match(a.sql,/requested_at\).*\n/);
 for(const changed of [{database:'p6one_business_completion_20261012a'},{authOrigin:'http://localhost:56430'},{retentionDays:0},{retentionDays:undefined}])
  assert.throws(()=>productionRecoverySql({...config,...changed}));
});
test('delivery acknowledges only accepted transport; failures are durable and sanitized',async()=>{
 const calls:string[]=[];let claimed=false;
 const control=async(action:string)=>{calls.push(action);if(action==='notification_claim'&&!claimed){claimed=true;return {jobs:[{id:'job',lease:'lease',event:'RECOVERY_COMPLETED',recipient:'fixture@example.invalid',idempotencyKey:'event'}]};}return {};};
 assert.deepEqual(await deliverMfaNotifications(control,async()=>{throw new Error('synthetic provider private diagnostic');}),{sent:0,failed:1});
 assert.deepEqual(calls,['notification_claim','notification_failed']);
});
test('malformed jobs fail rather than inventing delivery success',async()=>{
 await assert.rejects(deliverMfaNotifications(async()=>({jobs:[{}]}),async()=>({accepted:true})));
});
test('unknown notification event never reads prototype properties or provider payload',async()=>{
 let text='';let step=0;
 await deliverMfaNotifications(async()=>step++===0?{jobs:[{id:'j',lease:'l',event:'constructor',recipient:'fixture@example.invalid',idempotencyKey:'e'}]}:{},async message=>{text=message.text;return {accepted:true};});
 assert.match(text,/sécurisation/);assert.doesNotMatch(text,/function|Object/);
});
test('webhook is origin pinned and never follows redirect with a credential',async()=>{
 let options:RequestInit|undefined;
 const transport=notificationWebhook({endpoint:'https://notify.example.com/security',origin:'https://notify.example.com',credential:'synthetic',fetcher:async(_url:unknown,init?:RequestInit)=>{options=init;return new Response('{}',{status:202});}});
 assert.deepEqual(await transport({idempotencyKey:'unit',recipient:'fixture@example.invalid',subject:'test',text:'test'}),{accepted:true});
 assert.equal(options?.redirect,'error');
 for(const endpoint of ['http://localhost','https://other.example.com/security','https://user:password@notify.example.com/security','https://notify.example.com/security?token=x'])
  assert.throws(()=>notificationWebhook({endpoint,origin:'https://notify.example.com',credential:'synthetic'}));
});
test('private scheduler rejects QA and shared admin/notification credentials before network',async()=>{
 let fetches=0;const fetcher=async()=>{fetches++;throw new Error('must not run');};
 await assert.rejects(runNotificationBatch({NODE_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:'http://localhost:56430'},fetcher));
 await assert.rejects(runNotificationBatch({NODE_ENV:'production',P6ONE_MFA_RECOVERY_ENVIRONMENT:'production',P6ONE_MFA_RECOVERY_ENABLED:'1',
 NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',P6ONE_MFA_RECOVERY_AUTH_ORIGIN:'https://example.supabase.co',P6ONE_MFA_RECOVERY_DATABASE:'postgres',
 SUPABASE_SERVICE_ROLE_KEY:'synthetic',P6ONE_MFA_NOTIFICATION_TOKEN:'synthetic'},fetcher));
 assert.equal(fetches,0);
});
