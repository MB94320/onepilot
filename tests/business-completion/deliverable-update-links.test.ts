import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as projectMutationContract from '../../src/lib/projects/projectMutationContract.ts';
import {sameOriginBusinessRequest} from '../../src/lib/business/requestSecurity.ts';
import {sanitizeProjectMutationPatch,DELIVERY_WORKFLOW_FIELDS} from '../../src/lib/projects/projectMutationContract.ts';
import {deliverableMutationMatches,isNewerDeliverableVersion,mutateProjectRecord,UnconfirmedDeliverableMutation} from '../../src/lib/projects/projectMutations.ts';

const task='99999999-0000-4000-8000-000000000001';
const milestone='99999999-0000-4000-8000-000000000002';

test('deliverable UPDATE accepts canonical references, not free text or missing WBS',()=>{
 assert.deepEqual(sanitizeProjectMutationPatch('project_deliverables',{task_id:task,milestone_id:milestone}),{ok:true,patch:{task_id:task,milestone_id:milestone}});
 assert.equal(sanitizeProjectMutationPatch('project_deliverables',{milestone_id:null}).ok,true);
 for(const patch of [{task_id:null},{task_id:''},{task_id:'WBS-1'},{milestone_id:'JAL-1'},{milestone_id:false}])assert.equal(sanitizeProjectMutationPatch('project_deliverables',patch).ok,false);
 assert.equal(sanitizeProjectMutationPatch('project_milestones',{task_id:task}).ok,false);
 assert.equal(sanitizeProjectMutationPatch('project_deliverables',{project_id:task}).ok,false);
});

test('generic UPDATE cannot bypass internal controls, transmission or client decision commands',()=>{
 for(const key of DELIVERY_WORKFLOW_FIELDS)assert.deepEqual(sanitizeProjectMutationPatch('project_deliverables',{[key]:'forged'}),{ok:false,code:'DELIVERY_WORKFLOW_REQUIRED'});
 assert.equal(sanitizeProjectMutationPatch('project_deliverables',{description:'Préparation réelle',evidence_url:'preuve-production-versionnée'}).ok,true);
});

test('UPDATE checks referenced rows against tenant, project and archive state before writing',()=>{
 const source=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts','utf8');
 const block=source.slice(source.indexOf('if (table === "project_deliverables")'),source.indexOf('if (table === "project_projects" &&'));
 assert.match(block,/\["task_id", "project_tasks"\]/);
 assert.match(block,/\["milestone_id", "project_milestones"\]/);
 assert.match(block,/eq\("organization_id", access.organizationId\)/);
 assert.match(block,/eq\("project_id", projectId\)\.is\("archived_at", null\)/);
 assert.match(block,/PLANNING_REFERENCE_SCOPE_MISMATCH/);
 assert.match(source,/await requireProjectEditAccess\(orgId,projectId\)/);
});

test('the shared editor exposes governed links and explicitly distinguishes historical quality state',()=>{
 const source=readFileSync('src/components/projects/ProjectEntityForm.tsx','utf8');
 assert.match(source,/title=\{deliveryEnglish\?\.links\?\?"Liens WBS et jalon"\}/);
 assert.match(source,/label=\{key==='task_id'\?\(deliveryEnglish\?\.task\?\?'Tâche WBS source'\):\(deliveryEnglish\?\.milestone\?\?'Jalon lié'\)\}/);
 assert.match(source,/planningLinks\.isPending\|\|Boolean\(planningLinks\.error\)/);
 assert.match(source,/Ancien statut qualité \(historique\)/);
 assert.match(source,/distincte des contrôles internes courants/);
});

test('the governed editor only trusts an explicit reply for the same deliverable and rejects authorization errors',async()=>{
 const input={orgId:'asteria',projectId:task,recordId:milestone,table:'project_deliverables',operation:'modify',patch:{task_id:task},expectedUpdatedAt:'2026-11-06T15:00:00.123456+00:00'} as const;
 const original=globalThis.fetch;
 try{
  for(const reply of [
   () => Promise.resolve(Response.json({ok:true,operation:'modify',recordId:task})),
   () => Promise.resolve(Response.json({ok:true,operation:'archive',recordId:milestone})),
   () => Promise.resolve(new Response(null,{status:204})),
   () => Promise.resolve(Response.json({error:'AUTHORIZATION_BACKEND_ERROR'},{status:503})),
   () => Promise.reject(Error('lost response')),
  ]){
   globalThis.fetch=reply;
   await assert.rejects(mutateProjectRecord(input),UnconfirmedDeliverableMutation);
  }
  globalThis.fetch=()=>Promise.resolve(Response.json({error:'GRANT_DENIED'},{status:403}));
  await assert.rejects(mutateProjectRecord(input),/droit de modification/);
  globalThis.fetch=(url,request)=>{
   assert.equal(url,'/api/organizations/asteria/projects/'+task+'/mutations');
   assert.equal(request?.method,'PATCH');
   assert.equal(request?.credentials,'same-origin');
   assert.deepEqual(JSON.parse(String(request?.body)).patch,{task_id:task});
   assert.equal(JSON.parse(String(request?.body)).expectedUpdatedAt,input.expectedUpdatedAt);
   return Promise.resolve(Response.json({ok:true,operation:'modify',recordId:milestone}));
  };
  await mutateProjectRecord(input);
 }finally{globalThis.fetch=original;}
});

