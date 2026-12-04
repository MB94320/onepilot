import assert from "node:assert/strict";
import test from "node:test";
import {awaitNexaStaffingTransition,nexaStaffingReadDecision} from "../../scripts/admin-qa-nexa-staffing-lifecycle.mjs";

const cache="private, no-store";
const denied={status:403,cache,error:"RESOURCE_READ_DENIED",keys:["error"]};
const allowed={status:200,cache,scope:"project_staffing",keys:["assignedHours","periodEnd","periodStart","scope","status","undercoverageHours"]};

test("only the exact private aggregate and canonical deny can drive Staffing transitions",()=>{
 assert.equal(nexaStaffingReadDecision(allowed),"allowed");
 assert.equal(nexaStaffingReadDecision(denied),"denied");
 for(const receipt of [{...allowed,scope:"tenant"},{...allowed,keys:[...allowed.keys,"person"]},
  {...denied,keys:["error","name"]},{...denied,status:401},{...denied,status:503},{...denied,error:"MFA_REQUIRED"},
  {...allowed,cache:"public, max-age=60"}])assert.throws(()=>nexaStaffingReadDecision(receipt));
});

test("active and revoked observations wait for opposite real decisions in the same read loop",async()=>{
 const receipts=[denied,denied,allowed,allowed,denied];
 let elapsed=0,reads=0;
 const read=async()=>receipts[reads++];
 const clock={timeout:20,interval:5,now:()=>elapsed,pause:async ms=>{elapsed+=ms;}};
 await awaitNexaStaffingTransition(read,"allowed",clock);
 assert.equal(reads,3);
 assert.equal(elapsed,10);
 await awaitNexaStaffingTransition(read,"denied",clock);
 assert.equal(reads,5);
 assert.equal(elapsed,15);
});

test("the wait times out without fabricating a transition or retrying auth and source failures",async()=>{
 let elapsed=0,reads=0;
 const clock={timeout:11,interval:5,now:()=>elapsed,pause:async ms=>{elapsed+=ms;}};
 await assert.rejects(awaitNexaStaffingTransition(async()=>{reads++;return denied;},"allowed",clock),/Timed out/);
 assert.equal(elapsed,11);
 assert.equal(reads,3);
 elapsed=0;reads=0;
 await assert.rejects(awaitNexaStaffingTransition(async()=>{reads++;return {...denied,status:401};},"denied",clock),/401/);
 assert.equal(elapsed,0);
 assert.equal(reads,1);
});
