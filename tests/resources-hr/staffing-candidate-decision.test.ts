import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readStaffingCandidateAssignment,readStaffingCandidateNeed,resolveStaffingCandidateNeed,staffingNeedCandidatesHref,staffingCandidateNeedMatches,staffingCandidateNeedBackHref,staffingCandidateNeedPeriodMatches,resolveStaffingCandidateAssignment,staffingCandidateAssignmentHref,staffingCandidateAssignmentMatchesRegistry,staffingCandidateAssignmentReturnHref,staffingCandidateDecision,staffingCandidateMatches,staffingCandidateNeedHref,staffingCandidateScope,staffingCandidateCommitments,staffingCandidateRemaining,type CandidateSkillMatch} from '../../src/lib/hr/resourceStaffingCandidates.ts';

import {staffingSkillNeedsHref} from '../../src/lib/hr/staffingSkillNavigation.ts';
import {staffingNeedHref} from '../../src/lib/hr/staffingRecordNavigation.ts';
import {resourceWorkforceForNeed} from '../../src/lib/hr/resourceWorkforce.ts';

const organization='10000000-0000-4000-8000-000000000001';
const project='20000000-0000-4000-8000-000000000001';
const id='30000000-0000-4000-8000-000000000001';
const employee='40000000-0000-4000-8000-000000000001';
const dates={start_date:'2026-11-09',end_date:'2026-11-13'};
const need={id,project_id:project,...dates,requested_hours:'16.00',staffing_status:'open'};
const match={organization_id:organization,project_id:project,staffing_need_id:id,employee_id:employee,...dates,requested_hours:16,
 required_skill_count:3,matched_skill_count:3,unknown_skill_count:0,skill_match_rate:1};
const available={mobilisable:22,eligible:true};
const emptyCommitments=staffingCandidateCommitments(organization,[]);
const decide=(basis:ReturnType<typeof staffingCandidateScope>,window:Parameters<typeof staffingCandidateDecision>[1],commitments=emptyCommitments)=>
 staffingCandidateDecision(basis,window,staffingCandidateRemaining(basis,commitments));
const evaluate=(delta:Partial<CandidateSkillMatch>={},scope=need,window=available)=>
 decide(staffingCandidateScope({...match,...delta},scope,organization),window);

test('staffing fit verifies the actual need, mobilisable hours and canonical skill evidence separately',()=>{
 assert.equal(evaluate().capacity,'capacityCovered');
 assert.equal(evaluate().skill,'skillCovered');
 assert.equal(evaluate().rate,1);
 assert.equal(evaluate({skill_match_rate:null}).rate,null);
 assert.equal(evaluate({},need,{mobilisable:0,eligible:true}).capacity,'capacityGap');
 assert.equal(evaluate({},need,{mobilisable:100,eligible:false}).capacity,'notEligible');
 assert.equal(decide(staffingCandidateScope(match,need,organization),{mobilisable:null,eligible:false}).capacity,'notEligible');
 assert.equal(decide(staffingCandidateScope(match,need,organization),{mobilisable:null,eligible:true}).capacity,'capacityUnknown');
 assert.equal(evaluate({},need,{mobilisable:-5,eligible:true}).capacity,'capacityGap');
 assert.equal(evaluate({matched_skill_count:'2',required_skill_count:'3',skill_match_rate:'0.6667'}).skill,'skillGap');
 for(const delta of [{skill_match_rate:null},{skill_match_rate:NaN},{matched_skill_count:1},{matched_skill_count:4},{unknown_skill_count:1},{required_skill_count:2.1}]){
  assert.equal(evaluate(delta).skill,'skillUnknown');
 }
 assert.equal(evaluate({matched_skill_count:0,required_skill_count:0,skill_match_rate:null}).skill,'noRequirements');
 for(const requested_hours of [null,undefined,NaN,false,'',-1,18]){
  assert.equal(evaluate({requested_hours}).capacity,'demandUnknown');
 }
 assert.equal(evaluate({requested_hours:0},{...need,requested_hours:'0'}).capacity,'needCovered');
});

