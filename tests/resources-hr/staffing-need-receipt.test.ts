import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {staffingNeedAttemptMatches,staffingNeedReceiptLocation,type StaffingNeedAttempt} from '../../src/lib/hr/staffingNeedReceipt.ts';
import {staffingNeedsSkillScope} from '../../src/lib/hr/staffingSkillNavigation.ts';
import {staffingNeedHref} from '../../src/lib/hr/staffingRecordNavigation.ts';

const tenant='00000000-0000-4000-8000-000000000010';
const id='00000000-0000-4000-8000-000000000011';
const project='00000000-0000-4000-8000-000000000012';
const oldSkill='00000000-0000-4000-8000-000000000013';
const newSkill='00000000-0000-4000-8000-000000000014';
const expectedVersion='2026-11-14T10:00:00.400001+00:00';
const values={project_id:project,title:'Validation',description:'',requested_function_id:null,start_date:'2026-11-16',end_date:'2026-11-20',requested_hours:24,staffing_status:'open',priority:'normal',decision_comment:'Update requirements'};
const attempt:StaffingNeedAttempt={id,organizationId:tenant,expectedVersion,values,skills:[{canonical_skill_id:newSkill,required_level:0}]};
const row={id,organization_id:tenant,updated_at:'2026-11-14T10:00:00.400002+00:00',...values};
const links=[{staffing_need_id:id,canonical_skill_id:newSkill,required_level:0}];

test('only identity, new version, values and the exact canonical requirements confirm a lost acknowledgement',()=>{
 assert.equal(staffingNeedAttemptMatches(attempt,row,links),true);
 assert.equal(staffingNeedAttemptMatches(attempt,{...row,organization_id:newSkill},links),false);
 assert.equal(staffingNeedAttemptMatches(attempt,{...row,id:newSkill},links),false);
 assert.equal(staffingNeedAttemptMatches(attempt,{...row,updated_at:expectedVersion},links),false);
 assert.equal(staffingNeedAttemptMatches(attempt,{...row,updated_at:'2026-11-13T10:00:00Z'},links),false);
 assert.equal(staffingNeedAttemptMatches(attempt,{...row,updated_at:'2026-11-14T10:00:00.400000Z'},links),false);
 assert.equal(staffingNeedAttemptMatches(attempt,{...row,updated_at:expectedVersion.replace('+00:00','Z')},links),false);
 assert.equal(staffingNeedAttemptMatches(attempt,{...row,requested_hours:25},links),false);
 assert.equal(staffingNeedAttemptMatches(attempt,row,[{...links[0],required_level:1}]),false);
 assert.equal(staffingNeedAttemptMatches(attempt,row,[]),false);
 assert.equal(staffingNeedAttemptMatches(attempt,row,[...links,...links]),false);
 assert.equal(staffingNeedAttemptMatches(attempt,row,[{...links[0],staffing_need_id:oldSkill}]),false);
});

test('a saved need that leaves its skill filter resumes exact READ, with dates and register filters intact',()=>{
 const search=new URLSearchParams({charge_view:'needs',projectId:project,charge_search:'QA',charge_resource:'all',
  charge_status:'active',charge_period:'custom',charge_from:'2026-11-10',charge_to:'2026-11-30',charge_scale:'week',
  staffingSkillId:oldSkill,staffingSkillReturn:'stale',staffingSkillProject:project,staffingNeedId:id});
 const skills=[{id:oldSkill},{id:newSkill}];
 const filtered=staffingNeedsSkillScope([row],links,skills,oldSkill,true);
 assert.deepEqual(filtered.rows,[]);
 const receipt=staffingNeedReceiptLocation('asteria',attempt,[row],filtered.rows,search);
 assert.equal(receipt.state,'outside-filter');
 if(receipt.state!=='outside-filter')throw Error('Expected a canonical link');
 const url=new URL(receipt.href,'https://onepilot.invalid');
 assert.equal(url.pathname,'/asteria/rh/charge');
 for(const key of ['charge_view','projectId','charge_search','charge_resource','charge_status','charge_period','charge_from','charge_to','charge_scale','staffingNeedId']){
  assert.equal(url.searchParams.get(key),search.get(key));
 }
 for(const key of ['staffingSkillId','staffingSkillReturn','staffingSkillProject'])assert.equal(url.searchParams.has(key),false);
 const afterF5=staffingNeedsSkillScope([row],links,skills,url.searchParams.get('staffingSkillId')??'',true);
 assert.equal(staffingNeedReceiptLocation('asteria',attempt,[row],afterF5.rows,url.searchParams).state,'visible');
 const assignments=staffingNeedHref('asteria',row,'assignments',url.searchParams);
 assert.equal(new URL(assignments!,'https://onepilot.invalid').searchParams.get('staffingNeedScope'),id);
 assert.deepEqual(staffingNeedReceiptLocation('asteria',attempt,[],[],search),{state:'unavailable'});
 for(const unauthorized of [[{...row,project_id:oldSkill}],[{...row,updated_at:expectedVersion}],[row,row]]){
  assert.deepEqual(staffingNeedReceiptLocation('asteria',attempt,unauthorized,[],search),{state:'unavailable'});
 }
});

test('the mounted workflow locks replay and only outputs a link from an authorized fresh read',()=>{
 const page=readFileSync('src/components/hr/ResourceStaffingNeeds.tsx','utf8');
 const rpc=readFileSync('supabase/migrations/20261023100000_p6one_resources_hr_staffing_need_command.sql','utf8');
 assert.match(rpc,/SECURITY INVOKER/);
 assert.match(rpc,/current_row\.updated_at IS DISTINCT FROM p_expected_updated_at/);
 assert.match(page,/if\(readOnly\|\|pending\.current\|\|committed\|\|unconfirmed\|\|!dirty\|\|validationIssue\)return/);
 assert.match(page,/p_expected_updated_at:attempt\.expectedVersion/);
 assert.match(page,/\.eq\('project_id',project\)\.eq\('id',attempt\.id\)\.maybeSingle\(\)/);
 assert.match(page,/skills\.count!==skills\.data\?\.length/);
 assert.match(page,/recheck\.data\?\.updated_at!==persisted\.data\.updated_at/);
 assert.match(page,/if\(!receiptContext\.current\.canRead\)return/);
 assert.match(page,/!receiptContext\.current\.canRead\|\|receiptContext\.current\.organizationId!==attempt\.organizationId/);
 assert.match(page,/staffingNeedReceiptLocation\(orgId,attempt,result\.needs,visible\.rows/);
 assert.match(page,/receipt\.href&&canReadReceipt&&<Link/);
});
