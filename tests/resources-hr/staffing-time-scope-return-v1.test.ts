import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {resourceTimeAlertEntry,resourceTimeAlerts,weeklyDraftAlertSelection} from '../../src/lib/hr/resourceTimeAlerts.ts';
import {staffingAssignmentTimeHref,staffingTimeContext,staffingOwnTimeScope,staffingOwnTimeScopeMatches,staffingOwnTimeInitialWeek,staffingOwnTimeWeekAllowed,staffingOwnTimeIncludesDay} from '../../src/lib/hr/staffingRecordNavigation.ts';

const org='nexa-conseil';
const assignment={id:'11111111-1111-4111-8111-111111111111',project_id:'22222222-2222-4222-8222-222222222222',
 employee_id:'33333333-3333-4333-8333-333333333333',staffing_need_id:'44444444-4444-4444-8444-444444444444',
 start_date:'2026-11-03',end_date:'2026-11-27',assignment_status:'active'};
const base='http://localhost:3000';
const timeUrl=(scope?:URLSearchParams)=>new URL(staffingAssignmentTimeHref(org,assignment,scope)!,base);
const timeFilters=(url:URL)=>Object.fromEntries(url.searchParams) as Parameters<typeof staffingTimeContext>[1];

test('a linked need and the original planning window survive the Staffing to Time round trip',()=>{
 const origin=new URLSearchParams({
  charge_view:'assignments',projectId:assignment.project_id,charge_resource:'all',
  charge_period:'custom',charge_from:'2026-10-26',charge_to:'2026-11-08',charge_scale:'month',charge_offset:'1',
  staffingNeedScope:assignment.staffing_need_id,charge_search:'Projet & soutien',
  other:'ignored',staffingAssignmentId:'stale',returnTo:'https://other.invalid/',
 });
 const time=timeUrl(origin);
 assert.equal(time.pathname,'/nexa-conseil/rh/temps-activites');
 const context=staffingTimeContext(org,timeFilters(time),[assignment],time.searchParams);
 assert.ok(context);
 assert.equal(context.from,assignment.start_date);
 assert.equal(context.to,assignment.end_date);
 const back=new URL(context.returnHref,base);
 assert.equal(back.pathname,'/nexa-conseil/rh/charge');
 assert.deepEqual(Object.fromEntries(back.searchParams),{
  projectId:assignment.project_id,charge_resource:'all',charge_period:'custom',charge_from:'2026-10-26',charge_to:'2026-11-08',charge_scale:'month',
  charge_offset:'1',staffingNeedScope:assignment.staffing_need_id,charge_search:'Projet & soutien',charge_view:'assignments',staffingAssignmentId:assignment.id,
 });
});

test('unverified need, unrelated filters and invalid ranges are discarded while old links still return',()=>{
 const time=timeUrl(new URLSearchParams({
  projectId:'55555555-5555-4555-8555-555555555555',charge_resource:'55555555-5555-4555-8555-555555555555',
  staffingNeedScope:'55555555-5555-4555-8555-555555555555',charge_period:'custom',charge_from:'2026-10-01',charge_to:'2026-10-04',charge_offset:'0',
 }));
 const filters=timeFilters(time);
 const back=staffingTimeContext(org,filters,[assignment],time.searchParams);
 assert.ok(back);
 assert.deepEqual(Object.fromEntries(new URL(back.returnHref,base).searchParams),{charge_view:'assignments',staffingAssignmentId:assignment.id});
 assert.equal(staffingTimeContext(org,filters,[assignment,assignment],time.searchParams),null);
 time.searchParams.append('timeAssignmentId',assignment.id);
 assert.equal(staffingTimeContext(org,filters,[assignment],time.searchParams),null);
 const old=timeUrl();
 const oldContext=staffingTimeContext(org,timeFilters(old),[assignment],old.searchParams);
 assert.ok(oldContext);
 const oldParams=new URL(oldContext.returnHref,base).searchParams;
 assert.equal(oldParams.get('charge_resource'),assignment.employee_id);
 assert.equal(oldParams.get('charge_from'),assignment.start_date);
});

test('a saved Time link cannot reopen an assignment removed from the eligible scope',()=>{
 const time=timeUrl();
 const filters=timeFilters(time);
 for(const assignment_status of ['planned','confirmed','active']){
  assert.ok(staffingTimeContext(org,filters,[{...assignment,assignment_status}],time.searchParams));
 }
 for(const assignment_status of ['proposed','cancelled','completed','archived',undefined]){
  assert.equal(staffingTimeContext(org,filters,[{...assignment,assignment_status}],time.searchParams),null);
 }
 assert.equal(staffingTimeContext(org,filters,[assignment,{...assignment,assignment_status:'cancelled'}],time.searchParams),null);
 const source=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
 assert.match(source,/assignmentContextChecking=assignmentRequested&&\(tenantLoading\|\|query\.isFetching\|\|query\.isPlaceholderData\)/);
 assert.match(source,/assignmentContext=!assignmentContextChecking&&assignmentRequested/);
 assert.match(source,/Checking the assignment period/);
});