test('a legacy or incomplete skill projection never certifies a candidate or zero requirements',()=>{
 const {unknown_skill_count: unprovenCount,...legacy}=match;
 assert.equal(unprovenCount,0);
 for(const projection of [legacy,{...legacy,matched_skill_count:1,skill_match_rate:0.3333},{...legacy,required_skill_count:0,matched_skill_count:0,skill_match_rate:null}]){
  const qualification=staffingCandidateScope(projection,need,organization);
  assert.equal(qualification.skill,'skillUnknown');
  assert.equal(qualification.rate,null);
  assert.equal(qualification.required,null);
  assert.equal(qualification.matched,null);
 }
 const source=readFileSync('src/lib/hr/resourceStaffingData.ts','utf8');
 assert.match(source,/const fields="[^"]*unknown_skill_count/);
 assert.match(source,/readResourceColumns\(\(\)=>scoped\(fields\),\(\)=>scoped\(historicalFields\),"unknown_skill_count"\)/);
 assert.match(source,/\.eq\("organization_id",organization\.id\)/);
});

test('a candidate is compared with the exact remaining need after linked commitments',()=>{
 const partial={...need,requested_hours:'40.00',staffing_status:'partially_staffed'};
 const basis=staffingCandidateScope({...match,requested_hours:40},partial,organization);
 const committed={
  id:'50000000-0000-4000-8000-000000000011',organization_id:organization,project_id:project,
  staffing_need_id:id,...dates,assignment_status:'active',planned_hours:'24.00',
 };
 const otherProject='20000000-0000-4000-8000-000000000002';
 const otherNeed='30000000-0000-4000-8000-000000000002';
 const different={
  ...committed,id:'50000000-0000-4000-8000-000000000012',staffing_need_id:otherNeed,project_id:otherProject,
 };
 const alternative={...committed,id:'50000000-0000-4000-8000-000000000013'};
 const commitments=staffingCandidateCommitments(organization,[
  committed,different,{...alternative,assignment_status:'proposed'},
  {...alternative,id:'50000000-0000-4000-8000-000000000014',staffing_need_id:null},
 ]);
 for(const hours of [16,15.99999999999]){
  const decision=decide(basis,{mobilisable:hours,eligible:true},commitments);
  assert.equal(decision.demand,40);
  assert.equal(decision.remaining,16);
  assert.equal(decision.capacity,'capacityCovered');
  assert.equal(decision.skill,'skillCovered');
 }
 assert.equal(decide(basis,{mobilisable:15.99,eligible:true},commitments).capacity,'capacityGap');
 const person={id:employee,is_active:true,employment_status:'active'};
 const sources={
  contracts:[{employee_id:employee,start_date:'2026-01-01',status:'active',work_schedule_id:'schedule'}],
  schedules:[{id:'schedule',monday_hours:8,tuesday_hours:8,wednesday_hours:8,thursday_hours:8,friday_hours:8,saturday_hours:0,sunday_hours:0}],
  calendars:[{id:'calendar',site_id:null,country_code:null,is_default:true,is_active:true}],holidays:[],absences:[],
 };
 const otherBooking={...different,employee_id:employee,planned_hours:24};
 const [valid,stale]=staffingCandidateMatches([{...match,requested_hours:40},{...match,requested_hours:39}],[partial],organization,commitments);
 const measured=resourceWorkforceForNeed(person,dates.start_date,dates.end_date,sources,[otherBooking],[]);
 assert.equal(measured?.capacity,40);
 assert.equal(measured?.mobilisable,16);
 assert.equal(valid.remaining,16);
 assert.equal(stale.remaining,null);
 assert.equal(staffingCandidateDecision(valid.qualification,measured,valid.remaining).capacity,'capacityCovered');
 const extraBooking={...otherBooking,planned_hours:25};
 const overbooked=resourceWorkforceForNeed(person,dates.start_date,dates.end_date,sources,[extraBooking],[]);
 assert.equal(staffingCandidateDecision(valid.qualification,overbooked,valid.remaining).capacity,'capacityGap');
 const overCovered=staffingCandidateCommitments(organization,[{...committed,assignment_status:'confirmed',planned_hours:41}]);
 assert.equal(decide(basis,null,overCovered).capacity,'needCovered');
 assert.equal(staffingCandidateRemaining(basis,overCovered),0);
 for(const unverifiable of [
  null,emptyCommitments,
  staffingCandidateCommitments(organization,[{...committed,staffing_need_id:undefined}]),
  staffingCandidateCommitments(organization,[{...committed,organization_id:otherProject}]),
  staffingCandidateCommitments(organization,[committed,committed]),
  staffingCandidateCommitments(organization,[{...committed,project_id:otherProject}]),
  staffingCandidateCommitments(organization,[{...committed,end_date:'2026-11-14'}]),
  staffingCandidateCommitments(organization,[{...committed,planned_hours:null}]),
  staffingCandidateCommitments(organization,[{...committed,planned_hours:1e100}]),
 ]){
  const decision=decide(basis,available,unverifiable);
  assert.equal(decision.remaining,null);
  assert.equal(decision.capacity,'remainingUnknown');
  assert.equal(decision.skill,'skillCovered');
 }
 const precise=staffingCandidateScope({...match,requested_hours:0.3},{...need,requested_hours:0.3},organization);
 assert.equal(staffingCandidateRemaining(precise,staffingCandidateCommitments(organization,[
  {...committed,planned_hours:0.1},{...alternative,assignment_status:'planned',planned_hours:0.2},
 ])),0);
});

