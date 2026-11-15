import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectDeliverableMilestoneSource,projectDeliverablePlanningSource,projectMilestoneDeliverableHref,projectMilestoneDeliverables,projectPlanningDeliverableHref,projectPlanningDeliverables,readProjectDetailContext,readProjectPlanningMilestone} from '../../src/lib/projects/projectDetailNavigation.ts';
import {projectDeliveryReviewHref,projectDeliveryReviewReturnHref,qualityDeliveryControlHref,qualityDeliveryControlReturnHref} from '../../src/lib/projects/qualityDeliverableNavigation.ts';
import {QualityDeliverableReadError,findQualityDeliveryControl,qualityDeliverableControlsAvailable,readQualityDeliverableContext,readQualityDeliveryControl} from '../../src/lib/projects/qualityDeliverableRead.ts';

const projectId='c2900f0c-84a2-41c4-93c2-a968d220a9cc';
const taskId='ae9ab7ec-bd32-4c98-8a56-4457d9eb9b8a';
const otherProjectId='f191e2fc-2a5a-4de9-999d-000000000001';
const scope={project:{id:projectId},tasks:[{id:taskId,name:'Revue de la procédure'}]};
const organizationId='tenant-1';
const record={id:'deliverable-1',organization_id:organizationId,project_id:projectId,archived_at:null,task_id:taskId};
const staffing={...scope,canWrite:true,people:[]};
const readOptions={organizationId,projectId,recordId:record.id,readDeliverable:async()=>record,readStaffing:async()=>Response.json(staffing),readMilestones:async()=>[]};
const rejectsFor=(reason:string)=>(error:unknown)=>error instanceof QualityDeliverableReadError&&error.reason===reason;

test('a Staffing 400 still returns the freshly authorized deliverable without Project enrichment',async()=>{
 let deliverableReads=0;
 const context=await readQualityDeliverableContext({...readOptions,
  readDeliverable:async()=>{deliverableReads++;return record;},
  readStaffing:async()=>Response.json({error:'STAFFING_DENIED',message:'Lecture des affectations indisponible.'},{status:400}),
  readMilestones:async()=>assert.fail('Do not read milestones without a confirmed Project context'),
 });
 assert.equal(deliverableReads,1);
 assert.deepEqual(context,{record,staffing:null,milestones:null});
 assert.equal(projectDeliverablePlanningSource('asteria-industries',record,context.staffing??{tasks:[]}).kind,'unavailable');
 const unavailable=await readQualityDeliverableContext({...readOptions,readStaffing:async()=>new Response(null,{status:503})});
 assert.deepEqual(unavailable,context);
});

test('no fiche or enrichment is returned on Project denial, hidden project, scope mismatch, or unconfirmed authorization',async()=>{
 for(const status of [401,403,404]) {
  await assert.rejects(readQualityDeliverableContext({...readOptions,readStaffing:async()=>new Response(null,{status})}),rejectsFor('projectDenied'));
 }
 await assert.rejects(readQualityDeliverableContext({...readOptions,readStaffing:async()=>Response.json({...staffing,project:{id:otherProjectId}})}),rejectsFor('projectDenied'));
 await assert.rejects(readQualityDeliverableContext({...readOptions,readStaffing:async()=>Response.json({error:'AUTHORIZATION_BACKEND_ERROR'},{status:503})}),rejectsFor('projectUnavailable'));
});

test('a missing, archived or cross-scope deliverable cannot fall back to the registry row',async()=>{
 for(const candidate of [null,{...record,id:'different'},{...record,organization_id:'tenant-2'},{...record,project_id:otherProjectId},{...record,archived_at:'2026-01-01'}]) {
  await assert.rejects(readQualityDeliverableContext({...readOptions,readDeliverable:async()=>candidate,readStaffing:async()=>new Response(null,{status:400})}),rejectsFor('recordUnavailable'));
 }
});

