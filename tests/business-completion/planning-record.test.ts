import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePlanningRecord} from '../../src/lib/projects/planningRecord.ts';
const record={table:'project_milestones',recordId:'99999999-0000-4000-8000-000000000001',patch:{code:'J-QA-1',name:'Jalon de recette',planned_date:'2027-01-15'}};
test('planning creation cannot inject tenant, approval, actual or acceptance state',()=>{assert.equal(parsePlanningRecord(record).table,'project_milestones');for(const field of ['organization_id','project_id','actual_date','status','internal_validation_status','accepted_date'])assert.throws(()=>parsePlanningRecord({...record,patch:{...record.patch,[field]:'injected'}}));});
test('planning dates and scope references are strict',()=>{assert.throws(()=>parsePlanningRecord({...record,patch:{...record.patch,planned_date:'2027-02-30'}}));assert.throws(()=>parsePlanningRecord({...record,patch:{...record.patch,owner_employee_id:'other'}}));});
test('deliverable creation requires explicit acceptance criteria and stays distinct from milestone',()=>{assert.throws(()=>parsePlanningRecord({...record,table:'project_deliverables'}));assert.equal(parsePlanningRecord({...record,table:'project_deliverables',patch:{...record.patch,acceptance_criteria:'Critères QA explicites'}}).table,'project_deliverables');});
