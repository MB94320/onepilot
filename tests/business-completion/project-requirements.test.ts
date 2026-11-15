import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {requirementKpis,validateProjectRequirementRequest,type ProjectRequirement} from '../../src/lib/business/projectRequirements.ts';
import {ProjectRequirementSaveError,projectRequirementSaveReadback,projectRequirementSaveRequest,saveProjectRequirement} from '../../src/lib/projects/projectRequirementRead.ts';

test('requirements preserve unknown and exclude only explicit NA from conformity denominator',()=>{
 const metrics=requirementKpis([{treatment_status:'treated',conformity:'compliant',criticality:'normal'},{treatment_status:'analyzed',conformity:'partial',criticality:'critical'},{treatment_status:'unprocessed',conformity:'unassessed',criticality:'critical'},{treatment_status:'treated',conformity:'not_applicable',criticality:'normal'}]);
 assert.equal(metrics.total,4);assert.equal(metrics.analyzed,3);assert.equal(metrics.criticalOpen,2);assert.equal(metrics.coverage,75);assert.ok(Math.abs(metrics.conformity!-100/3)<1e-10);assert.equal(metrics.unprocessed,1);
});
test('empty and wholly NA denominator is not fabricated zero',()=>{
 assert.equal(requirementKpis([]).coverage,null);assert.equal(requirementKpis([]).conformity,null);
 assert.equal(requirementKpis([{treatment_status:'treated',conformity:'not_applicable',criticality:'normal'}]).conformity,null);
});
test('request validator rejects missing revision, unknown keys, taxonomy text and tenant injection',()=>{
 const body={requestId:'00000000-0000-4000-8000-000000000111',reason:'QA rationale',payload:{id:'00000000-0000-4000-8000-000000000112',evaluationRevision:1,category:'technical',criticality:'major',treatmentStatus:'analyzed',conformity:'partial'}};
 assert.equal(validateProjectRequirementRequest(body).reason,'QA rationale');
 for(const patch of [{evaluationRevision:0},{organizationId:'another'},{conformity:'maybe'},{taskId:'not-uuid'}])assert.throws(()=>validateProjectRequirementRequest({...body,payload:{...body.payload,...patch}}),/VALIDATION_ERROR/);
});

const requestId='50000000-0000-4000-8000-000000000001',recordId='50000000-0000-4000-8000-000000000002';
const tenantId='50000000-0000-4000-8000-000000000003',projectId='50000000-0000-4000-8000-000000000004',actorId='50000000-0000-4000-8000-000000000005';
const scope={organizationId:tenantId,projectId,actorId};
const draft={title:'Local demonstration requirement',description:'Closed test fixture',acceptance_criteria:'Recorded result',
 source_reference:'SPEC-QA',category:'quality',criticality:'normal',company_response:'Prepared response',treatment_status:'treated',
 conformity:'compliant',evidence_reference:'QA-proof-1',project_comment:'Verification',task_id:null,deliverable_id:null,gate_review_id:null,owner_resource_id:null,
} as const;
const row:ProjectRequirement&{organization_id:string;project_id:string}={...draft,id:recordId,code:'REQ-QA-001',revision:1,
 evaluation_revision:1,organization_id:tenantId,project_id:projectId,updated_by:actorId,updated_at:'2026-11-15T10:00:00Z',opportunity_id:null};

test('a response lost after creating the requirement reuses the original command and confirms exactly one row',async()=>{
 const command=projectRequirementSaveRequest(requestId,draft,'QA confirmation');
 const ledger=new Map<string,{body:string;receipt:{id:string;evaluationRevision:number}}>();
 let attempts=0,writes=0;
 const send=async(input:typeof command)=>{
  attempts++;
  const prior=ledger.get(input.requestId);
  if(prior){
   assert.equal(JSON.stringify(input),prior.body);
   return Response.json({ok:true,result:prior.receipt});
  }
  writes++;
  ledger.set(input.requestId,{body:JSON.stringify(input),receipt:{id:recordId,evaluationRevision:1}});
  throw Error('transport disconnected after commit');
 };
 await assert.rejects(saveProjectRequirement(command,send),error=>error instanceof ProjectRequirementSaveError&&error.uncertain);
 const receipt=await saveProjectRequirement(command,send);
 assert.equal(attempts,2);
 assert.equal(writes,1);
 assert.equal(ledger.size,1);
 assert.deepEqual(projectRequirementSaveReadback(receipt,[row],scope),{row,superseded:false});
 assert.equal(projectRequirementSaveReadback(receipt,[],scope),null);
 const latest={...row,evaluation_revision:2,updated_by:'another-actor'};
 assert.deepEqual(projectRequirementSaveReadback(receipt,[latest],scope),{row:latest,superseded:true});
});

