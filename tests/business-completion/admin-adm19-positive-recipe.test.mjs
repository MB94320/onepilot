import assert from "node:assert/strict";
import test from "node:test";
import {adm19Scenario,assertAdm19Profile,assertAdm19Authority,adm19VaultCredential} from "../../scripts/verify-admin-adm19-positive-qa-browser.mjs";

const tenant="7c6d9571-76da-45e1-a5e4-0ec651404afd",foreign="d3600000-0000-4000-8002-000000000000";
const testAccount="qa-company.fixture@demo360.example.test";
const example=role=>adm19Scenario(["a".repeat(40),role,tenant,foreign,testAccount]);

test("the three profiles use the tenant's real primary role and separate protected surfaces",()=>{
 assert.deepEqual(["admin","dg","daf"].map(profile=>[example(profile).role,example(profile).page]),[
  ["admin","admin/utilisateurs"],["direction","pilotage"],["direction","finance"],
 ]);
 for(const args of [
  ["build","owner",tenant,foreign,testAccount],["build","dg",tenant,tenant,testAccount],
  ["build","dg",tenant,foreign,"user@example.com"],["build","daf",tenant,foreign,testAccount,"--simulation"],
  ["build","daf","10000000-0000-4000-8000-000000000001",foreign,testAccount],
 ])assert.throws(()=>adm19Scenario(args),/Usage/);
});

test("a simulation persona, other identity or weaker session cannot supply the prerequisite evidence",()=>{
 const session={status:200,exactActor:true,founder:false,aal:"aal2",exactMembership:true,foreignMembership:false};
 assert.doesNotThrow(()=>assertAdm19Profile(session));
 for(const change of [{status:403},{exactActor:false},{founder:true},{aal:"aal1"},{exactMembership:false},{foreignMembership:true}]){
  assert.throws(()=>assertAdm19Profile({...session,...change}));
 }
});

test("a positive case requires the exact tenant, an authorized feature and a definitive intertenant refusal",()=>{
 const context={status:200,exactTenant:true,isFounder:false,canAdmin:true,canReadModule:true};
 const read={status:200,canRead:true};
 assert.doesNotThrow(()=>assertAdm19Authority(context,null,403,example("admin")));
 assert.doesNotThrow(()=>assertAdm19Authority(context,read,403,example("dg")));
 assert.doesNotThrow(()=>assertAdm19Authority(context,read,403,example("daf")));
 assert.throws(()=>assertAdm19Authority({...context,canAdmin:false},null,403,example("admin")),/ADMIN/);
 assert.throws(()=>assertAdm19Authority({...context,canReadModule:false},read,403,example("dg")),/denied/);
 assert.throws(()=>assertAdm19Authority(context,{status:200,canRead:false},403,example("daf")),/READ/);
 assert.throws(()=>assertAdm19Authority(context,{status:503,canRead:false},403,example("daf")),/READ/);
 assert.throws(()=>assertAdm19Authority({...context,exactTenant:false},read,403,example("daf")),/tenant/);
 assert.throws(()=>assertAdm19Authority(context,read,503,example("daf")),/foreign tenant/);
 assert.throws(()=>assertAdm19Authority(context,read,200,example("daf")),/foreign tenant/);
});

test("the DEMO vault input is bound to the exact synthetic actor and rejects malformed factors",()=>{
 const fixture={ref:"rstazhtzkfftspusooqc",email:testAccount,password:"synthetic-password-for-test",totp:"AAAAAAAAAAAAAAAA"};
 assert.deepEqual(adm19VaultCredential(JSON.stringify(fixture),testAccount),fixture);
 for(const change of [{ref:"different"},{email:"other.account@demo360.example.test"},{password:"short"},{totp:"invalid"}]){
  assert.throws(()=>adm19VaultCredential(JSON.stringify({...fixture,...change}),testAccount),/^Error: Invalid ADM-19 synthetic credential input\.$/);
 }
 assert.throws(()=>adm19VaultCredential("invalid JSON",testAccount),/Invalid ADM-19 synthetic credential input/);
});
