import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {staffingCandidateDecision,staffingCandidateMatches,staffingCandidateNeedHref,staffingCandidateScope,type CandidateSkillMatch} from '../../src/lib/hr/resourceStaffingCandidates.ts';

const organization='10000000-0000-4000-8000-000000000001';
const project='20000000-0000-4000-8000-000000000001';
const id='30000000-0000-4000-8000-000000000001';
const dates={start_date:'2026-11-09',end_date:'2026-11-13'};
const need={id,project_id:project,...dates,requested_hours:'16.00',staffing_status:'open'};
const match={organization_id:organization,project_id:project,staffing_need_id:id,...dates,requested_hours:16,
 required_skill_count:3,matched_skill_count:3,unknown_skill_count:0,skill_match_rate:1};
const available={mobilisable:22,eligible:true};
const evaluate=(delta:Partial<CandidateSkillMatch>={},scope=need,window=available)=>
 staffingCandidateDecision(staffingCandidateScope({...match,...delta},scope,organization),window);

test('staffing fit verifies the actual need, mobilisable hours and canonical skill evidence separately',()=>{
 assert.equal(evaluate().capacity,'capacityCovered');
 assert.equal(evaluate().skill,'skillCovered');
 assert.equal(evaluate().rate,1);
 assert.equal(evaluate({skill_match_rate:null}).rate,null);
 assert.equal(evaluate({},need,{mobilisable:0,eligible:true}).capacity,'capacityGap');
 assert.equal(evaluate({},need,{mobilisable:100,eligible:false}).capacity,'notEligible');
 assert.equal(staffingCandidateDecision(staffingCandidateScope(match,need,organization),{mobilisable:null,eligible:false}).capacity,'notEligible');
 assert.equal(staffingCandidateDecision(staffingCandidateScope(match,need,organization),{mobilisable:null,eligible:true}).capacity,'capacityUnknown');
 assert.equal(evaluate({},need,{mobilisable:-5,eligible:true}).capacity,'capacityGap');
 assert.equal(evaluate({matched_skill_count:'2',required_skill_count:'3',skill_match_rate:'0.6667'}).skill,'skillGap');
 for(const delta of [{skill_match_rate:null},{skill_match_rate:NaN},{matched_skill_count:1},{matched_skill_count:4},{unknown_skill_count:1},{required_skill_count:2.1}]){
  assert.equal(evaluate(delta).skill,'skillUnknown');
 }
 assert.equal(evaluate({matched_skill_count:0,required_skill_count:0,skill_match_rate:null}).skill,'noRequirements');
 for(const requested_hours of [null,undefined,NaN,false,'',-1,18]){
  assert.equal(evaluate({requested_hours}).capacity,'demandUnknown');
 }
 assert.equal(evaluate({requested_hours:0},{...need,requested_hours:'0'}).demand,0);
});

test('only the canonical same-tenant need with current dates and project can open the decision follow-up',()=>{
 for(const scoped of [{...need,project_id:id},{...need,id:project},{...need,end_date:'2026-11-17'},{...need,staffing_status:'cancelled'}]){
  assert.deepEqual(evaluate({},scoped),{scope:null,demand:null,capacity:'demandUnknown',skill:'skillUnknown',required:null,matched:null,rate:null});
 }
 assert.equal(evaluate({organization_id:'other'}).scope,null);
 assert.equal(evaluate({staffing_need_id:'bad'},{...need,id:'bad'}).scope,null);
 assert.equal(evaluate({project_id:'bad'},{...need,project_id:'bad'}).scope,null);
 const matches=staffingCandidateMatches([match,{...match,organization_id:'other'}],[need,{...need}],organization);
 assert.equal(matches.length,1);
 assert.equal(matches[0].qualification.scope,null);
 assert.equal(matches[0].qualification.demand,null);
 assert.equal(matches[0].qualification.rate,null);
 assert.equal(matches[0].qualification.skill,'skillUnknown');
 const source=new URLSearchParams('charge_view=skills&charge_period=month&charge_resource=employee&staffingSkillId=other&staffingNeedId=other');
 const result=evaluate();
 const detail=new URL(staffingCandidateNeedHref('asteria',result.scope!,'needs',source)!,'https://example.invalid');
 assert.equal(detail.pathname,'/asteria/rh/charge');
 assert.deepEqual(Object.fromEntries(detail.searchParams),{charge_view:'needs',charge_period:'month',charge_resource:'employee',projectId:project,staffingNeedId:id});
 const assignments=new URL(staffingCandidateNeedHref('asteria',result.scope!,'assignments',source)!,'https://example.invalid');
 assert.equal(assignments.searchParams.get('staffingNeedScope'),id);
 assert.equal(assignments.searchParams.get('staffingNeedId'),null);
 const page=readFileSync('src/app/[orgId]/(protected)/rh/charge/page.tsx','utf8');
 const component=readFileSync('src/components/hr/ResourceStaffingCandidates.tsx','utf8');
 assert.match(page,/<ResourceStaffingCandidates matches=\{filteredSkillMatches\} orgId=/);
 assert.match(page,/<SkillMatchPanel matches=\{filteredSkillMatches\}/);
 assert.match(page,/row\.qualification\.rate/);
 assert.match(page,/plannedHours: match\.qualification\.demand===null/);
 assert.match(page,/marginOrMatch: match\.qualification\.rate===null\?'—':formatPercent\(match\.qualification\.rate\)/u);
 assert.doesNotMatch(page,/marginOrMatch: formatPercent\(match\.skill_match_rate\)/);
 assert.match(component,/readScoped=contextReady&&cap\.canRead/);
 assert.match(component,/tenant\.allowedModules\.includes\('resources'\)/);
 assert.match(component,/resourceWorkforceForNeed\(person,match\.start_date,match\.end_date,sources,assignments,actual\)/);
 assert.match(component,/canCopy=\{cap\.canExport\} canExport=\{cap\.canExport\}/);
});