test('milestone failure keeps a confirmed WBS context for a reader, but creation still requires a full context',async()=>{
 const options={...readOptions,readMilestones:async()=>{throw Error('unavailable');}};
 const context=await readQualityDeliverableContext(options);
 assert.deepEqual(context,{record,staffing,milestones:null});
 await assert.rejects(readQualityDeliverableContext({...options,recordId:null}),rejectsFor('milestonesUnavailable'));
 await assert.rejects(readQualityDeliverableContext({...readOptions,recordId:null,readStaffing:async()=>new Response(null,{status:400})}),rejectsFor('projectUnavailable'));
});

test('the deliverable source opens the exact WBS task in the same tenant Project Planning view',()=>{
 const source=projectDeliverablePlanningSource('asteria-industries',{project_id:projectId,task_id:taskId},scope);
 assert.equal(source.kind,'linked');
 if(source.kind!=='linked')return;
 const url=new URL(source.href,'http://localhost:3000');
 assert.equal(url.pathname,`/asteria-industries/projects/${projectId}`);
 assert.equal(source.name,'Revue de la procédure');
 const context=readProjectDetailContext(url.searchParams);
 assert.equal(context.view,'planning');
 assert.equal(context.planningTask,taskId);
});

test('the deliverable distinguishes an unlinked WBS task from a source outside the authorized project read',()=>{
 assert.deepEqual(projectDeliverablePlanningSource('nexa',{project_id:projectId,task_id:null},scope),{kind:'not-linked'});
 for(const [record,authorized] of [
  [{project_id:projectId,task_id:taskId},{...scope,tasks:[]}],
  [{project_id:otherProjectId,task_id:taskId},scope],
  [{project_id:projectId,task_id:'wrong-id'},scope],
 ] as const)assert.deepEqual(projectDeliverablePlanningSource('nexa',record,authorized),{kind:'unavailable'});
});

test('a planning task opens only its live canonical deliverables and receives a scoped return if the task is verified',()=>{
 const recordId='c2920000-0000-4000-8000-000000000005';
 const exact={id:recordId,project_id:projectId,task_id:taskId,organization_id:organizationId,archived_at:null};
 const rows=[exact,{...exact,organization_id:'other'},{...exact,project_id:otherProjectId},{...exact,task_id:null},{...exact,archived_at:'2026-01-01'},{...exact,id:'legacy-code'}];
 assert.deepEqual(projectPlanningDeliverables(organizationId,projectId,taskId,rows),[exact]);
 const filters=new URLSearchParams('q=procedure&scopeStatus=open&scopeFrom=2026-01-01&scopeTo=2026-12-31&ganttScale=month&ganttCritical=yes&returnTo=https%3A%2F%2Fexternal.test');
 const href=projectPlanningDeliverableHref('asteria-industries',exact,filters);
 assert.ok(href);
 const url=new URL(href,'http://localhost:3000');
 assert.equal(url.pathname,'/asteria-industries/qualite/livrables');
 assert.equal(url.searchParams.get('projectId'),projectId);
 assert.equal(url.searchParams.get('recordId'),recordId);
 const source=projectDeliverablePlanningSource('asteria-industries',exact,scope,url.searchParams);
 assert.equal(source.kind,'linked');
 if(source.kind!=='linked')return;
 assert.equal(source.fromPlanning,true);
 const back=new URL(source.href,'http://localhost:3000');
 assert.equal(back.pathname,`/asteria-industries/projects/${projectId}`);
 assert.deepEqual(Object.fromEntries(back.searchParams),{view:'planning',planningTask:taskId,q:'procedure',scopeStatus:'open',scopeFrom:'2026-01-01',scopeTo:'2026-12-31',ganttScale:'month',ganttCritical:'yes'});
 assert.equal(projectDeliverablePlanningSource('asteria-industries',exact,{tasks:[]},url.searchParams).kind,'unavailable');
 url.searchParams.set('sourcePlanningTask',otherProjectId);
 const untrusted=projectDeliverablePlanningSource('asteria-industries',exact,scope,url.searchParams);
 assert.equal(untrusted.kind,'linked');
 if(untrusted.kind==='linked')assert.equal(new URL(untrusted.href,'http://localhost:3000').searchParams.has('q'),false);
});

