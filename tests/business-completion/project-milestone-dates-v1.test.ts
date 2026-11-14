import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';
import * as contract from '../../src/lib/projects/projectMutationContract.ts';
import {planningDateOutsideProject} from '../../src/lib/projects/planningRecord.ts';
import {sameOriginBusinessRequest} from '../../src/lib/business/requestSecurity.ts';

const tenant='10000000-0000-4000-8000-000000000001';
const project='20000000-0000-4000-8000-000000000001';
const record='30000000-0000-4000-8000-000000000001';
const window={start_date:'2026-11-09',end_date:'2026-11-20'};
const route=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts','utf8');
const compiled=ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;

test('planning fields reject impossible dates and preserve explicitly empty forecast and actual',()=>{
 const sanitize=(patch:Record<string,unknown>)=>contract.sanitizeProjectMutationPatch('project_milestones',patch);
 for(const invalid of [null,'',true,20261109,'2026-02-29','2026-11-31','2026-04-31','2026-11-10T12:30:00Z']){
  assert.deepEqual(sanitize({planned_date:invalid}),{ok:false,code:'INVALID_MILESTONE_DATE'});
 }
 assert.equal(sanitize({forecast_date:'2026-02-30'}).ok,false);
 assert.equal(sanitize({actual_date:'2026-02-30'}).ok,false);
 assert.deepEqual(sanitize({forecast_date:null,actual_date:null}),{ok:true,patch:{forecast_date:null,actual_date:null}});
 assert.equal(sanitize({planned_date:'2028-02-29'}).ok,true);
 assert.equal(planningDateOutsideProject('2026-11-09',window),false);
 assert.equal(planningDateOutsideProject('2026-11-20',window),false);
 assert.equal(planningDateOutsideProject('2026-11-21',{start_date:window.start_date}),false);
 assert.equal(planningDateOutsideProject('2026-11-08',{end_date:window.end_date}),false);
});

type Scenario={name:string;patch:Record<string,unknown>;status:number;code?:string;denied?:boolean;hidden?:boolean;projectUnavailable?:boolean;projectMissing?:boolean};
const scenarios:Scenario[]=[
 {name:'start inclusive',patch:{planned_date:'2026-11-09'},status:200},
 {name:'end inclusive',patch:{planned_date:'2026-11-20'},status:200},
 {name:'late forecast and actual',patch:{forecast_date:'2026-11-21',actual_date:'2026-11-23'},status:200},
 {name:'clear forecast',patch:{forecast_date:null},status:200},
 {name:'unrelated edit',patch:{description:'Updated milestone description'},status:200},
 {name:'planned out of bounds early',patch:{planned_date:'2026-11-08'},status:400,code:'PLANNING_DATE_OUTSIDE_PROJECT'},
 {name:'planned out of bounds late',patch:{planned_date:'2026-11-21'},status:400,code:'PLANNING_DATE_OUTSIDE_PROJECT'},
 {name:'invalid planned date',patch:{planned_date:'2026-11-31'},status:400,code:'INVALID_MILESTONE_DATE'},
 {name:'write denied',patch:{planned_date:'2026-11-13'},status:403,code:'GRANT_DENIED',denied:true},
 {name:'milestone hidden',patch:{planned_date:'2026-11-13'},status:404,code:'PROJECT_MUTATION_RESOURCE_NOT_FOUND',hidden:true},
 {name:'project missing',patch:{planned_date:'2026-11-13'},status:404,code:'PROJECT_NOT_FOUND',projectMissing:true},
 {name:'project reference read unavailable',patch:{planned_date:'2026-11-13'},status:503,code:'PROJECT_MUTATION_LOOKUP_FAILED',projectUnavailable:true},
];

