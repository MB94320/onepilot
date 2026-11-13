import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readCompatibleAuditSummary,legacyAuditSummaryColumns,readCompatibleAuditQuestions,legacyAuditQuestionColumns} from '../../src/lib/projects/auditSummaryCompatibility.ts';
import {auditSummaryColumns} from '../../src/lib/projects/auditPublicReadModel.ts';

test('current schema keeps the approved projection and workflow values without retry',async()=>{
 const columns:string[]=[];const row={id:'audit',workflow_stage:'validated',overall_score:0};
 const result=await readCompatibleAuditSummary(async select=>{columns.push(select);return {data:[row],error:null};});
 assert.deepEqual(columns,[auditSummaryColumns]);assert.equal(result.data?.[0],row);assert.equal(result.readModel,'current');
});
test('missing optional extension retries only the public legacy projection, preserving rows and unknown stage',async()=>{
 const columns:string[]=[];const row={id:'audit',organization_id:'tenant-a',status:'completed',overall_score:null};
 const result=await readCompatibleAuditSummary(async select=>{columns.push(select);return columns.length===1?{data:null,error:{code:'42703',message:'column project_audits.workflow_stage does not exist'}}:{data:[row],error:null};});
 assert.deepEqual(columns,[auditSummaryColumns,legacyAuditSummaryColumns]);assert.deepEqual(result.data,[row]);assert.equal(result.readModel,'legacy');assert.equal('workflow_stage' in result.data![0],false);assert.equal(result.data![0].overall_score,null);
 assert.doesNotMatch(legacyAuditSummaryColumns,/snapshot|assessment|source|\*/);
});
test('schema cache absence of an optional column has the same bounded fallback',async()=>{
 let calls=0;const result=await readCompatibleAuditSummary(async()=>++calls===1?{data:null,error:{code:'PGRST204',message:"Could not find the 'template_version' column of 'project_audits' in the schema cache"}}:{data:[],error:null});
 assert.equal(calls,2);assert.deepEqual(result.data,[]);assert.equal(result.error,null);
});
test('permission, network, missing table and missing core fields never trigger compatibility retry',async()=>{
 for(const error of [{code:'42501',message:'permission denied for workflow_stage'},{code:'42P01',message:'relation project_audits does not exist'},{code:'42703',message:'column project_audits.organization_id does not exist'},{message:'network unavailable'}]){
  let calls=0;const result=await readCompatibleAuditSummary(async()=>{calls++;return {data:null,error};});assert.equal(calls,1);assert.equal(result.error,error);assert.equal(result.data,null);
 }
});
test('legacy failure remains an explicit failure rather than an empty business dataset',async()=>{
 let calls=0;const denied={code:'42501',message:'permission denied'};
 const result=await readCompatibleAuditSummary(async()=>++calls===1?{data:null,error:{code:'42703',message:'column project_audits.workflow_stage does not exist'}}:{data:null,error:denied});
 assert.equal(calls,2);assert.equal(result.data,null);assert.equal(result.error,denied);
});

test('legacy questions keep their wording and weight without inventing mandatory or critical evidence',async()=>{
 const columns:string[]=[];const question={id:'q',question_text:'Question existante',weight:1};
 const result=await readCompatibleAuditQuestions(async select=>{columns.push(select);return columns.length===1?{data:null,error:{code:'42703',message:'column project_audit_questions.mandatory does not exist'}}:{data:[question],error:null};});
 assert.equal(columns[1],legacyAuditQuestionColumns);assert.deepEqual(result.data,[question]);assert.equal('mandatory' in result.data![0],false);assert.doesNotMatch(columns[1],/source|snapshot|\*/);
});