test('weekly entry opened from Staffing pins the verified employee and project and bounds the week',()=>{
 const time=timeUrl();
 time.searchParams.set('time_week','2026-08-03');
 time.searchParams.set('time_project','55555555-5555-4555-8555-555555555555');
 const filters=timeFilters(time);
 const verified=staffingTimeContext(org,filters,[assignment],time.searchParams);
 const projects=[{id:assignment.project_id,code:'NEX-PROJ',name:'Project'},{id:time.searchParams.get('time_project'),code:'OTHER',name:'Other project'}];
 const scope=staffingOwnTimeScope(verified,filters,assignment.employee_id,projects);
 assert.deepEqual(scope,{assignmentId:assignment.id,employeeId:assignment.employee_id,projectId:assignment.project_id,from:'2026-11-03',to:'2026-11-27'});
 assert.ok(scope);
 assert.equal(staffingOwnTimeInitialWeek(scope,'2026-10-19'),'2026-11-02');
 assert.equal(staffingOwnTimeInitialWeek(scope,'2026-11-19'),'2026-11-16');
 assert.equal(staffingOwnTimeInitialWeek(scope,'2026-12-01'),'2026-11-23');
 assert.equal(staffingOwnTimeWeekAllowed(scope,'2026-10-26'),false);
 assert.equal(staffingOwnTimeWeekAllowed(scope,'2026-11-02'),true);
 assert.equal(staffingOwnTimeWeekAllowed(scope,'2026-11-03'),false);
 assert.equal(staffingOwnTimeWeekAllowed(scope,'2026-11-23'),true);
 assert.equal(staffingOwnTimeWeekAllowed(scope,'2026-11-30'),false);
 assert.equal(staffingOwnTimeIncludesDay(scope,'2026-11-02'),false);
 assert.equal(staffingOwnTimeIncludesDay(scope,'2026-11-03'),true);
 assert.equal(staffingOwnTimeIncludesDay(scope,'2026-11-27'),true);
 assert.equal(staffingOwnTimeIncludesDay(scope,'2026-11-28'),false);
});

test('weekly entry refuses unavailable, other-person, archived or changed assignment scopes',()=>{
 const time=timeUrl(),filters=timeFilters(time);
 const verified=staffingTimeContext(org,filters,[assignment],time.searchParams);
 const project={id:assignment.project_id,code:'NEX-PROJ',name:'Project',status:'active'};
 assert.equal(staffingOwnTimeScope(null,filters,assignment.employee_id,[project]),null);
 assert.equal(staffingOwnTimeScope(verified,filters,null,[project]),null);
 assert.equal(staffingOwnTimeScope(verified,filters,'55555555-5555-4555-8555-555555555555',[project]),null);
 assert.equal(staffingOwnTimeScope(verified,filters,assignment.employee_id,[]),null);
 assert.equal(staffingOwnTimeScope(verified,filters,assignment.employee_id,[project,project]),null);
 assert.equal(staffingOwnTimeScope(verified,filters,assignment.employee_id,[{...project,status:'archived'}]),null);
 const scope=staffingOwnTimeScope(verified,filters,assignment.employee_id,[project]);
 assert.ok(scope);
 assert.equal(staffingOwnTimeScopeMatches(scope,scope),true);
 assert.equal(staffingOwnTimeScopeMatches(scope,null),false);
 assert.equal(staffingOwnTimeScopeMatches(scope,{...scope,to:'2026-11-26'}),false);
 assert.equal(staffingOwnTimeScopeMatches(scope,{...scope,assignmentId:'55555555-5555-4555-8555-555555555555'}),false);
});

