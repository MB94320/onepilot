import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {partialHomeTenant,partialTargetTenant,verifyPartialInvitationAccess} from "../../scripts/admin-adm04-partial-recipe.mjs";

const home={id:partialHomeTenant,role:"member",status:"active"};
const invited={id:partialTargetTenant,role:"member",status:"active"};

function fixture(phase,patch={}) {
 const calls=[];
 const active=phase==="active";
 const inputs={phase,
  ownerGet:async path=>{calls.push(["owner",path]);return {status:200,data:{canAdmin:true,allowedModules:["projects","finance"]}};},
  recipientGet:async path=>{
   calls.push(["recipient",path]);
   if(path.startsWith("/api/ui-context?"))return {status:200,data:{allowedModules:["projects"],canAdmin:false}};
   if(path==="/api/organizations/orion-freelance/business?module=projects")return {status:active?200:403};
   return {status:403};
  },
  getRecipientMemberships:async()=>active?[home,invited]:[home],
  reloadRecipient:async()=>{calls.push(["recipient","reload"]);},
  ...patch,
 };
 return {calls,inputs};
}

test("partial attachment observes real API paths twice across F5, including an independent owner entitlement check",async()=>{
 for(const phase of ["before","active","revoked"]){
  const {calls,inputs}=fixture(phase);
  await verifyPartialInvitationAccess(inputs);
  const active=phase==="active";
  const probes=[
   ...(active?[["recipient","/api/ui-context?reference=orion-freelance"]]:[]),
   ["recipient","/api/organizations/orion-freelance/business?module=projects"],
   ["recipient","/api/organizations/orion-freelance/finance/authority?scope=billing&action=read"],
   ["recipient","/api/organizations/nexa-conseil/business?module=projects"],
  ];
  assert.deepEqual(calls,[["owner","/api/ui-context?reference=orion-freelance"],...probes,["recipient","reload"],...probes]);
 }
});

test("scope proof fails if the licence control is incomplete, another tenant passes or Finance is revealed on reload",async()=>{
 const absentFinance=fixture("active",{ownerGet:async()=>({status:200,data:{canAdmin:true,allowedModules:["projects"]}})});
 await assert.rejects(verifyPartialInvitationAccess(absentFinance.inputs),/Le propriétaire ne confirme pas/);
 const unrelated=fixture("active");
 const ordinaryRecipient=unrelated.inputs.recipientGet;
 unrelated.inputs.recipientGet=async path=>path.includes("nexa-conseil")?{status:200}:ordinaryRecipient(path);
 await assert.rejects(verifyPartialInvitationAccess(unrelated.inputs),/Le tenant NEXA/);
 const reload=fixture("active");
 let attempts=0;
 const recipientGet=reload.inputs.recipientGet;
 reload.inputs.recipientGet=async path=>path.includes("/finance/")&&++attempts>1?{status:200}:recipientGet(path);
 await assert.rejects(verifyPartialInvitationAccess(reload.inputs),/Facturation doit être refusée/);
});

test("scope proof refuses navigation that exposes Finance or Administration and initial/revoked access to ORION",async()=>{
 for(const [phase,memberships] of [["before",[home,invited]],["revoked",[home,invited]]]){
  const {inputs}=fixture(phase,{getRecipientMemberships:async()=>memberships});
  await assert.rejects(verifyPartialInvitationAccess(inputs),/affiliation ORION|accès ORION/);
 }
 for(const data of [{allowedModules:["projects","finance"],canAdmin:false},{allowedModules:["projects"],canAdmin:true}]){
  const {inputs}=fixture("active");
  const read=inputs.recipientGet;
  inputs.recipientGet=async path=>path.startsWith("/api/ui-context?")?{status:200,data}:read(path);
  await assert.rejects(verifyPartialInvitationAccess(inputs),/navigation expose|accorder l’administration/);
 }
});

test("the CLI verifies the exact invitation and revocation without calling the mutation cycle in read-only mode",()=>{
 const script=readFileSync("scripts/verify-admin-adm04-qa-browser.mjs","utf8");
 assert.match(script,/if\(partialPhase\)\{\s+await observePartialRecipe\(browser,ownerPage\);\s+\}else if\(execute\)/);
 const observer=script.slice(script.indexOf("async function observePartialRecipe"),script.indexOf("async function ownerPreflight"));
 assert.match(observer,/recipientPage\.request\.get\(origin\+"\/api\/auth\/invitation-claim"/);
 assert.match(observer,/transcriptState\(ownerPage,id\),"activated"/);
 assert.match(observer,/receipt\.rows\?\.\[0\]\?\.action==="admin\.revoke_membership"/);
 assert.doesNotMatch(observer,/\.post\(|\.click\(|method:\s*"POST"|runInvitationCycle/);
});