test('a real deliverable PATCH conditions the update on the exact stored version and active row',async()=>{
 const tenant='99999999-0000-4000-8000-000000000003';
 const version='2026-11-06T15:00:00.123456+00:00';
 const source=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts','utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 class AuthorizationError extends Error{code='GRANT_DENIED';status=403;}
 for(const scenario of ['success','same-millisecond','clock-behind','trigger-newer','trigger-unchanged','trigger-older','missing-version','invalid-version','stale','archived-before','archived-during','denied','rls-error'] as const){
  const now=scenario==='same-millisecond'?'2026-11-06T15:00:00.123Z':scenario==='clock-behind'?'2026-11-06T14:59:59.999Z':'2026-11-06T15:00:00.200Z';
  const writes:Record<string,unknown>[]=[];
  const scopes:Record<string,unknown>[]=[];
  let stored={id:milestone,organization_id:tenant,project_id:task,updated_at:scenario==='stale'?'2026-11-06T15:00:00.123457+00:00':version,
   archived_at:scenario==='archived-before'?'2026-11-07':null,description:'Original'};
  const deps:Record<string,unknown>={
   'next/server':{NextResponse:Response},
   '@/lib/projects/projectMutationContract':projectMutationContract,
   '@/lib/projects/projectMutations':{isNewerDeliverableVersion},
   '@/lib/business/requestSecurity':{sameOriginBusinessRequest},
   '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:AuthorizationError},
   '@/lib/server/authorization/projectEditAccess':{requireProjectEditAccess:async(orgId:string,id:string)=>{
    if(scenario==='denied'||orgId!=='asteria'||id!==task)throw new AuthorizationError();
    return {organizationId:tenant};
   }},
   '@/lib/supabase/server':{createClient:async()=>({from(table:string){
    assert.equal(table,'project_deliverables');
    const where:Record<string,unknown>={};
    let patch:Record<string,unknown>|undefined;
    const query={
     select(){return query;},
     eq(key:string,value:unknown){where[key]=value;return query;},
     is(key:string,value:unknown){where[key]=value;return query;},
     update(body:Record<string,unknown>){patch=body;return query;},
     async maybeSingle(){
      if(patch){
       scopes.push({...where});
       if(scenario==='archived-during')stored={...stored,archived_at:'2026-11-08'};
       if(scenario==='rls-error')return {data:null,error:{code:'42501'}};
      }
      if(!Object.entries(where).every(([key,value])=>stored[key as keyof typeof stored]===value))return {data:null,error:null};
      if(patch){
       writes.push(patch);
       stored={...stored,...patch};
       if(scenario==='trigger-newer')stored={...stored,updated_at:'2026-11-06T15:00:00.123457+00:00'};
       if(scenario==='trigger-unchanged')stored={...stored,updated_at:'2026-11-06T16:00:00.123456+01:00'};
       if(scenario==='trigger-older')stored={...stored,updated_at:'2026-11-06T15:00:00.123455+00:00'};
      }
      return {data:{id:stored.id,updated_at:stored.updated_at},error:null};
     },
    };
    return query;
   }})},
  };
  const exports:Record<string,unknown>={};
  class Clock extends Date {
   static now(){return Date.parse(now);}
  }
  new Function('require','exports','Date',compiled)((name:string)=>deps[name]??{},exports,Clock);
  const handler=exports.PATCH as typeof import('../../src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts').PATCH;
  const attached=scenario==='missing-version'?undefined:scenario==='invalid-version'?'2026-11-06':version;
  const request=new Request('http://localhost/api/organizations/asteria/projects/'+task+'/mutations',{
   method:'PATCH',headers:{Origin:'http://localhost','Content-Type':'application/json'},body:JSON.stringify({
    table:'project_deliverables',operation:'modify',recordId:milestone,patch:{description:'Revised'},expectedUpdatedAt:attached,
   }),
  });
  const response=await handler(request,{params:Promise.resolve({orgId:'asteria',id:task})});
  const expected={success:200,'same-millisecond':200,'clock-behind':200,'trigger-newer':200,'trigger-unchanged':503,'trigger-older':503,
   'missing-version':400,'invalid-version':400,stale:409,'archived-before':404,'archived-during':409,denied:403,'rls-error':403};
  assert.equal(response.status,expected[scenario],scenario);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  if(expected[scenario]===409)assert.equal((await response.json()).error,'DELIVERABLE_VERSION_CONFLICT');
  if(expected[scenario]===400)assert.equal((await response.json()).error,'DELIVERABLE_VERSION_REQUIRED');
  if(expected[scenario]===503)assert.equal((await response.json()).error,'DELIVERABLE_UPDATE_UNCONFIRMED');
  const committed=expected[scenario]===200||expected[scenario]===503;
  assert.equal(writes.length,committed?1:0);
  assert.equal(stored.description,committed?'Revised':'Original');
  if(committed){
   assert.equal(writes[0].updated_at,['same-millisecond','clock-behind'].includes(scenario)?'2026-11-06T15:00:00.124Z':now);
   assert.equal(isNewerDeliverableVersion(stored.updated_at,version),expected[scenario]===200);
  }
  if(committed||['stale','archived-during','rls-error'].includes(scenario)){
   assert.deepEqual(scopes,[{id:milestone,organization_id:tenant,project_id:task,updated_at:version,archived_at:null}]);
  }else assert.deepEqual(scopes,[]);
 }
});