test('PATCH verifies project bounds under the exact tenant/project after permission and leaves other facts writable',async()=>{
 class AuthorizationError extends Error{code='GRANT_DENIED';status=403;}
 for(const scenario of scenarios){
  const reads:{table:string;where:Record<string,unknown>}[]=[];
  const writes:{patch:Record<string,unknown>;where:Record<string,unknown>}[]=[];
  const deps:Record<string,unknown>={
   'next/server':{NextResponse:Response},
   '@/lib/projects/projectMutationContract':contract,
   '@/lib/projects/planningRecord':{planningDateOutsideProject},
   '@/lib/business/requestSecurity':{sameOriginBusinessRequest},
   '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:AuthorizationError},
   '@/lib/server/authorization/projectEditAccess':{requireProjectEditAccess:async(orgId:string,id:string)=>{
    if(scenario.denied||orgId!=='asteria'||id!==project)throw new AuthorizationError();
    return {organizationId:tenant};
   }},
   '@/lib/supabase/server':{createClient:async()=>({from(table:string){
    const where:Record<string,unknown>={};
    let patch:Record<string,unknown>|undefined;
    const query={
     select(){return query;},
     eq(key:string,value:unknown){where[key]=value;return query;},
     update(body:Record<string,unknown>){patch=body;return query;},
     async maybeSingle(){
      if(patch){writes.push({patch,where:{...where}});return {data:{id:record},error:null};}
      reads.push({table,where:{...where}});
      if(table==='project_projects'){
       if(scenario.projectUnavailable)return {data:null,error:{code:'PGRST'}};
       return {data:scenario.projectMissing?null:{id:project,...window},error:null};
      }
      return {data:scenario.hidden?null:{id:record},error:null};
     },
    };
    return query;
   }})},
  };
  const output:Record<string,unknown>={};
  new Function('require','exports',compiled)((name:string)=>deps[name]??{},output);
  const handler=output.PATCH as typeof import('../../src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts').PATCH;
  const request=new Request('http://localhost/api/organizations/asteria/projects/'+project+'/mutations',{
   method:'PATCH',headers:{Origin:'http://localhost','Content-Type':'application/json'},body:JSON.stringify({
    table:'project_milestones',operation:'modify',recordId:record,patch:scenario.patch,
   }),
  });
  const response=await handler(request,{params:Promise.resolve({orgId:'asteria',id:project})});
  assert.equal(response.status,scenario.status,scenario.name);
  if(scenario.code)assert.equal((await response.json()).error,scenario.code,scenario.name);
  const milestoneRead=reads.find(read=>read.table==='project_milestones');
  const projectRead=reads.find(read=>read.table==='project_projects');
  if(!scenario.denied&&scenario.code!=='INVALID_MILESTONE_DATE')
   assert.deepEqual(milestoneRead?.where,{id:record,organization_id:tenant,project_id:project});
  else assert.equal(milestoneRead,undefined);
  if(scenario.patch.planned_date&&!scenario.denied&&!scenario.hidden&&scenario.code!=='INVALID_MILESTONE_DATE')
   assert.deepEqual(projectRead?.where,{id:project,organization_id:tenant});
  else assert.equal(projectRead,undefined);
  assert.equal(writes.length,scenario.status===200?1:0);
  if(writes.length){
   assert.deepEqual(writes[0].where,{id:record,organization_id:tenant,project_id:project});
   for(const [key,value] of Object.entries(scenario.patch))assert.equal(writes[0].patch[key],value);
  }
 }
});

test('Project 360 mounts the same governed date contract in the milestone edit form',()=>{
 const detail=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const form=readFileSync('src/components/projects/ProjectEntityForm.tsx','utf8');
 assert.match(detail,/projectWindow=\{entityEditing\.table==='project_milestones'\?\{start_date:project\.start_date,end_date:project\.end_date\}:undefined\}/);
 assert.match(form,/if\(table==='project_milestones'\)\{\s*const invalid=milestoneDateIssue\(patch\)/);
 assert.match(form,/planningDateOutsideProject\(patch\.planned_date,projectWindow\)/);
 assert.match(form,/required=\{table==='project_milestones'&&item\.key==='planned_date'&&Object\.hasOwn\(changes,item\.key\)\}/);
 assert.match(form,/The planned date must fall within the project dates/);
 assert.match(form,/Les dates prévisionnelle et réelle peuvent la dépasser/);
});