test('a WBS deliverable returns to the exact source task with its representation and table scope',()=>{
 const exact={id:'c2920000-0000-4000-8000-000000000005',project_id:projectId,task_id:taskId,organization_id:organizationId};
 const filters=new URLSearchParams({view:'architecture',wbsView:'table',wbsFilters:'{"status":["En cours"]}',scopeStatus:'active',ganttView:'milestones'});
 const href=projectPlanningDeliverableHref('asteria-industries',exact,filters,'architecture');
 assert.ok(href);
 const origin=new URL(href,'http://localhost:3000').searchParams;
 assert.equal(origin.get('sourcePlanningView'),'architecture');
 const returned=projectDeliverablePlanningSource('asteria-industries',exact,scope,origin);
 assert.equal(returned.kind,'linked');
 if(returned.kind!=='linked')return;
 const back=new URL(returned.href,'http://localhost:3000');
 assert.equal(back.pathname,`/asteria-industries/projects/${projectId}`);
 assert.deepEqual(Object.fromEntries(back.searchParams),{view:'architecture',planningTask:taskId,scopeStatus:'active',wbsView:'table',wbsFilters:'{"status":["En cours"]}'});
 origin.append('sourcePlanningTask',taskId);
 const ambiguous=projectDeliverablePlanningSource('asteria-industries',exact,scope,origin);
 assert.equal(ambiguous.kind,'linked');
 if(ambiguous.kind==='linked')assert.deepEqual(Object.fromEntries(new URL(ambiguous.href,'http://localhost:3000').searchParams),{view:'planning',planningTask:taskId});
});

test('only a live canonical deliverable for the scoped milestone gets a return to that milestone',()=>{
 const milestoneId='f191e2fc-2a5a-4de9-999d-000000000005';
 const exact={id:'c2920000-0000-4000-8000-000000000005',project_id:projectId,milestone_id:milestoneId,organization_id:organizationId};
 const rows=[exact,{...exact,organization_id:'other'},{...exact,project_id:otherProjectId},{...exact,milestone_id:null},{...exact,archived_at:'2026-01-01'}];
 assert.deepEqual(projectMilestoneDeliverables(organizationId,projectId,milestoneId,rows),[exact]);
 const href=projectMilestoneDeliverableHref('asteria',exact,new URLSearchParams('q=handover&ganttScale=month&untrusted=removed'));
 assert.ok(href);
 const origin=new URL(href,'http://localhost:3000').searchParams;
 assert.equal(origin.get('recordId'),exact.id);
 const milestones=[{id:milestoneId,name:'Handover'}];
 const source=projectDeliverableMilestoneSource('asteria',exact,scope.project,milestones,origin);
 assert.ok(source);
 const back=new URL(source.href,'http://localhost:3000');
 assert.equal(back.pathname,`/asteria/projects/${projectId}`);
 assert.deepEqual(readProjectPlanningMilestone(back.searchParams),{requested:true,id:milestoneId});
 assert.deepEqual(Object.fromEntries(back.searchParams),{view:'planning',planningMilestone:milestoneId,q:'handover',ganttScale:'month'});
 assert.equal(projectDeliverableMilestoneSource('asteria',exact,undefined,milestones,origin),null);
 assert.equal(projectDeliverableMilestoneSource('asteria',exact,{id:otherProjectId},milestones,origin),null);
 assert.equal(projectDeliverableMilestoneSource('asteria',exact,scope.project,null,origin),null);
 origin.append('sourcePlanningMilestone',milestoneId);
 assert.equal(projectDeliverableMilestoneSource('asteria',exact,scope.project,milestones,origin),null);
});