test('the deliverable is verified only when the current tenant/project row contains every edited value',()=>{
 const organizationId='99999999-0000-4000-8000-000000000003';
 const previousUpdatedAt='2026-11-06T15:00:00.000002Z';
 const patch={task_id:task,milestone_id:null,description:'Revised'};
 const attempt={organizationId,projectId:task,recordId:milestone,previousUpdatedAt,patch};
 const fresh={id:milestone,organization_id:organizationId,project_id:task,archived_at:null,updated_at:'2026-11-06T15:00:00.000004Z',...patch};
 assert.equal(deliverableMutationMatches(attempt,fresh),true);
 for(const row of [null,{...fresh,id:task},{...fresh,organization_id:task},{...fresh,project_id:organizationId},{...fresh,archived_at:'2026-11-06'},{...fresh,updated_at:previousUpdatedAt},{...fresh,updated_at:'2026-11-06T16:00:00.000002+01:00'},
  {...fresh,updated_at:'2026-11-06T14:59:59.000004Z'},{...fresh,description:'Old'}, {...fresh,milestone_id:milestone},{...fresh,task_id:null}]){
  assert.equal(deliverableMutationMatches(attempt,row),false);
 }
 const form=readFileSync('src/components/projects/ProjectEntityForm.tsx','utf8');
 assert.match(form,/if\(table!=='project_deliverables'&&table!=='project_milestones'\)return;/);
 assert.match(form,/from\(table\)\.select\('\*'\)\s+\.eq\('organization_id',organizationId\)\.eq\('project_id',projectId\)\.eq\('id',attempt\.recordId\)\.is\('archived_at',null\)\.maybeSingle\(\)/);
 assert.match(form,/async function retryVerification\(\)\{[^]*?try\{await verifyPlanningRecord\(unconfirmed\);\}/);
 assert.doesNotMatch(form.slice(form.indexOf('async function retryVerification()'),form.indexOf('async function save()')),/mutateProjectRecord/);
 assert.match(form,/if\(error\|\|!stored\|\|!deliverableMutationMatches\(attempt,stored\)\)/);
 assert.match(form,/else onVerifiedDeliverable\?\.\(stored\);\s*onSaved\(\);\s*onClose\(\)/);
 const page=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(page,/deliveryEditorCanSave=canManage&&!tenantLoading&&!tenantSwitching&&!tenantError&&active\?\.id===data\.organization\.id/);
 assert.match(page,/queryClient\.setQueryData<Awaited<ReturnType<typeof loadProject>>>\(\['project-detail',orgId,id\]/);
 assert.match(page,/onVerifiedDeliverable=\{entityEditing\.table==='project_deliverables'\?acceptVerifiedDeliverable:undefined\}/);
});