test('only the canonical same-tenant need with current dates and project can open the decision follow-up',()=>{
 for(const scoped of [{...need,project_id:id},{...need,id:project},{...need,end_date:'2026-11-17'},{...need,staffing_status:'cancelled'}]){
  assert.deepEqual(evaluate({},scoped),{scope:null,demand:null,capacity:'demandUnknown',skill:'skillUnknown',required:null,matched:null,rate:null,remaining:null});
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
 assert.equal(matches[0].remaining,null);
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
 assert.match(page,/plannedHours: "—",\s+requestedHours: hours\(match\.qualification\.demand\)/u);
 assert.match(page,/staffingCandidateCommitments\(data\.organization\.id,data\.assignmentNeedLinksAvailable\?data\.assignments:null\)/);
 assert.match(page,/\}\),data\.needs,data\.organization\.id,candidateCommitments\)/);
 assert.match(page,/remainingHours: hours\(match\.remaining\)/);
 assert.match(component,/staffingCandidateDecision\(match\.qualification,measured,match\.remaining,work\)/);
 assert.match(component,/{key:'remaining',label:copy\.remaining,value:r=>r\.decision\.remaining/);
 assert.match(page,/marginOrMatch: match\.qualification\.rate===null\?'—':ratio\(match\.qualification\.rate\)/u);
 assert.doesNotMatch(page,/marginOrMatch: formatPercent\(match\.skill_match_rate\)/);
 assert.match(component,/readScoped=contextReady&&cap\.canRead/);
 assert.match(component,/tenant\.allowedModules\.includes\('resources'\)/);
 assert.match(component,/resourceWorkforceForNeed\(person,match\.start_date,match\.end_date,sources,assignments,actual\)/);
 assert.match(component,/canCopy=\{cap\.canExport\} canExport=\{cap\.canExport\}/);
});

