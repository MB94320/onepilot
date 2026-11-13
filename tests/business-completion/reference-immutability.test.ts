import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sanitizeProjectMutationPatch} from '../../src/lib/projects/projectMutationContract.ts';
import {parseQualityPatch} from '../../src/lib/business/qualityRecords.ts';

test('generic updates cannot renumber any already assigned business reference',()=>{
 for(const table of ['project_projects','project_tasks','project_milestones','project_actions','project_risks','project_nonconformities','project_deliverables'] as const){
  assert.deepEqual(sanitizeProjectMutationPatch(table,{code:'QA-CHANGE-FORBIDDEN'}),{ok:false,code:'BUSINESS_REFERENCE_IMMUTABLE'},table);
 }
 assert.equal(sanitizeProjectMutationPatch('project_risks',{title:'Narrative change preserving the reference'}).ok,true);
 for(const table of ['project_risks','project_nonconformities','project_actions'] as const){
  assert.throws(()=>parseQualityPatch(table,{code:'QA-CHANGE-FORBIDDEN'}),/BUSINESS_REFERENCE_IMMUTABLE/);
  assert.deepEqual(parseQualityPatch(table,{title:'Narrative edit'}),{title:'Narrative edit'});
 }
 const form=readFileSync(new URL('../../src/components/projects/ProjectEntityForm.tsx',import.meta.url),'utf8');
 assert.match(form,/field\("code","Référence",\{readonly:'Référence déjà attribuée/);
 const management=readFileSync(new URL('../../src/components/projects/ProjectManagementPage.tsx',import.meta.url),'utf8');
 assert.match(management,/delete patch\.code;/);
 assert.match(management,/readOnly=\{Boolean\(row\)\|\|mode==='portfolio'\}/);
 const auditRoute=readFileSync(new URL('../../src/app/api/organizations/[orgId]/projects/[id]/audits/route.ts',import.meta.url),'utf8');
 assert.match(auditRoute,/Object\.hasOwn\(input,'audit_number'\)\|\|Object\.hasOwn\(input,'code'\)/);
 assert.match(auditRoute,/AUDIT_REFERENCE_IMMUTABLE:'La référence d’un objet existant est immuable/);
 assert.ok(auditRoute.indexOf("if(!await s.authorize('WRITE'))")<auditRoute.indexOf("Object.hasOwn(input,'audit_number')"));
});

test('database identity guard is invoker-only, update-only and does not replace numbering or privileges',()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/20261019061116_p6one_business_reference_immutability.sql',import.meta.url),'utf8');
 assert.match(sql,/SECURITY INVOKER/);
 assert.match(sql,/ERRCODE = '23514'/);
 assert.match(sql,/La référence d’un objet existant est immuable/);
 assert.match(sql,/BEFORE UPDATE ON public\.%I/);
 assert.match(sql,/IS DISTINCT FROM/);
 for(const table of ['project_projects','project_tasks','project_work_packages','project_milestones','project_actions','project_risks','project_nonconformities','project_deliverables','project_audits']) assert.ok(sql.includes(`'${table}'`),table);
 assert.doesNotMatch(sql,/\b(?:GRANT|REVOKE)\s+\w|ALTER\s+(?:ROLE|POLICY)|SECURITY DEFINER|CREATE OR REPLACE FUNCTION|\bUPDATE public\./i);
 const rehearsal=readFileSync(new URL('../../scripts/verify-reference-immutability-qa.ps1',import.meta.url),'utf8');
 assert.match(rehearsal,/p6one_business_completion_20261012a/);
 assert.match(rehearsal,/EXISTING_BUSINESS_OR_HISTORY_CHANGED/);
 assert.match(rehearsal,/ACL_RLS_ROLE_MEMBERSHIP_CHANGED/);
 assert.match(rehearsal,/EXISTING_FUNCTION_OR_ALLOCATOR_CHANGED/);
 assert.match(rehearsal,/\[ValidateSet\('Rehearse','Apply','Verify'\)\]/);
});
