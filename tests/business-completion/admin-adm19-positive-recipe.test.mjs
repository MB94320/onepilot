import assert from "node:assert/strict";
import test from "node:test";
import {adm19Scenario,assertAdm19Profile,assertAdm19Authority,assertAdm19RecipeAvailable,adm19VaultCredential} from "../../scripts/verify-admin-adm19-positive-qa-browser.mjs";

const tenant="7c6d9571-76da-45e1-a5e4-0ec651404afd",foreign="d3600000-0000-4000-8002-000000000000";
const testAccount="qa-company.fixture@demo360.example.test";
const example=role=>adm19Scenario(["a".repeat(40),role,tenant,foreign,testAccount]);

test("the three scenarios retain their separate protected surfaces without assigning persona privileges",()=>{
 assert.deepEqual(["admin","dg","daf"].map(profile=>[example(profile).role,example(profile).page]),[
  ["admin","admin/utilisateurs"],["executive_director","pilotage"],["finance_director","finance"],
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

test("DG and DAF navigation personas cannot qualify a canonical authority recipe",()=>{
 const context={status:200,exactTenant:true,isFounder:false,canReadModule:true};
 const read={status:200,canRead:true};
 for(const profile of ["dg","daf"]){
  const scenario={...example(profile),role:"direction"};
  assert.throws(()=>assertAdm19RecipeAvailable(scenario),/ADM19_AUTHORITY_UNAVAILABLE/);
  assert.throws(()=>assertAdm19Authority(context,read,403,scenario),/exact canonical business role/);
 }
 assert.doesNotThrow(()=>assertAdm19RecipeAvailable(example("admin")));
});

test("a positive case requires the exact tenant, an authorized feature and a definitive intertenant refusal",()=>{
 const context={status:200,exactTenant:true,isFounder:false,canAdmin:true,canReadModule:true};
 const read={status:200,canRead:true};
 assert.doesNotThrow(()=>assertAdm19Authority(context,null,403,example("admin")));
 const canonicalBusinessRole=example("dg");
 assert.doesNotThrow(()=>assertAdm19Authority(context,read,403,canonicalBusinessRole));
 assert.throws(()=>assertAdm19Authority({...context,canAdmin:false},null,403,example("admin")),/ADMIN/);
 assert.throws(()=>assertAdm19Authority({...context,canReadModule:false},read,403,canonicalBusinessRole),/denied/);
 assert.throws(()=>assertAdm19Authority(context,{status:200,canRead:false},403,canonicalBusinessRole),/READ/);
 assert.throws(()=>assertAdm19Authority(context,{status:503,canRead:false},403,canonicalBusinessRole),/READ/);
 assert.throws(()=>assertAdm19Authority({...context,exactTenant:false},read,403,canonicalBusinessRole),/tenant/);
 assert.throws(()=>assertAdm19Authority(context,read,503,canonicalBusinessRole),/foreign tenant/);
 assert.throws(()=>assertAdm19Authority(context,read,200,canonicalBusinessRole),/foreign tenant/);
});

test("the DEMO vault input is bound to the exact synthetic actor and rejects malformed factors",()=>{
 const fixture={ref:"rstazhtzkfftspusooqc",email:testAccount,password:"synthetic-password-for-test",totp:"AAAAAAAAAAAAAAAA"};
 assert.deepEqual(adm19VaultCredential(JSON.stringify(fixture),testAccount),fixture);
 for(const change of [{ref:"different"},{email:"other.account@demo360.example.test"},{password:"short"},{totp:"invalid"}]){
  assert.throws(()=>adm19VaultCredential(JSON.stringify({...fixture,...change}),testAccount),/^Error: Invalid ADM-19 synthetic credential input\.$/);
 }
 assert.throws(()=>adm19VaultCredential("invalid JSON",testAccount),/Invalid ADM-19 synthetic credential input/);
});
