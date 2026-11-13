import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {staffingAssignmentCapacityHref,staffingAssignmentTimeHref,staffingCapacityReturnHref,staffingNeedCapacityReturnHref,staffingNeedHref,staffingRecordId,staffingRecordUnavailable,staffingScopeSelection,staffingTimeContext,staffingViewSelection,visibleStaffingNeed} from '../../src/lib/hr/staffingRecordNavigation.ts';
import {staffingAssignmentCopy} from '../../src/lib/hr/staffingAssignmentCopy.ts';

const id='7414c12d-a00e-4450-821f-7f09455b868e';
const projectId='02d20988-fdcc-457a-9b75-7a564d143ce9';
const need={id,project_id:projectId,title:'Delivery staffing'};
const read=(path:string)=>readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');

test('staffing URL details accept only canonical record identifiers',()=>{
 assert.equal(staffingRecordId(id.toUpperCase()),id);
 assert.equal(staffingRecordId('NEED-2026-001'),null);
 assert.equal(staffingRecordId(''),null);
 assert.equal(staffingRecordId(null),null);
});

test('a staffing deep link is unavailable only after a successful authorized register read',()=>{
 assert.equal(staffingRecordUnavailable(id,false,undefined),false);
 assert.equal(staffingRecordUnavailable(id,true,undefined),true);
 assert.equal(staffingRecordUnavailable('NEED-1',true,undefined),true);
 assert.equal(staffingRecordUnavailable(id,true,need),false);
 assert.equal(staffingRecordUnavailable('',true,undefined),false);
});

test('a staffing need opens scoped assignments, returns to its detail and keeps capacity in the same project and period',()=>{
 const search=new URLSearchParams({staffingNeedId:id,staffingAssignmentId:id,charge_view:'needs',charge_period:'custom',charge_from:'2026-11-01',charge_to:'2026-11-30',charge_resource:'all'});
 const assignments=new URL(staffingNeedHref('nexa',need,'assignments',search)!,'http://localhost');
 assert.equal(assignments.pathname,'/nexa/rh/charge');
 assert.equal(assignments.searchParams.get('charge_view'),'assignments');
 assert.equal(assignments.searchParams.get('staffingNeedScope'),id);
 assert.equal(assignments.searchParams.get('projectId'),projectId);
 assert.equal(assignments.searchParams.has('staffingNeedId'),false);
 assert.equal(assignments.searchParams.has('staffingAssignmentId'),false);
 const back=new URL(staffingNeedHref('nexa',need,'needs',assignments.searchParams)!,'http://localhost');
 assert.equal(back.searchParams.get('staffingNeedId'),id);
 assert.equal(back.searchParams.get('charge_from'),'2026-11-01');
 assert.equal(back.searchParams.has('staffingNeedScope'),false);
 const capacity=new URL(staffingNeedHref('nexa',need,'employees',assignments.searchParams)!,'http://localhost');
 assert.equal(capacity.searchParams.get('charge_view'),'employees');
 assert.equal(capacity.searchParams.get('projectId'),projectId);
 assert.equal(capacity.searchParams.get('charge_to'),'2026-11-30');
 assert.equal(capacity.searchParams.has('staffingNeedScope'),false);
 assert.equal(capacity.searchParams.get('capacityNeedId'),id);
});

test('project capacity returns to the exact visible need assignments without widening the project or period',()=>{
 const search=new URLSearchParams({charge_view:'assignments',staffingNeedScope:id,projectId,charge_period:'custom',charge_from:'2026-11-01',charge_to:'2026-11-30',charge_resource:'all'});
 const capacity=new URL(staffingNeedHref('nexa',need,'employees',search)!,'http://localhost');
 const href=staffingNeedCapacityReturnHref('nexa',[need],capacity.searchParams);
 assert.ok(href);
 const back=new URL(href,'http://localhost');
 assert.deepEqual(Object.fromEntries(back.searchParams),Object.fromEntries(search));
 assert.equal(staffingNeedCapacityReturnHref('nexa',[],capacity.searchParams),null);
 assert.equal(staffingNeedCapacityReturnHref('nexa',[{...need,project_id:id}],capacity.searchParams),null);
 capacity.searchParams.append('capacityNeedId',id);
 assert.equal(staffingNeedCapacityReturnHref('nexa',[need],capacity.searchParams),null);
 const page=read('src/app/[orgId]/(protected)/rh/charge/page.tsx');
 const panel=read('src/components/hr/ResourceCapacityPanel.tsx');
 assert.match(page,/staffingNeedCapacityReturnHref\(orgId,data.needs,new URLSearchParams\(searchParams.toString\(\)\)\)/);
 assert.match(panel,/href=\{needReturnHref\}[^>]*>\{copy.need.back\}/);
});

test('scoped assignments require a canonical need visible in the same project',()=>{
 assert.equal(staffingNeedHref('orion',{...need,id:'NEED-1'},'assignments',new URLSearchParams()),null);
 assert.equal(visibleStaffingNeed([need],id,projectId),need);
 assert.equal(visibleStaffingNeed([need],id,id),undefined);
 assert.equal(visibleStaffingNeed([],id,projectId),undefined);
 assert.equal(visibleStaffingNeed([need],id,null),undefined);
});