test('Quality delegates deliverable creation and editing to the canonical Project forms',()=>{
 const source=readFileSync('src/components/quality/QualityDeliverableContext.tsx','utf8');
 assert.match(source,/<ProjectDeliverableCreateForm orgId=\{organizationId\}/);
 assert.match(source,/<ProjectEntityForm table="project_deliverables"/);
 assert.match(source,/canWrite&&staffing\?\.canWrite===true&&milestones!==null/);
 assert.match(source,/eq\('organization_id',organizationId\)/);
 assert.match(source,/qualityDeliveryControlHref\(orgId,record,\[controlPage\.control\],searchParams,controlPage\.offset\)/);
 assert.match(source,/\{controlHref&&<Link[^>]+href=\{controlHref\}/);
 assert.match(source,/canReadControls=canReturnToProject&&query\.isFetchedAfterMount&&!query\.isFetching&&!query\.error/);
 assert.match(source,/const controlPage=canReadControls&&controls\.isFetchedAfterMount&&!controls\.isFetching&&!controls\.error/);
 assert.match(source,/queryKey:\['quality-deliverable-controls',orgId,organizationId,projectId,recordId\]/);
 assert.match(source,/canReadControls&&controls\.error&&<P6Button/);
 assert.match(source,/controlHref&&control\?\.policyConfigured&&record/);
 assert.match(source,/projectDeliverablePlanningSource\(orgId,\{project_id:record\.project_id,task_id:record\.task_id\},staffing\?\?\{tasks:\[\]\},searchParams\)/);
 assert.match(source,/!query\.isFetchedAfterMount\|\|query\.error/);
 assert.match(source,/planningSource\?\.kind==='linked'&&<Link[^>]+href=\{planningSource.href\}/);
 assert.match(source,/record&&canReturnToProject&&!query\.isFetching\?projectDeliverableMilestoneSource\(orgId,record,staffing\?\.project\?\?verifiedProject,milestones,searchParams\)/);
 assert.match(source,/\.select\('id,name,organization_id,project_id,archived_at'\)\.eq\('organization_id',organizationId\)\.eq\('project_id',projectId\)\.is\('archived_at',null\)/);
 assert.match(source,/milestoneId\?milestones\.eq\('id',milestoneId\):milestones/);
 assert.match(source,/No milestone linked/);
 assert.match(source,/Jalon lié non vérifiable/);
 assert.match(source,/milestoneSource&&<Link[^>]+href=\{milestoneSource.href\}/);
 const project=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(project,/planningTask&&canReadPlanningDeliverables\?projectPlanningDeliverables\(data\.organization\.id,id,planningTask\.id,data\.deliverables\)/);
 assert.match(project,/projectPlanningDeliverableHref\(orgId,deliverable,searchParams,taskView\)/);
 assert.doesNotMatch(source,/\.insert\(|\.update\(|\.delete\(|\.upsert\(/);
});

test('direct editing cannot replace delivery controls, transmission or client decisions',()=>{
 const source=readFileSync('src/components/projects/ProjectEntityForm.tsx','utf8');
 assert.match(source,/deliveryControlled=new Set<string>\(DELIVERY_WORKFLOW_FIELDS\)/);
 assert.match(source,/deliveryControlled\.has\(item\.key\)/);
 assert.match(source,/if\(item\.readonly\|\|/);
});

test('the Quality drawer calls the exact Project references view without Staffing registers',()=>{
 const source=readFileSync('src/components/quality/QualityDeliverableContext.tsx','utf8');
 assert.match(source,/projects\/\$\{encodeURIComponent\(projectId\)\}\/staffing\?view=references/);
 assert.match(source,/signal,cache:'no-store'/);
});

test('a confirmed minimal Project read restores navigation during a Staffing outage without granting edit',async()=>{
 const readStaffing=async()=>Response.json({error:'STAFFING_PROJECT_SOURCE_UNAVAILABLE'},{status:503});
 const readProjectReference=async()=>Response.json({project:{id:projectId,organization_id:organizationId}});
 const degraded=await readQualityDeliverableContext({...readOptions,readStaffing,readProjectReference});
 assert.deepEqual(degraded,{record,staffing:null,milestones:null,verifiedProject:{id:projectId}});
 const wrongTenant=await readQualityDeliverableContext({...readOptions,readStaffing,
  readProjectReference:async()=>Response.json({project:{id:projectId,organization_id:'tenant-2'}}),
 });
 assert.deepEqual(wrongTenant,{record,staffing:null,milestones:null});
 await assert.rejects(readQualityDeliverableContext({...readOptions,readStaffing,readProjectReference:async()=>new Response(null,{status:403})}),rejectsFor('projectDenied'));
 await assert.rejects(readQualityDeliverableContext({...readOptions,readStaffing:async()=>new Response(null,{status:403}),
  readProjectReference:async()=>assert.fail('No fallback after explicit denial'),
 }),rejectsFor('projectDenied'));
});

test('the independent milestone read restores the exact planning return after a Staffing outage',async()=>{
 const milestoneId='f191e2fc-2a5a-4de9-999d-000000000005';
 const linked={...record,id:'c2920000-0000-4000-8000-000000000005',milestone_id:milestoneId};
 const milestone={id:milestoneId,name:'Handover',organization_id:organizationId,project_id:projectId,archived_at:null};
 const calls:string[]=[];
 const fetchOptions={...readOptions,recordId:linked.id,readDeliverable:async()=>linked,
  readStaffing:async()=>Response.json({error:'STAFFING_PROJECT_SOURCE_UNAVAILABLE'},{status:503}),
  readProjectReference:async()=>{calls.push('Project READ');return Response.json({project:{id:projectId,organization_id:organizationId}});},
  readMilestones:async(id?:string)=>{calls.push('milestone '+id);return [milestone];},
 };
 const context=await readQualityDeliverableContext(fetchOptions);
 assert.deepEqual(calls,['Project READ','milestone '+milestoneId]);
 assert.deepEqual(context,{record:linked,staffing:null,milestones:[milestone],verifiedProject:{id:projectId}});
 assert.equal(projectDeliverablePlanningSource('asteria-industries',linked,context.staffing??{tasks:[]}).kind,'unavailable');
 const href=projectMilestoneDeliverableHref('asteria-industries',linked,new URLSearchParams('ganttScale=month&q=handover&returnTo=https://outside.invalid'))!;
 const reloaded=new URL(new URL(href,'http://localhost').href);
 const source=projectDeliverableMilestoneSource('asteria-industries',linked,context.verifiedProject,context.milestones,reloaded.searchParams);
 assert.ok(source);
 const back=new URL(source.href,'http://localhost');
 assert.equal(back.pathname,'/asteria-industries/projects/'+projectId);
 assert.deepEqual(Object.fromEntries(back.searchParams),{view:'planning',planningMilestone:milestoneId,q:'handover',ganttScale:'month'});
});

test('missing, foreign or inconsistent milestone evidence never creates Planning links or write authority',async()=>{
 const milestoneId='f191e2fc-2a5a-4de9-999d-000000000005';
 const linked={...record,id:'c2920000-0000-4000-8000-000000000005',milestone_id:milestoneId};
 const milestone={id:milestoneId,name:'Handover',organization_id:organizationId,project_id:projectId,archived_at:null};
 const fetchOptions={...readOptions,recordId:linked.id,readDeliverable:async()=>linked,
  readStaffing:async()=>Response.json({error:'STAFFING_PROJECT_SOURCE_UNAVAILABLE'},{status:503}),
  readProjectReference:async()=>Response.json({project:{id:projectId,organization_id:organizationId}}),
 };
 const href=projectMilestoneDeliverableHref('asteria-industries',linked,new URLSearchParams())!;
 const reloaded=new URL(href,'http://localhost');
 for(const rows of [[],[{...milestone,id:taskId}],[{...milestone,organization_id:'tenant-2'}],[{...milestone,project_id:otherProjectId}],
  [milestone,milestone],[{...milestone,archived_at:'2026-11-15'}]]){
  const context=await readQualityDeliverableContext({...fetchOptions,readMilestones:async()=>rows});
  assert.equal(context.staffing,null);
  assert.deepEqual(context.milestones,rows.length===0?[]:null);
  assert.equal(projectDeliverableMilestoneSource('asteria-industries',linked,context.verifiedProject,context.milestones,reloaded.searchParams),null);
 }
 const sourceError=await readQualityDeliverableContext({...fetchOptions,readMilestones:async()=>{throw Error('RLS read unavailable');}});
 assert.deepEqual(sourceError,{record:linked,staffing:null,milestones:null,verifiedProject:{id:projectId}});
 let attemptedReads=0;
 const readMilestones=async()=>{attemptedReads++;return [milestone];};
 for(const status of [401,403,404]){
  await assert.rejects(readQualityDeliverableContext({...fetchOptions,readProjectReference:async()=>new Response(null,{status}),readMilestones}),rejectsFor('projectDenied'));
 }
 const wrongTenant=await readQualityDeliverableContext({...fetchOptions,readProjectReference:async()=>Response.json({project:{id:projectId,organization_id:'tenant-2'}}),readMilestones});
 assert.equal(wrongTenant.verifiedProject,undefined);
 assert.equal(attemptedReads,0);
});

test('an exact alternate Project READ unlocks just the unique governed delivery checks and its review',async()=>{
 const id='c2920000-0000-4000-8000-000000000005';
 const liveRecord={...record,id};
 const readStaffing=async()=>Response.json({error:'STAFFING_PROJECT_SOURCE_UNAVAILABLE'},{status:503});
 const verified=await readQualityDeliverableContext({...readOptions,recordId:id,readDeliverable:async()=>liveRecord,readStaffing,
  readProjectReference:async()=>Response.json({project:{id:projectId,organization_id:organizationId}}),
 });
 assert.equal(verified.staffing,null);
 assert.equal(verified.milestones,null);
 assert.equal(qualityDeliverableControlsAvailable(verified,organizationId,projectId),true);
 const allowed={id,project_id:projectId,policyConfigured:true,internalChecksComplete:false};
 const foreign={...allowed,project_id:otherProjectId};
 assert.deepEqual(readQualityDeliveryControl(verified,organizationId,projectId,{deliveries:[foreign,allowed]}),allowed);
 assert.equal(readQualityDeliveryControl(verified,'foreign-tenant',projectId,{deliveries:[allowed]}),null);
 assert.equal(readQualityDeliveryControl(verified,organizationId,otherProjectId,{deliveries:[foreign]}),null);
 for(const deliveries of [[foreign],[allowed,allowed],[{...allowed,policyConfigured:null}],[{...allowed,archived_at:'2026-11-14'}],[]]){
  assert.equal(readQualityDeliveryControl(verified,organizationId,projectId,{deliveries}),null);
 }
 assert.equal(readQualityDeliveryControl(verified,organizationId,projectId,{deliveries:null}),null);
 assert.deepEqual(readQualityDeliveryControl(verified,organizationId,projectId,{deliveries:[{...allowed,internalChecksComplete:null}]}),
  {id,project_id:projectId,policyConfigured:true});
 const noReference=await readQualityDeliverableContext({...readOptions,recordId:id,readDeliverable:async()=>liveRecord,readStaffing,
  readProjectReference:async()=>Response.json({project:{id:projectId,organization_id:'another'}}),
 });
 assert.equal(qualityDeliverableControlsAvailable(noReference,organizationId,projectId),false);
 assert.equal(readQualityDeliveryControl(noReference,organizationId,projectId,{deliveries:[allowed]}),null);

 const origin=new URLSearchParams({view:'pilotage',projectId,recordId:id,recordProjectId:projectId,q:'procedure'});
 const controlsHref=qualityDeliveryControlHref('asteria',liveRecord,[allowed],origin);
 assert.ok(controlsHref);
 const controls=new URL(controlsHref,'http://localhost:3000');
 const reviewHref=projectDeliveryReviewHref('asteria',liveRecord,[allowed],controls.searchParams);
 assert.ok(reviewHref);
 const reviews=new URL(reviewHref,'http://localhost:3000');
 const returned=projectDeliveryReviewReturnHref('asteria',reviews.searchParams);
 assert.equal(returned,controlsHref);
 const qualityHref=qualityDeliveryControlReturnHref('asteria',new URL(returned!,'http://localhost:3000').searchParams);
 assert.ok(qualityHref);
 assert.deepEqual(Object.fromEntries(new URL(qualityHref,'http://localhost:3000').searchParams),Object.fromEntries(origin));
});


test('the protected Quality drawer finds the exact controls on a later page and rejects incomplete coverage',async()=>{
 const id='c2920000-0000-4000-8000-000000000005';
 const liveRecord={...record,id};
 const verified=await readQualityDeliverableContext({...readOptions,recordId:id,readDeliverable:async()=>liveRecord});
 const allowed={id,project_id:projectId,policyConfigured:true,internalChecksComplete:false};
 const rows=(start:number)=>Array.from({length:50},(_,index)=>({...allowed,id:'e5000000-0000-4000-8000-'+String(start+index).padStart(12,'0')}));
 const full=rows(0),signal=new AbortController().signal;
 const offsets:number[]=[];
 const result=await findQualityDeliveryControl(verified,organizationId,projectId,async offset=>{
  offsets.push(offset);
  return {offset,deliveries:offset===0?full:[allowed]};
 },signal);
 assert.deepEqual(result,{control:allowed,offset:50});
 assert.deepEqual(offsets,[0,50]);
 const miss=await findQualityDeliveryControl(verified,organizationId,projectId,async offset=>({offset,deliveries:[]}),signal);
 assert.equal(miss,null);
 await assert.rejects(findQualityDeliveryControl(verified,organizationId,projectId,async offset=>({offset,deliveries:rows(offset)}),signal),/DELIVERY_CONTROLS_INCOMPLETE/);
 for(const deliveries of [[...full,allowed],[{...allowed,project_id:otherProjectId}],[allowed,allowed],[{...allowed,policyConfigured:null}]]){
  await assert.rejects(findQualityDeliveryControl(verified,organizationId,projectId,async offset=>({offset,deliveries}),signal),/DELIVERY_CONTROLS_UNAVAILABLE/);
 }
 await assert.rejects(findQualityDeliveryControl(verified,organizationId,projectId,async offset=>({offset,deliveries:full}),signal),/DELIVERY_CONTROLS_UNAVAILABLE/);
 await assert.rejects(findQualityDeliveryControl(verified,organizationId,projectId,async offset=>({offset:offset+50,deliveries:[allowed]}),signal),/DELIVERY_CONTROLS_UNAVAILABLE/);
 assert.equal(await findQualityDeliveryControl(verified,'wrong-tenant',projectId,async()=>assert.fail('Do not query across tenant boundaries'),signal),null);
 const aborted=new AbortController();
 aborted.abort();
 await assert.rejects(findQualityDeliveryControl(verified,organizationId,projectId,async()=>assert.fail('Do not query after close'),aborted.signal),{name:'AbortError'});
});

test('the fallback verifies the same exact project READ before returning the minimal reference',()=>{
 const api=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/staffing/route.ts','utf8');
 const section=api.slice(api.indexOf("search.get('view')==='project-reference'"),api.indexOf('const s=await scoped(context)'));
 assert.match(section,/PILOT_ROUTE_POLICIES.projectDetail,resource:\{type:'project',id\}/);
 assert.match(section,/p_permission_key:'READ',p_scope_key:'project',p_scope_id:id/);
 assert.match(section,/\.select\('id,organization_id'\)[\s\S]*?\.eq\('organization_id',access\.organizationId\)\.eq\('id',id\)\.is\('archived_at',null\)/);
});