test('editing a locked-source requirement confirms only its expected revision and never sends frozen AVV fields',async()=>{
 const command=projectRequirementSaveRequest(requestId,{...row,opportunity_id:tenantId},'QA revision');
 assert.equal(command.payload.id,recordId);
 assert.equal(command.payload.evaluationRevision,1);
 for(const key of ['title','description','acceptanceCriteria','sourceReference'])assert.equal(Object.hasOwn(command.payload,key),false);
 const receipt=await saveProjectRequirement(command,async()=>Response.json({ok:true,result:{id:recordId,evaluationRevision:2}}));
 assert.equal(projectRequirementSaveReadback(receipt,[row],scope),null);
 assert.equal(projectRequirementSaveReadback(receipt,[{...row,evaluation_revision:2,updated_by:'someone-else'}],scope),null);
 assert.ok(projectRequirementSaveReadback(receipt,[{...row,evaluation_revision:2}],scope));
 for(const result of [{id:recordId,evaluationRevision:1},{id:projectId,evaluationRevision:2},{id:recordId,evaluationRevision:'2'}]){
  await assert.rejects(saveProjectRequirement(command,async()=>Response.json({ok:true,result})),
   error=>error instanceof ProjectRequirementSaveError&&error.uncertain);
 }
 const complete={...row,evaluation_revision:2};
 assert.equal(projectRequirementSaveReadback(receipt,[complete,complete],scope),null);
 for(const outOfScope of [{...complete,organization_id:projectId},{...complete,project_id:tenantId},{...complete,archived_at:'2026-11-15'}]){
  assert.equal(projectRequirementSaveReadback(receipt,[outOfScope],scope),null);
 }
 for(const [status,code,uncertain] of [[403,'GRANT_DENIED',false],[400,'STALE_REQUIREMENT_EVALUATION',false],[503,'BACKEND_UNAVAILABLE',true]] as const){
  await assert.rejects(saveProjectRequirement(command,async()=>Response.json({error:code},{status})),
   error=>error instanceof ProjectRequirementSaveError&&error.uncertain===uncertain);
 }
});

test('the mounted editor replays an uncertain command under current WRITE and only reads after a receipt',()=>{
 const panel=readFileSync('src/components/projects/ProjectRequirementsPanel.tsx','utf8');
 const verify=panel.slice(panel.indexOf('async function verifyAttempt('),panel.indexOf('async function submitAttempt('));
 assert.match(verify,/activeScope\.current!==current\.scope/);
 assert.match(verify,/!refreshed\.error&&refreshed\.data\?projectRequirementSaveReadback/);
 assert.doesNotMatch(verify,/method:'POST'|saveProjectRequirement\(/);
 assert.match(panel,/if\(!canWrite\|\|activeScope\.current!==current\.scope\|\|inFlight\.current\|\|current\.receipt\|\|current\.refusal\)return/);
 assert.match(panel,/submitAttempt\(activeAttempt,true\)/);
 assert.match(panel,/updateSelection\(\{projectRequirement:id,projectRequirementProject:id\?projectId:''\}\)/);
 assert.match(panel,/if\(!saved\|\|activeScope\.current!==current\.scope\)return;[\s\S]*?setSelectedId\(saved\.row\.id\)/);
 assert.match(panel,/Reprendre la même demande.*Retry the same request/);
 assert.match(panel,/!activeAttempt\.receipt&&!activeAttempt\.refusal&&!canWrite&&<P6Button[^\n]*onClick=\{\(\)=>void query\.refetch\(\)\}/);
});