test('switching to the needs view restores the contextual need and closes the assignment',()=>{
 assert.deepEqual(staffingViewSelection('assignments','needs',id),{staffingNeedId:id,staffingNeedScope:'',staffingAssignmentId:'',capacityAssignmentId:'',capacityNeedId:''});
 assert.deepEqual(staffingViewSelection('assignments','employees',id),{staffingNeedId:'',staffingNeedScope:'',staffingAssignmentId:'',capacityAssignmentId:'',capacityNeedId:''});
 assert.deepEqual(staffingViewSelection('assignments','needs','not-an-id'),{staffingNeedId:'',staffingNeedScope:'',staffingAssignmentId:'',capacityAssignmentId:'',capacityNeedId:''});
 assert.deepEqual(staffingViewSelection('assignments','assignments',id),{});
});

test('a different project invalidates all records while a different employee clears only the assignment',()=>{
 const current={projectId,employeeId:'all'};
 assert.deepEqual(staffingScopeSelection(current,{...current,projectId:'all'}),{staffingNeedId:'',staffingNeedScope:'',staffingAssignmentId:'',capacityAssignmentId:'',capacityNeedId:''});
 assert.deepEqual(staffingScopeSelection(current,{...current,employeeId:id}),{staffingAssignmentId:'',capacityAssignmentId:'',capacityNeedId:''});
 assert.deepEqual(staffingScopeSelection(current,current),{});
});

test('assignment detail links to the exact resource and assignment dates and restores only that visible detail',()=>{
 const employee='7105d9c8-e226-49ec-93c4-2e75625d7512';
 const assignment={id,project_id:projectId,employee_id:employee,start_date:'2026-11-03',end_date:'2026-12-01'};
 const original=new URLSearchParams({staffingNeedScope:id,charge_site:'Lyon',charge_search:'another employee',charge_offset:'3'});
 const capacity=new URL(staffingAssignmentCapacityHref('nexa',assignment,original)!,'http://localhost');
 assert.equal(capacity.pathname,'/nexa/rh/charge');
 assert.deepEqual(Object.fromEntries(capacity.searchParams),{
   charge_view:'employees',projectId,charge_resource:employee,charge_period:'custom',
   charge_from:'2026-11-03',charge_to:'2026-12-01',charge_offset:'0',charge_scale:'week',capacityAssignmentId:id,
 });
 const detail=new URL(staffingCapacityReturnHref('nexa',assignment,capacity.searchParams)!,'http://localhost');
 assert.equal(detail.searchParams.get('staffingAssignmentId'),id);
 assert.equal(detail.searchParams.get('charge_view'),'assignments');
 assert.equal(detail.searchParams.has('capacityAssignmentId'),false);
 capacity.searchParams.set('charge_resource',id);
 assert.equal(staffingCapacityReturnHref('nexa',assignment,capacity.searchParams),null);
 assert.equal(staffingAssignmentCapacityHref('nexa',{...assignment,end_date:'2026-11-31'},original),null);
 assert.equal(staffingAssignmentCapacityHref('nexa',{...assignment,end_date:'2030-11-01'},original),null);
});

test('assignment time link preserves its resource, canonical project and dated perimeter through the return',()=>{
 const employee='7105d9c8-e226-49ec-93c4-2e75625d7512';
 const assignment={id,project_id:projectId,employee_id:employee,start_date:'2026-11-03',end_date:'2026-12-01'};
 const url=new URL(staffingAssignmentTimeHref('nexa',assignment)!,'http://localhost');
 assert.equal(url.pathname,'/nexa/rh/temps-activites');
 const filters={resource:employee,project:`project:${projectId}`,timeAssignmentId:id,timeAssignmentFrom:assignment.start_date,timeAssignmentTo:assignment.end_date};
 assert.deepEqual(Object.fromEntries(url.searchParams),{tab:'entries',...filters});
 const context=staffingTimeContext('nexa',filters,[assignment]);
 assert.ok(context);
 assert.equal(context.from,assignment.start_date);
 assert.equal(context.to,assignment.end_date);
 const back=new URL(context.returnHref,'http://localhost');
 assert.equal(back.pathname,'/nexa/rh/charge');
 assert.equal(back.searchParams.get('staffingAssignmentId'),id);
 assert.equal(back.searchParams.get('charge_resource'),employee);
 assert.equal(back.searchParams.get('projectId'),projectId);
 assert.equal(staffingTimeContext('nexa',{...filters,project:`legacy:${projectId}`},[assignment]),null);
 assert.equal(staffingTimeContext('nexa',{...filters,timeAssignmentTo:'2026-12-02'},[assignment]),null);
 assert.equal(staffingTimeContext('nexa',filters,[]),null);
 assert.equal(staffingAssignmentTimeHref('nexa',{...assignment,end_date:'2026-02-30'}),null);
 const time=read('src/components/hr/HrTimeActivitiesPage.tsx');
 assert.match(time,/assignmentRequested&&capabilities.canRead&&data.assignmentsAvailable\?staffingTimeContext/);
 assert.match(time,/row.activity_date>=assignmentContext.from&&row.activity_date<=assignmentContext.to/);
 assert.match(time,/href=\{assignmentContext.returnHref\}/);
});