test('skill requirement follows the exact need through a bounded candidate register, assignment and back',()=>{
 const otherNeed={...need,id:'30000000-0000-4000-8000-000000000002'};
 const otherProject='20000000-0000-4000-8000-000000000002';
 const skilled='50000000-0000-4000-8000-000000000001';
 const origin=new URL(staffingSkillNeedsHref('asteria',skilled,{view:'matrix',projectId:project},{view:'matrix',search:new URLSearchParams({matrix_project:project,matrix_page:'2'})})!,'https://p6one.test');
 const detail=new URL(staffingNeedHref('asteria',need,'needs',origin.searchParams)!,'https://p6one.test');
 detail.searchParams.set('charge_status','closed');
 const href=staffingNeedCandidatesHref('asteria',need,detail.searchParams);
 assert.ok(href);
 const opened=new URL(href,'https://p6one.test');
 const params=new URLSearchParams(opened.search);
 const selection=readStaffingCandidateNeed(params);
 assert.equal(opened.pathname,'/asteria/rh/charge');
 assert.equal(params.get('charge_view'),'skills');
 assert.equal(params.get('charge_status'),null);
 assert.equal(params.get('charge_period'),'custom');
 assert.equal(params.get('charge_from'),dates.start_date);
 assert.equal(params.get('charge_to'),dates.end_date);
 assert.deepEqual(selection,{requested:true,scope:{needId:id,projectId:project}});
 assert.equal(staffingCandidateNeedPeriodMatches(params,need),true);
 const changedWindow=new URLSearchParams(params);
 changedWindow.append('charge_from',dates.start_date);
 assert.equal(staffingCandidateNeedPeriodMatches(changedWindow,need),false);
 changedWindow.set('charge_from','2026-11-08');
 assert.equal(staffingCandidateNeedPeriodMatches(changedWindow,need),false);
 const projects=[{id:project,organization_id:organization},{id:otherProject,organization_id:'foreign'}];
 assert.deepEqual(resolveStaffingCandidateNeed(selection.scope,[need,otherNeed],projects,organization),need);
 assert.equal(resolveStaffingCandidateNeed(selection.scope,[need],projects,'foreign'),null);
 assert.equal(resolveStaffingCandidateNeed(selection.scope,[{...need,project_id:otherProject}],projects,organization),null);
 assert.equal(resolveStaffingCandidateNeed(selection.scope,[need,need],projects,organization),null);
 assert.equal(resolveStaffingCandidateNeed(selection.scope,[need],[...projects,projects[0]],organization),null);
 const closed={...need,staffing_status:'closed'};
 assert.deepEqual(resolveStaffingCandidateNeed(selection.scope,[closed],projects,organization),closed);
 assert.equal(staffingCandidateNeedPeriodMatches(params,closed),false);
 assert.ok(staffingCandidateNeedBackHref('asteria',closed,params));
 assert.equal(staffingNeedCandidatesHref('asteria',closed,detail.searchParams),null);
 for(const key of ['staffingCandidateNeedId','projectId']){
  const ambiguous=new URLSearchParams(params);
  ambiguous.append(key,params.get(key)!);
  assert.deepEqual(readStaffingCandidateNeed(ambiguous),{requested:true,scope:null});
 }
 const matches=staffingCandidateMatches([match,{...match,staffing_need_id:otherNeed.id}],[need,otherNeed],organization);
 const scoped=staffingCandidateNeedMatches(matches,need,organization);
 assert.deepEqual(scoped.map(row=>row.staffing_need_id),[id]);
 assert.equal(staffingCandidateNeedMatches(matches,null,organization).length,0);
 assert.equal(staffingCandidateNeedMatches(matches,need,'foreign').length,0);
 assert.equal(staffingCandidateAssignmentHref('asteria',matches[1],params,matches),null);
 const assignment=new URL(staffingCandidateAssignmentHref('asteria',scoped[0],params,scoped)!,'https://p6one.test');
 assert.equal(assignment.searchParams.get('staffingCandidateNeedId'),id);
 const reopened=new URL(staffingCandidateAssignmentReturnHref('asteria',assignment.searchParams)!,'https://p6one.test');
 assert.deepEqual(readStaffingCandidateNeed(reopened.searchParams),selection);
 const back=new URL(staffingCandidateNeedBackHref('asteria',need,reopened.searchParams)!,'https://p6one.test');
 assert.equal(back.searchParams.get('charge_view'),'needs');
 assert.equal(back.searchParams.get('staffingNeedId'),id);
 assert.equal(back.searchParams.has('staffingCandidateNeedId'),false);
 assert.equal(back.searchParams.get('staffingSkillId'),skilled);
 assert.equal(back.searchParams.get('staffingSkillReturn'),origin.searchParams.get('staffingSkillReturn'));
 const page=readFileSync('src/app/[orgId]/(protected)/rh/charge/page.tsx','utf8');
 const component=readFileSync('src/components/hr/ResourceStaffingNeeds.tsx','utf8');
 assert.match(component,/candidateHref=canReadReceipt&&query.isSuccess&&!query.isFetching&&!query.isPlaceholderData&&activeNeed/);
 assert.match(component,/readOnly&&candidateHref&&<Link/);
 assert.match(page,/tenant\.active\.id===data\?\.organization\.id/);
 assert.match(page,/selectedPeriod.from===candidateNeed.start_date&&selectedPeriod.to===candidateNeed.end_date/);
 assert.match(page,/candidateNeedRequest.requested\?staffingCandidateNeedMatches\(matches,candidateNeedReady\?candidateNeed:null,data.organization.id\):matches/);
 assert.match(page,/!candidateNeedRequest.requested\|\|candidateNeedReady/);
});

