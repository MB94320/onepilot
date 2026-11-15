import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {qualityDeliverableSelection,qualityDeliveryControlHref,qualityDeliveryControlReturnHref,readProjectDeliveryControlSelection,resolveProjectDeliveryControl,resolveQualityDeliverable} from '../../src/lib/projects/qualityDeliverableNavigation.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {projectDeliverableMilestoneSource,projectDeliverablePlanningSource,projectDeliverableQualityHref,projectDeliverableReturnHref,projectMilestoneDeliverableHref,projectPlanningDeliverableHref,readProjectDetailContext,readProjectPlanningMilestone} from '../../src/lib/projects/projectDetailNavigation.ts';

const projectId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const otherProject='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const recordId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const record={id:recordId,project_id:projectId,archived_at:null};
const defaults={view:'summary',project:'',search:'',status:'',recordId:'',recordProjectId:''};
const aliases={project:'projectId',search:'q'};

test('an explicit Project and recordId reopen the exact deliverable after F5 and close preserves register filters',()=>{
 const original=new URLSearchParams(`view=pilotage&projectId=${projectId}&q=design&status=open`);
 const link=new URLSearchParams(original);
 link.set('recordId',recordId);
 const reopened=readWorkspaceQuery(link,defaults,aliases);
 assert.equal(resolveQualityDeliverable(reopened,[record]),record);
 assert.equal(mergeWorkspaceQuery(link,defaults,qualityDeliverableSelection(),aliases),original.toString());
});

test('a row opened from the all-projects register keeps the filter unmodified on open and close',()=>{
 const original=new URLSearchParams('view=pilotage&q=design&status=open');
 const link=new URLSearchParams(mergeWorkspaceQuery(original,defaults,qualityDeliverableSelection(record),aliases));
 assert.equal(link.get('projectId'),null);
 assert.equal(link.get('recordProjectId'),projectId);
 assert.equal(resolveQualityDeliverable(readWorkspaceQuery(link,defaults,aliases),[record]),record);
 assert.equal(mergeWorkspaceQuery(link,defaults,qualityDeliverableSelection(),aliases),original.toString());
});

test('missing, archived, malformed, other-project and filtered-out rows cannot open a deliverable',()=>{
 const exact={project:projectId,recordId,recordProjectId:''};
 assert.equal(resolveQualityDeliverable(exact,[]),null);
 assert.equal(resolveQualityDeliverable(exact,[{...record,archived_at:'2026-11-14'}]),null);
 assert.equal(resolveQualityDeliverable(exact,[{...record,project_id:otherProject}]),null);
 assert.equal(resolveQualityDeliverable({...exact,recordProjectId:otherProject},[record]),null);
 assert.equal(resolveQualityDeliverable({...exact,project:''},[record]),null);
 assert.equal(resolveQualityDeliverable({...exact,recordId:'AST-LIV-005'},[record]),null);
 assert.deepEqual(qualityDeliverableSelection({id:recordId}),{recordId:'',recordProjectId:''});
});

