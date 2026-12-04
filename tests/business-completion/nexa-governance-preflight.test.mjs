import assert from "node:assert/strict";
import test from "node:test";
import {collectNexaGovernancePreflight,nexaGovernancePreflightObserved,nexaGovernanceTarget} from "../../scripts/admin-qa-nexa-governance-preflight.mjs";

const target=nexaGovernanceTarget;
const record={id:target.retex,project_id:target.project,organization_id:target.organization,kind:"RETEX",title:"Private fixture content"};
const detail={projectRecordsV1:true,currentSnapshot:{project:{id:target.project}},canWrite:true,canApprove:false,versions:[record]};
const read=(data=detail,status=200,cache="private, no-store")=>collectNexaGovernancePreflight(target,async(path,options)=>{
 assert.equal(path,`/api/organizations/${target.organization}/projects/${target.project}/governance`);
 assert.deepEqual({method:options.method,cache:options.cache,redirect:options.redirect},{method:"GET",cache:"no-store",redirect:"error"});
 return Response.json(data,{status,headers:{"Cache-Control":cache}});
});

test("the exact project receipt exposes independent booleans and RETEX presence only",async()=>{
 assert.deepEqual(await read(),{status:200,projectVerified:true,canWrite:true,canApprove:false,retexPresent:true,error:null});
 assert.deepEqual(await read({...detail,canWrite:false,canApprove:true,versions:[]}),
  {status:200,projectVerified:true,canWrite:false,canApprove:true,retexPresent:false,error:null});
});

test("another tenant, another project, malformed record and shared cache do not produce evidence",async()=>{
 for(const change of [{currentSnapshot:{project:{id:target.retex}}},{versions:[{...record,organization_id:target.retex}]},
  {versions:[{...record,project_id:target.retex}]},{canApprove:"false"}]){
  const result=await read({...detail,...change});
  assert.equal(result.projectVerified,false);
  assert.equal(result.canApprove,null);
  assert.equal(result.retexPresent,null);
 }
 assert.equal((await read(detail,200,"public")).projectVerified,false);
 assert.equal((await read({...detail,versions:[{...record,kind:"KOM"}]})).error,"UNVERIFIED_RETEX_PROJECTION");
 assert.equal((await read({...detail,versions:[record,record]})).error,"UNVERIFIED_RETEX_PROJECTION");
 assert.deepEqual(await read({error:"GRANT_DENIED"},403),{status:403,projectVerified:false,canWrite:null,canApprove:null,retexPresent:null,error:"GRANT_DENIED"});
});

test("the exact 403 GRANT_DENIED for the approver completes the observation without positive evidence",async()=>{
 const allowed=await read();
 const denied=await read({error:"GRANT_DENIED"},403);
 assert.equal(nexaGovernancePreflightObserved(allowed,"writer"),true);
 assert.equal(nexaGovernancePreflightObserved(allowed,"approver"),true);
 assert.equal(nexaGovernancePreflightObserved(denied,"approver"),true);
 assert.equal(nexaGovernancePreflightObserved(denied,"writer"),false);
 assert.equal(denied.projectVerified,false);
 assert.equal(denied.canApprove,null);
 assert.equal(denied.retexPresent,null);
 for(const [status,error] of [[401,"GRANT_DENIED"],[403,"TENANT_DENIED"],[403,"MFA_REQUIRED"],[503,"GRANT_DENIED"],[200,"GRANT_DENIED"]]){
  assert.equal(nexaGovernancePreflightObserved(await read({error},status),"approver"),false);
 }
});