test('candidate preparation survives F5 with the same person, need, project and current period',()=>{
 const search=new URLSearchParams('charge_view=skills&charge_period=year&charge_scale=year&charge_resource=other&staffingAssignmentId=stale');
 const candidates=staffingCandidateMatches([match],[need],organization);
 const href=staffingCandidateAssignmentHref('asteria',candidates[0],search,candidates);
 assert.ok(href);
 assert.equal(staffingCandidateAssignmentHref('asteria',candidates[0],search,[...candidates,...candidates]),null);
 const extendedNeed={...need,end_date:'2030-11-13'};
 const extended=staffingCandidateMatches([{...match,end_date:extendedNeed.end_date}],[extendedNeed],organization);
 assert.equal(staffingCandidateAssignmentHref('asteria',extended[0],search,extended),null);
 const opened=new URL(href,'https://example.invalid');
 const restored=new URLSearchParams(opened.search);
 const scope={employeeId:employee,needId:id,projectId:project,from:dates.start_date,to:dates.end_date};
 assert.deepEqual(readStaffingCandidateAssignment(restored),{requested:true,scope});
 assert.equal(restored.get('charge_scale'),'week');
 assert.equal(restored.get('staffingAssignmentId'),null);
 assert.deepEqual(resolveStaffingCandidateAssignment(scope,candidates,organization),scope);
 const person={id:employee,is_active:true,employment_status:'active'};
 assert.equal(staffingCandidateAssignmentMatchesRegistry(scope,need,[person]),true);
 assert.equal(staffingCandidateAssignmentMatchesRegistry(scope,need,[person,person]),false);
 assert.equal(staffingCandidateAssignmentMatchesRegistry(scope,need,[{...person,is_active:false}]),false);
 assert.equal(staffingCandidateAssignmentMatchesRegistry(scope,{...need,staffing_status:'staffed'},[person]),false);
 assert.equal(staffingCandidateAssignmentMatchesRegistry(scope,{...need,end_date:'2026-11-30'},[person]),false);
 assert.equal(resolveStaffingCandidateAssignment(scope,candidates,'other'),null);
 assert.equal(resolveStaffingCandidateAssignment(scope,[...candidates,...candidates],organization),null);
 assert.equal(resolveStaffingCandidateAssignment(scope,staffingCandidateMatches([match],[{...need,staffing_status:'closed'}],organization),organization),null);
 for(const key of ['staffingCandidateId','staffingCandidateFrom','staffingCandidateTo','staffingNeedScope','projectId','charge_resource','charge_from','charge_offset']){
  const ambiguous=new URLSearchParams(restored);
  ambiguous.append(key,restored.get(key)!);
  assert.deepEqual(readStaffingCandidateAssignment(ambiguous),{requested:true,scope:null},key);
 }
 for(const key of ['staffingCandidateFrom','charge_from','charge_resource']){
  const changed=new URLSearchParams(restored);
  changed.set(key,'other');
  assert.equal(readStaffingCandidateAssignment(changed).scope,null,key);
 }
 const back=new URL(staffingCandidateAssignmentReturnHref('asteria',restored)!,'https://example.invalid').searchParams;
 assert.equal(back.get('charge_view'),'skills');
 assert.equal(back.get('charge_resource'),employee);
 assert.equal(back.get('projectId'),project);
 assert.equal(back.has('staffingNeedScope'),false);
 assert.equal(readStaffingCandidateAssignment(back).requested,false);
 const assignment=readFileSync('src/components/hr/ResourceStaffingAssignments.tsx','utf8');
 const candidate=readFileSync('src/components/hr/ResourceStaffingCandidates.tsx','utf8');
 assert.match(candidate,/canPrepare=cap\.canWrite&&row\.measured\?\.eligible===true/);
 assert.match(assignment,/candidateAuthorized=capabilities\.canRead&&capabilities\.canWrite/);
 assert.match(assignment,/staffingCandidateAssignmentMatchesRegistry\(candidateScope,scopedNeed,data\?\.people\?\?\[\]\)/);
 assert.match(assignment,/candidateReady=Boolean\(candidateForm&&!query\.isError&&!query\.isPlaceholderData&&!query\.isFetching&&!candidateChecking\)/);
 assert.match(assignment,/employee:row\?\.employee_id\?\?candidate\?\.employeeId/);
 assert.match(assignment,/disabled=\{!!row\|\|Boolean\(candidate\)\}/);
 assert.match(assignment,/candidateMismatch/);
 assert.match(assignment,/!staffingAssignmentWriteMatches\(payload,result\.data\[0\]\)/);
 assert.match(assignment,/candidate&&candidateReturnHref&&!dirty&&<Link/);
 assert.match(readFileSync('src/app/[orgId]/(protected)/rh/charge/page.tsx','utf8'),/const chargeWorkspaceDefaults=\{[^\n]+\.\.\.clearStaffingCandidateAssignment\}/);
 assert.match(assignment,/updateWorkspace\(\{staffingAssignmentId:id,\.\.\.clearStaffingCandidateAssignment\}\)/);
});