test('the mounted staffing need register restores and clears its tenant-scoped record',()=>{
 const page=read('src/app/[orgId]/(protected)/rh/charge/page.tsx');
 const source=read('src/components/hr/ResourceStaffingNeeds.tsx');
 assert.match(page,/activeTab==='needs'&&<ResourceStaffingNeeds/);
 assert.match(source,/project_staffing_needs'\)\.select\('\*'\)\.eq\('organization_id',organizationId\)/);
 assert.match(source,/useWorkspaceQuery\(\{staffingNeedId:'',staffingSkillId:''\}\)/);
 assert.match(source,/skillScope\.rows\.find\(row=>row\.id\.toLowerCase\(\)===requestedNeedId\)/);
 assert.match(source,/onView=\{\(\)=>\{setSelected\(undefined\);setReadOnly\(true\);updateWorkspace\(\{staffingNeedId:r\.id\}\);\}\}/);
 assert.match(source,/closeSelection=\(\)=>\{setSelected\(undefined\);updateWorkspace\(\{staffingNeedId:''\}\);\}/);
 assert.match(source,/readOnly&&assignmentsHref&&<Link href=\{assignmentsHref\}/);
 assert.match(source,/staffingRecordUnavailable\(workspace.staffingNeedId,query.isSuccess,activeSelection\)&&<P6EmptyState/);
 assert.match(source,/openCreateOnMount&&cap.canWrite&&!workspace.staffingNeedId/);
});

test('the mounted assignment register restores the same canonical assignment without another read',()=>{
 const page=read('src/app/[orgId]/(protected)/rh/charge/page.tsx');
 const source=read('src/components/hr/ResourceStaffingAssignments.tsx');
 assert.match(page,/activeTab==='assignments'&&<ResourceStaffingAssignments/);
 assert.match(page,/staffingScopeSelection\(filters,next\)/);
 assert.match(page,/staffingViewSelection\(activeTab,tab,workspace\.staffingNeedScope\)/);
 assert.match(source,/project_staffing_assignments'\)\.select\('\*'\)\.eq\('organization_id',organizationId\)/);
 assert.match(source,/useWorkspaceQuery\(\{staffingAssignmentId:'',staffingNeedScope:''\}\)/);
 assert.match(source,/assignments\.eq\('staffing_need_id',needScopeId\)/);
 assert.match(source,/visibleStaffingNeed\(data\?\.needs\?\?\[\],needScopeId,projectScopeId\)/);
 assert.match(source,/canExport=\{scopeAvailable&&capabilities.canExport\}/);
 assert.match(source,/initialNeedId=\{scopedNeed\?\.id\}/);
 assert.match(source,/data\?\.rows\.find\(row=>row\.id\.toLowerCase\(\)===requestedAssignmentId\)/);
 assert.match(source,/onView=\{\(\)=>\{setSelection\(undefined\);setReadOnly\(true\);updateWorkspace\(\{staffingAssignmentId:row\.id\}\);\}\}/);
 assert.match(source,/closeSelection=\(\)=>\{setSelection\(undefined\);updateWorkspace\(\{staffingAssignmentId:''\}\);\}/);
 assert.match(source,/scopeAvailable&&staffingRecordUnavailable\(workspace.staffingAssignmentId,query.isSuccess,activeSelection\)&&<P6EmptyState/);
 assert.match(source,/openCreateOnMount&&capabilities.canWrite&&!scopeRequested&&!workspace.staffingAssignmentId/);
});

test('the mounted assignment register filters by inclusive date overlap without hiding the related need',()=>{
 const page=read('src/app/[orgId]/(protected)/rh/charge/page.tsx');
 const source=read('src/components/hr/ResourceStaffingAssignments.tsx');
 assert.match(page,/<ResourceStaffingAssignments[^>]*period=\{selectedPeriod\}/);
 assert.match(page,/onClearPeriod=\{\(\)=>setWorkspace\(\{periodMode:'legacy',periodFrom:'',periodTo:'',offset:'0'\}\)\}/);
 assert.match(source,/queryKey:\['resource-assignment-register',organizationId,employeeId,projectId,needScopeId,period\?\.from,period\?\.to\]/);
 assert.match(source,/enabled:!periodUnavailable&&\(!scopeRequested\|\|Boolean\(needScopeId&&projectScopeId\)\)/);
 assert.match(source,/if\(period\)assignments=assignments\.lte\('start_date',period\.to\)\.gte\('end_date',period\.from\)/);
 assert.match(source,/const returnHref=scopedNeed\?staffingNeedHref\(orgId,scopedNeed,'needs',params\):null/);
 assert.match(source,/if\(periodUnavailable\)return <P6EmptyState title=\{copy\.invalidPeriod\}/);
 assert.equal(staffingAssignmentCopy('FR').clearPeriod,'Retirer le filtre de période');
 assert.equal(staffingAssignmentCopy('EN').clearPeriod,'Clear period filter');
});