test('readback after submission rejects an unavailable or changed actor and assignment',()=>{
 const time=timeUrl(),filters=timeFilters(time);
 const project={id:assignment.project_id,code:'NEX-PROJ',name:'Project',status:'active'};
 const existing=staffingOwnTimeScope(staffingTimeContext(org,filters,[assignment]),filters,assignment.employee_id,[project]);
 assert.ok(existing);
 const confirmScope=(rows:readonly (typeof assignment)[],actor:string|null,projects:readonly (typeof project)[])=>
  staffingOwnTimeScopeMatches(existing,staffingOwnTimeScope(staffingTimeContext(org,filters,rows),filters,actor,projects));
 assert.equal(confirmScope([assignment],assignment.employee_id,[project]),true);
 assert.equal(confirmScope([],assignment.employee_id,[project]),false);
 assert.equal(confirmScope([assignment],null,[project]),false);
 assert.equal(confirmScope([assignment],'55555555-5555-4555-8555-555555555555',[project]),false);
 assert.equal(confirmScope([{...assignment,end_date:'2026-11-28'}],assignment.employee_id,[project]),false);
 assert.equal(confirmScope([{...assignment,assignment_status:'cancelled'}],assignment.employee_id,[project]),false);
 assert.equal(confirmScope([assignment],assignment.employee_id,[{...project,status:'archived'}]),false);

 const source=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
 const verify=source.slice(source.indexOf('async function refreshWeek('),source.indexOf('const readbackError'));
 assert.match(verify,/if\(refreshed\.organization\.id!==data\.organization\.id\|\|refreshed\.selfEmployeeId!==employeeId\)return false/);
 assert.match(verify,/refreshed\.assignmentsAvailable[\s\S]*?staffingTimeContext\(data\.organization\.id,cursor,refreshed\.assignments\)[\s\S]*?if\(!staffingOwnTimeScopeMatches\(assignment,refreshedScope\)\)return false/);
 assert.match(source,/ownedWeeklyDraft=canVerifySubmission&&weeklyDraft\?\.organizationId===query\.data\?\.organization\.id&&weeklyDraft\?\.employeeId===query\.data\?\.selfEmployeeId\?weeklyDraft:null/);
 assert.match(source,/\{ownedWeeklyDraft&&<WeeklyTimeModal/);
});

test('clearing the staffing period closes the previous drawer and keeps register filters',()=>{
 const current=timeUrl().searchParams;
 current.set('timeProjectDetail','summary-project:atlas');
 current.set('timeResourceSummary',assignment.employee_id);
 current.set('q','Design');
 const assignmentSelection={timeAssignmentId:'',timeAssignmentFrom:'',timeAssignmentTo:'',timeAssignmentOrigin:''};
 const detailSelection={timeAlert:'',timeAlertEntry:'',timeResourceSummary:'',timeProjectDetail:''};
 const restored=new URLSearchParams(mergeWorkspaceQuery(current,{...assignmentSelection,...detailSelection},{...assignmentSelection,...detailSelection}));
 for(const key of [...Object.keys(assignmentSelection),...Object.keys(detailSelection)])assert.equal(restored.has(key),false);
 assert.equal(restored.get('resource'),assignment.employee_id);
 assert.equal(restored.get('project'),`project:${assignment.project_id}`);
 assert.equal(restored.get('q'),'Design');
 const source=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
 assert.match(source,/const emptyTimeDetails=\{timeAlert:'',timeAlertEntry:'',timeResourceSummary:'',timeProjectDetail:''\}/);
 assert.match(source,/function clearTimePeriod[^\{]+\{\s*setDrawer\(null\);\s*setDetailOpen\(false\);\s*setWorkspace\(\{\.\.\.context,\.\.\.emptyTimeDetails\}\)/);
 assert.match(source,/onClick=\{\(\)=>clearTimePeriod\(emptyAssignmentContext\)\}/);
 assert.match(source,/assignmentScopeChanged\?\{\.\.\.emptyAssignmentContext,\.\.\.emptyTimeDetails\}/);
});

test('the active Time and Staffing consumers carry the verified read scope',()=>{
 const time=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
 const staffing=readFileSync('src/components/hr/ResourceStaffingAssignments.tsx','utf8');
 assert.match(staffing,/staffingAssignmentTimeHref\(orgId,activeSelection,params\)/);
 assert.match(time,/id, employee_id, project_id, staffing_need_id, assignment_status, start_date, end_date/);
 assert.match(time,/active\?\.id===data\.organization\.id&&\s*\(orgId===active\.id\|\|orgId===active\.slug\)&&allowedModules\.includes\('resources'\)\?staffingTimeContext/);
 assert.match(time,/row\.activity_date>=assignmentContext\.from&&row\.activity_date<=assignmentContext\.to/);
 assert.match(time,/readableOwnAssignment=staffingOwnTimeScope\(assignmentContext,workspace,selfEmployee\?\.id\?\?null,data\.projects\)/);
 assert.match(time,/ownAssignment=tenantSwitching\|\|query\.isError\?null:readableOwnAssignment/);
 assert.match(time,/canOpenWeek=canWriteWeek&&!!selfEmployee&&\(!assignmentRequested\|\|!!ownAssignment\)/);
 assert.match(time,/ownedWeeklyDraft\.assignment\?staffingOwnTimeScopeMatches\(ownedWeeklyDraft\.assignment,readableOwnAssignment\):!assignmentRequested/);
 assert.match(time,/canSaveWeek=canWriteWeek&&canVerifyWeek/);
 const editor=time.slice(time.indexOf('function WeeklyTimeModal('),time.indexOf('function ValidationsPanel('));
 assert.match(editor,/if\(!canSaveWeek\)\{setSaveError\(scopeUnavailable\);return;\}/);
 assert.match(editor,/if\(assignment&&!staffingOwnTimeIncludesDay\(assignment,date\)\)return/);
 assert.match(editor,/for \(const line of changedLines\) \{\s*if \(dayLock\(line\.date\)\) continue;/);
 assert.match(editor,/if\(!assignment\)setEntryContext\(\{week:monday,project:effectiveKey\}\)/);
 assert.match(editor,/initialProject=assignment\?\.projectId\?\?entryContext\.project/);
 assert.match(editor,/initialWeek=assignment\?staffingOwnTimeInitialWeek\(assignment,today\):resourceTimeWeekContext/);
 assert.match(editor,/min=\{firstAssignmentWeek\} max=\{assignment\?\.to\}/);
 assert.match(editor,/canGoNext&&<P6Button[^>]+value="next"/);
 assert.match(editor,/ownDraft&&<P6Button type="button"[^>]+/);
 assert.match(editor,/event\.currentTarget\.form\?\.reportValidity\(\)\)void save\('draft'\)/);
 assert.match(editor,/changedLines\.some\(line=>dayLock\(line\.date\)\|\|!resourceTimeWeeklyDraftAllowed/);
 assert.match(editor,/resourceTimeWeeklyDraftReadback\(data\.organization\.id,commands,refreshed\.entries\)[\s\S]*?weeklyDraftReferences\(data\.organization\.id,employeeId,commands\.map\(command=>command\.id\),refreshed\.entries\)/);
 assert.match(editor,/if\(references\.length!==commands\.length\)return false;\s*onDraftSaved\(references\)/);
});

test('selecting the confirmed draft reopens the exact alert after F5 and preserves the assignment return',()=>{
 const source=timeUrl(new URLSearchParams({projectId:assignment.project_id,charge_view:'assignments',staffingNeedScope:assignment.staffing_need_id}));
 source.searchParams.set('search','Other record');
 source.searchParams.set('status','approved');
 source.searchParams.set('period','thisMonth');
 source.searchParams.set('currency','USD');
 const draft={id:'55555555-5555-4555-8555-555555555555',organization_id:'nexa-tenant',
  employee_id:assignment.employee_id,canonical_project_id:assignment.project_id,activity_date:'2026-11-23',
  status:'draft',validation_manager_status:'draft',total_hours:4,updated_at:'2026-11-23T12:00:00Z',archived_at:null};
 const selection=weeklyDraftAlertSelection(draft);
 const selected=new URL(source);
 selected.search=mergeWorkspaceQuery(source.searchParams,selection,selection);
 const refreshed=new URL(selected.href);
 assert.equal(refreshed.searchParams.get('tab'),'alerts');
 assert.equal(refreshed.searchParams.get('timeAlert'),'draft');
 assert.equal(refreshed.searchParams.get('status'),'draft');
 assert.equal(refreshed.searchParams.get('currency'),'all');
 assert.equal(refreshed.searchParams.get('period'),'all');
 assert.equal(refreshed.searchParams.has('search'),false);
 const statuses=resourceTimeAlerts([draft,{...draft,id:assignment.id}],row=>row.total_hours,()=>1);
 assert.equal(resourceTimeAlertEntry(statuses.rows.draft,refreshed.searchParams.getAll('timeAlertEntry'),draft.organization_id),draft);
 const original=staffingTimeContext(org,timeFilters(source),[assignment],source.searchParams);
 const after=staffingTimeContext(org,timeFilters(refreshed),[assignment],refreshed.searchParams);
 assert.deepEqual(after,original);
 refreshed.searchParams.append('timeAlertEntry',assignment.id);
 assert.equal(resourceTimeAlertEntry(statuses.rows.draft,refreshed.searchParams.getAll('timeAlertEntry'),draft.organization_id),null);
 assert.equal(resourceTimeAlertEntry(statuses.rows.draft,[draft.id],'wrong-tenant'),null);
 const page=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
 assert.match(page,/draftWeekEntries=canVerifySubmission&&!query\.isError&&!query\.isFetching&&!query\.isPlaceholderData/);
 assert.match(page,/weeklyDraftReceipt\.assignment\?staffingOwnTimeScopeMatches\(weeklyDraftReceipt\.assignment,ownAssignment\):!assignmentRequested/);
 assert.match(page,/setWorkspace\(\{\.\.\.resource360TimeDefaults,\.\.\.weeklyDraftAlertSelection\(row\)\}\)/);
 assert.match(page,/await submitOwnTimeEntry\(data\.organization\.id,data\.selfEmployeeId,row,submittedAt\)/);
});