test('the active Quality route opens the existing protected drawer from the filtered register',()=>{
 const route=readFileSync(new URL('../../src/app/[orgId]/(protected)/qualite/livrables/page.tsx',import.meta.url),'utf8');
 const page=readFileSync(new URL('../../src/components/platform/OperationalModulePage.tsx',import.meta.url),'utf8');
 assert.match(route,/mode="deliverables"/);
 assert.match(page,/mode==='deliverables'&&context\.recordId&&context\.view==='summary'\?'pilotage'/);
 assert.match(page,/resolveQualityDeliverable\(context,filteredRows\)/);
 assert.match(page,/mode==='deliverables'\)\{setQualityDelivery\(null\);updateContext\(\{view:'pilotage',\.\.\.qualityDeliverableSelection\(row\)\}\)/);
 assert.match(page,/selectedDeliverable&&<QualityDeliverableContext[^>]+row=\{selectedDeliverable\} initialMode="view" canWrite=\{query\.data\.canWrite\}/);
 assert.match(page,/deliverableRequested&&!selectedDeliverable&&<P6EmptyState title=\{english\?'Deliverable unavailable'/);
});

test('the Quality drawer opens its exact Project controls after reload and returns to the same filtered record',()=>{
 const origin=new URLSearchParams(`view=pilotage&projectId=${projectId}&recordId=${recordId}&q=design&status=open&returnTo=https%3A%2F%2Fexample.invalid`);
 const href=qualityDeliveryControlHref('asteria-industries',record,[record],origin);
 assert.ok(href);
 const {pathname,searchParams}=new URL(href,'http://localhost:3000');
 assert.equal(pathname,'/asteria-industries/projects/workflow');
 assert.equal(searchParams.get('section'),'deliveries');
 const selection=readProjectDeliveryControlSelection(searchParams);
 assert.ok(selection);
 assert.equal(resolveProjectDeliveryControl(selection,[{...record,project_id:otherProject},record]),record);
 assert.equal(resolveProjectDeliveryControl(selection,[{...record,project_id:otherProject}]),null);
 assert.equal(resolveProjectDeliveryControl(selection,[{...record,archived_at:'2026-11-14'}]),null);
 const back=qualityDeliveryControlReturnHref('asteria-industries',searchParams);
 assert.ok(back);
 const restored=new URL(back,'http://localhost:3000');
 assert.equal(restored.pathname,'/asteria-industries/qualite/livrables');
 assert.equal(restored.searchParams.get('q'),'design');
 assert.equal(restored.searchParams.get('status'),'open');
 assert.equal(restored.searchParams.has('returnTo'),false);
 assert.equal(resolveQualityDeliverable(readWorkspaceQuery(restored.searchParams,defaults,aliases),[record]),record);
 assert.equal(qualityDeliveryControlHref('asteria-industries',record,[],origin),null);
 assert.equal(qualityDeliveryControlHref('asteria-industries',record,[{...record,project_id:otherProject}],origin),null);
 assert.equal(qualityDeliveryControlReturnHref('asteria-industries',new URLSearchParams('deliveryOrigin=quality&deliveryId=bad')),null);
});

test('a Quality all-projects origin stays unfiltered after the round trip',()=>{
 const href=qualityDeliveryControlHref('nexa-conseil',record,[record],new URLSearchParams(`recordId=${recordId}&recordProjectId=${projectId}&q=design`));
 assert.ok(href);
 const back=qualityDeliveryControlReturnHref('nexa-conseil',new URL(href,'http://localhost:3000').searchParams);
 assert.ok(back);
 assert.equal(back,`/nexa-conseil/qualite/livrables?view=pilotage&recordId=${recordId}&recordProjectId=${projectId}&q=design`);
});

test('the task returns to WBS after consulting a linked deliverable and its Project controls',()=>{
 const tenant='asteria-industries',taskId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 const exact={...record,task_id:taskId};
 const wbs=new URLSearchParams({view:'architecture',planningTask:taskId,wbsView:'table',wbsFilters:'{"status":["En cours"]}'});
 const link=projectPlanningDeliverableHref(tenant,exact,wbs,'architecture');
 assert.ok(link);
 const quality=new URL(link,'http://localhost:3000');
 assert.equal(resolveQualityDeliverable(readWorkspaceQuery(quality.searchParams,defaults,aliases),[exact]),exact);
 const controlsHref=qualityDeliveryControlHref(tenant,exact,[exact],quality.searchParams);
 assert.ok(controlsHref);
 const controls=new URL(controlsHref,'http://localhost:3000');
 const selected=readProjectDeliveryControlSelection(controls.searchParams);
 assert.ok(selected);
 assert.equal(resolveProjectDeliveryControl(selected,[exact]),exact);
 const qualityReturnHref=qualityDeliveryControlReturnHref(tenant,controls.searchParams);
 assert.ok(qualityReturnHref);
 const qualityReturn=new URL(qualityReturnHref,'http://localhost:3000');
 assert.equal(resolveQualityDeliverable(readWorkspaceQuery(qualityReturn.searchParams,defaults,aliases),[exact]),exact);
 const source=projectDeliverablePlanningSource(tenant,exact,{project:{id:projectId},tasks:[{id:taskId,name:'Review'}]},qualityReturn.searchParams);
 assert.equal(source.kind,'linked');
 if(source.kind!=='linked')return;
 const taskReturn=new URL(source.href,'http://localhost:3000');
 assert.equal(readProjectDetailContext(taskReturn.searchParams).planningTask,taskId);
 assert.deepEqual(Object.fromEntries(taskReturn.searchParams),Object.fromEntries(wbs));
 quality.searchParams.append('sourcePlanningView','architecture');
 const ambiguous=qualityDeliveryControlHref(tenant,exact,[exact],quality.searchParams);
 assert.ok(ambiguous);
 assert.ok(!new URL(ambiguous,'http://localhost:3000').searchParams.get('deliveryOriginScope')?.includes('sourcePlanningView'));
});

test('duplicate selection keys block the requested drawer and its return while ambiguous scope is discarded',()=>{
 const valid=new URLSearchParams({deliveryId:recordId,deliveryProjectId:projectId,deliveryOrigin:'quality'});
 for(const key of ['deliveryId','deliveryProjectId','deliveryOrigin']){
  const duplicate=new URLSearchParams(valid);
  duplicate.append(key,valid.get(key)!);
  assert.equal(readProjectDeliveryControlSelection(duplicate),null);
  assert.equal(qualityDeliveryControlReturnHref('nexa-conseil',duplicate),null);
 }
 const scope=new URLSearchParams({projectId,q:'design',status:'open'});
 scope.append('projectId',otherProject);
 scope.append('q','other');
 valid.set('deliveryOriginScope',scope.toString());
 const back=qualityDeliveryControlReturnHref('nexa-conseil',valid);
 assert.ok(back);
 const restored=new URL(back,'http://localhost:3000').searchParams;
 assert.equal(restored.get('projectId'),null);
 assert.equal(restored.get('q'),null);
 assert.equal(restored.get('status'),'open');
 valid.append('deliveryOriginScope','q=also-ignored');
 const withoutScope=qualityDeliveryControlReturnHref('nexa-conseil',valid);
 assert.ok(withoutScope);
 assert.equal(new URL(withoutScope,'http://localhost:3000').searchParams.get('status'),null);
});

test('a milestone origin survives the optional controls round trip',()=>{
 const tenant='asteria-industries',milestoneId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 const exact={...record,milestone_id:milestoneId};
 const link=projectMilestoneDeliverableHref(tenant,exact,new URLSearchParams('ganttScale=month'));
 assert.ok(link);
 const quality=new URL(link,'http://localhost:3000');
 const controlsHref=qualityDeliveryControlHref(tenant,exact,[exact],quality.searchParams);
 assert.ok(controlsHref);
 const controls=new URL(controlsHref,'http://localhost:3000');
 const qualityReturnHref=qualityDeliveryControlReturnHref(tenant,controls.searchParams);
 assert.ok(qualityReturnHref);
 const qualityReturn=new URL(qualityReturnHref,'http://localhost:3000');
 assert.equal(resolveQualityDeliverable(readWorkspaceQuery(qualityReturn.searchParams,defaults,aliases),[exact]),exact);
 const source=projectDeliverableMilestoneSource(tenant,exact,{id:projectId},[{id:milestoneId,name:'Delivery'}],qualityReturn.searchParams);
 assert.ok(source);
 const back=new URL(source.href,'http://localhost:3000').searchParams;
 assert.deepEqual(readProjectPlanningMilestone(back),{requested:true,id:milestoneId});
 assert.equal(back.get('ganttScale'),'month');
 const milestones=[{id:milestoneId,name:'Delivery'}];
 assert.equal(projectDeliverableMilestoneSource(tenant,exact,{id:projectId},[...milestones,...milestones],qualityReturn.searchParams),null);
 for(const key of ['projectId','recordId','sourcePlanningMilestone']){
  const ambiguous=new URLSearchParams(qualityReturn.searchParams);
  ambiguous.append(key,ambiguous.get(key)!);
  assert.equal(projectDeliverableMilestoneSource(tenant,exact,{id:projectId},milestones,ambiguous),null);
 }
 const foreign=new URLSearchParams(qualityReturn.searchParams);
 foreign.set('recordId','ffffffff-ffff-4fff-8fff-ffffffffffff');
 assert.equal(projectDeliverableMilestoneSource(tenant,exact,{id:projectId},milestones,foreign),null);
 foreign.set('recordId',exact.id);
 foreign.set('recordProjectId','ffffffff-ffff-4fff-8fff-ffffffffffff');
 assert.equal(projectDeliverableMilestoneSource(tenant,exact,{id:projectId},milestones,foreign),null);
});

test('Project deliverable origin also survives the optional controls round trip',()=>{
 const tenant='asteria-industries',organizationId='organization-a';
 const exact={...record,organization_id:organizationId};
 const link=projectDeliverableQualityHref(tenant,exact,new URLSearchParams('q=specification&scopeStatus=active'),'cockpit');
 assert.ok(link);
 const quality=new URL(link,'http://localhost:3000');
 const controlsHref=qualityDeliveryControlHref(tenant,exact,[exact],quality.searchParams);
 assert.ok(controlsHref);
 const controls=new URL(controlsHref,'http://localhost:3000');
 const qualityReturnHref=qualityDeliveryControlReturnHref(tenant,controls.searchParams);
 assert.ok(qualityReturnHref);
 const qualityReturn=new URL(qualityReturnHref,'http://localhost:3000');
 const back=projectDeliverableReturnHref(tenant,organizationId,exact,{id:projectId},qualityReturn.searchParams);
 assert.ok(back);
 assert.deepEqual(Object.fromEntries(new URL(back,'http://localhost:3000').searchParams),{view:'cockpit',projectDeliverable:recordId,q:'specification',scopeStatus:'active'});
});

test('Project uses the selected row of its existing projection and exposes a read-only return',()=>{
 const component=readFileSync('src/components/p6/P6DeliveryControls.tsx','utf8');
 const workspace=readFileSync('src/components/p6/P6BusinessWorkspace.tsx','utf8');
 assert.match(workspace,/view==='deliveries'\?<P6DeliveryControls rows=\{m\?\.deliveries\?\?\[\]\}/);
 assert.match(component,/const selection=readProjectDeliveryControlSelection\(search\)/);
 assert.match(component,/const detail=!pending&&selection\?resolveProjectDeliveryControl\(selection,rows\):null/);
 assert.match(component,/const canReturnToQuality=!tenant\.loading&&!tenant\.error&&!tenant\.switching&&\(tenant\.active\?\.id===orgId\|\|tenant\.active\?\.slug===orgId\)&&tenant\.allowedModules\.includes\('quality'\)/);
 assert.match(component,/const returnHref=detail&&canReturnToQuality\?qualityDeliveryControlReturnHref/);
 assert.match(component,/useIsFetching\(\{queryKey:\['p6-business',orgId,'projects'\],exact:false\}\)/);
 assert.match(workspace,/queryKey:\['p6-business',orgId,module,offset\]/);
 assert.match(component,/requested&&!detail&&!pending&&!readFailed&&<P6EmptyState/);
 assert.match(component,/footer=\{returnHref&&<Link href=\{returnHref\}/);
});
