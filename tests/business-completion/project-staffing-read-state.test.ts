import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import * as projectScope from '../../src/lib/projects/projectResourceScope.ts';
import {resourcePagedCollection} from '../../src/lib/hr/resourcePagedCollection.ts';
import {ProjectStaffingReadError,projectStaffingReadCopy,readProjectStaffingResponse} from '../../src/lib/projects/projectStaffingRead.ts';

const projectId='c2900000-0000-4000-8000-000000000001';
const projection={project:{id:projectId,code:'ATLAS'},canWrite:false,tasks:[],people:[],assignments:[],needs:[],workload:null,workloadWarning:null};

test('Staffing differentiates unavailable Project references, needs, assignments, permission and not found',async()=>{
 for(const [error,status,state] of [
  ['GRANT_DENIED',403,'denied'],['AUTHORIZATION_BACKEND_ERROR',503,'authorization'],
  ['STAFFING_PROJECT_SOURCE_UNAVAILABLE',503,'project'],['STAFFING_ASSIGNMENTS_SOURCE_UNAVAILABLE',503,'assignments'],
  ['STAFFING_NEEDS_SOURCE_UNAVAILABLE',503,'needs'],['RESOURCE_NOT_FOUND',404,'missing'],
 ] as const){
  await assert.rejects(readProjectStaffingResponse(Response.json({error,message:'details 42703'}, {status}),projectId),failure=>{
   assert.ok(failure instanceof ProjectStaffingReadError);
   assert.equal(failure.state,state);
   const fr=projectStaffingReadCopy(failure,false),en=projectStaffingReadCopy(failure,true);
   assert.notEqual(fr.title,en.title);
   assert.notEqual(fr.description,en.description);
   assert.equal(fr.retry,'Relancer la lecture protégée');
   assert.equal(en.retry,'Retry protected read');
   assert.doesNotMatch(JSON.stringify({en,fr}),/42703|details/);
   return true;
  });
 }
});

test('a protected empty Staffing register is distinct from incomplete data or a different project',async()=>{
 assert.deepEqual(await readProjectStaffingResponse(Response.json(projection),projectId),projection);
 for(const [data,state] of [
  [{...projection,tasks:[null]},'project'],
  [{...projection,project:{id:'unrelated',code:'ATLAS'}},'project'],
  [{...projection,canWrite:null},'project'],
  [{...projection,assignments:undefined},'assignments'],
  [{...projection,assignments:[{id:'row'}]},'assignments'],
  [{...projection,needs:null},'needs'],
 ] as const){
  await assert.rejects(readProjectStaffingResponse(Response.json(data),projectId),error=>error instanceof ProjectStaffingReadError&&error.state===state);
 }
});


test('Staffing GET recalculates comparison only from a complete project and tenant register',async()=>{
 const source=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/staffing/route.ts','utf8');
 const compilerOptions={module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022};
 const {outputText}=ts.transpileModule(source,{compilerOptions});
 const tenant='tenant-a',orgId='asteria';
 const otherProject='c2900000-0000-4000-8000-000000000009';
 const needs=Array.from({length:501},(_,i)=>({id:'need-'+i,project_id:projectId,code:'NEED-'+i,title:'Open staffing need',staffing_status:'open'}));
 const reads:{table:string;from:number;to:number}[]=[];
 let scenario:'full'|'empty'|'partial'|'duplicate'|'foreign'|'scope-other'|'denied'|'skills-limit'='full';
 let compared=0;
 class AuthorizationError extends Error{
  readonly code:string;
  readonly status:number;
  constructor(code:string,status:number){super(code);this.code=code;this.status=status;}
 }
 const deps:Record<string,unknown>={
  'next/server':{NextResponse:Response},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>({tenants:[{id:tenant,slug:orgId}],allowedModules:['projects']})},
  '@/lib/server/authorization/projectEditAccess':{requireProjectEditAccess:async()=>{throw new AuthorizationError('GRANT_DENIED',403);}},
  '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:AuthorizationError},
  '@/lib/projects/projectResourceScope':projectScope,
  '@/lib/projects/staffingContract':{staffingSafeColumns:'id'},
  '@/lib/hr/resourcePagedCollection':{resourcePagedCollection},
  '@/lib/server/projects/resourceProjection':{readProjectResourceProjection:async()=>null},
  '@/lib/server/projects/resourceSkillsProjection':{readProjectResourceSkills:async(_db:unknown,scope:string,project:string,staff:unknown[],people:unknown[],rows:unknown[])=>{
   compared++;
   assert.equal(scope,tenant);
   assert.equal(project,projectId);
   assert.deepEqual(staff,[]);
   assert.deepEqual(people,[]);
   assert.deepEqual(rows,scenario==='full'||scenario==='skills-limit'?needs:[]);
   if(scenario==='skills-limit')throw Error('RESOURCE_SKILLS_COVERAGE_UNAVAILABLE');
   return {needs:rows};
  }},
  '@/lib/supabase/server':{createClient:async()=>({
   async rpc(name:string,args:Record<string,unknown>){
    assert.equal(name,'p6_project_resource_scope');
    assert.deepEqual(args,{p_tenant:tenant,p_project:projectId});
    const id=scenario==='scope-other'?otherProject:projectId;
    return scenario==='denied'?{data:null,error:{code:'42501',message:'permission denied'}}:{data:{currentSnapshot:{project:{id,code:'ATLAS'},tasks:[]},people:[]},error:null};
   },
   from(table:string){
    const filter:Record<string,string>={};
    const order:string[]=[];
    const query={
     select(_columns:string,options:{count:string}){assert.equal(options.count,'exact');return query;},
     eq(field:string,value:string){filter[field]=value;return query;},
     order(field:string){order.push(field);return query;},
     async range(from:number,to:number){
      reads.push({table,from,to});
      assert.deepEqual(filter,{organization_id:tenant,project_id:projectId});
      if(table==='project_staffing_assignments'){
       assert.deepEqual(order,['start_date','id']);
       return {data:[],count:0,error:null};
      }
      assert.equal(table,'project_staffing_needs');
      assert.deepEqual(order,['id']);
      if(scenario==='empty')return {data:[],count:0,error:null};
      if(from===0||scenario==='full'||scenario==='skills-limit')return {data:needs.slice(from,to+1),count:needs.length,error:null};
      return {data:scenario==='partial'?[]:[{...needs[500],...(scenario==='duplicate'?{id:needs[0].id}:{project_id:otherProject})}],count:needs.length,error:null};
     },
    };
    return query;
   },
  })},
 };
 const output:Record<string,unknown>={};
 new Function('require','exports',outputText)((id:string)=>deps[id]??{},output);
 const GET=output.GET as (request:Request,context:{params:Promise<{orgId:string;id:string}>})=>Promise<Response>;
 const request=(organization=orgId)=>GET(new Request('http://local.test/api/organizations/'+organization+'/projects/'+projectId+'/staffing'),{params:Promise.resolve({orgId:organization,id:projectId})});
 const success=await request();
 assert.equal(success.status,200);
 const body=await success.json();
 assert.equal(body.canWrite,false);
 assert.equal(body.skills.needs.length,501);
 assert.deepEqual(reads.filter(read=>read.table==='project_staffing_needs').map(({from,to})=>[from,to]),[[0,499],[500,500]]);
 scenario='skills-limit';
 const limited=await request();
 assert.equal(limited.status,200);
 const limitedBody=await limited.json();
 assert.equal(limitedBody.skills,null);
 assert.equal(limitedBody.skillsWarning,'RESOURCE_SKILLS_COVERAGE_UNAVAILABLE');
 assert.equal(limitedBody.needs.length,501);
 assert.deepEqual(limitedBody.assignments,[]);
 scenario='empty';
 const empty=await request();
 assert.equal(empty.status,200);
 assert.deepEqual((await empty.json()).skills.needs,[]);
 for(const failure of ['partial','duplicate','foreign'] as const){
  scenario=failure;
  const unavailable=await request();
  assert.equal(unavailable.status,503);
  const result=await unavailable.json();
  assert.equal(result.error,'STAFFING_NEEDS_SOURCE_UNAVAILABLE');
  assert.equal(result.skills,undefined);
  assert.equal(result.needs,undefined);
 }
 const earlier=reads.length;
 scenario='scope-other';
 assert.equal((await request()).status,404);
 scenario='denied';
 assert.equal((await request()).status,403);
 assert.equal((await request('nexa')).status,403);
 assert.equal(reads.length,earlier);
 assert.equal(compared,3);
});


test('the skills projection bounds every IN filter and keeps the active canonical scope',async()=>{
 const path='src/lib/server/projects/resourceSkillsProjection.ts';
 const outputText=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const output={} as typeof import('../../src/lib/server/projects/resourceSkillsProjection');
 new Function('require','exports',outputText)((key:string)=>key==='@/lib/hr/resourcePagedCollection'?{resourcePagedCollection}:{},output);
 const scopes:{table:string;filters:Record<string,string[]>}[]=[];
 const tenant='tenant-a',foreign='c2900000-0000-4000-8000-000000000009';
 let canRead=false;
 const db={
  rpc(name:string,args:Record<string,unknown>){
   assert.equal(name,'p6one_authorize');
   assert.deepEqual(args,{p_organization_id:tenant,p_module_key:'resources',p_permission_key:'READ'});
   return {data:canRead,error:null};
  },
  from(table:string){
   const scopesByKey:Record<string,string[]>={},values:Record<string,unknown>={};
   const query={
    select(_columns:string,{count}:{count:string}){assert.equal(count,'exact');return query;},
    eq(field:string,value:unknown){values[field]=value;return query;},
    is(field:string,value:unknown){values[field]=value;return query;},
    in(field:string,ids:string[]){assert.ok(ids.length<=80);scopesByKey[field]=ids;return query;},
    order(field:string){assert.equal(field,'id');return query;},
    async range(from:number,to:number){
     assert.equal(values.organization_id,tenant);
     scopes.push({table,filters:scopesByKey});
     let rows:{id:string}[]=[];
     if(table==='project_staffing_need_skills')rows=scopesByKey.staffing_need_id.map(id=>({id:'link-'+id,staffing_need_id:id,canonical_skill_id:id==='need-100'?'retired-skill':'skill-'+id,required_level:2}));
     if(table==='hr_skill_catalog'){
      assert.equal(values.is_active,true);
      assert.equal(values.archived_at,null);
      rows=scopesByKey.id.filter(id=>id!=='retired-skill').map(id=>({id,name:id}));
     }
     if(table==='hr_employees')rows=scopesByKey.id.map(id=>({id,employee_number:null,job_id:null,job:null}));
     if(table==='hr_employee_skills'){
      assert.ok(!scopesByKey.canonical_skill_id.includes('retired-skill'));
      assert.equal(values.archived_at,null);
     }
     return {data:rows.slice(from,to+1),count:rows.length,error:null};
    },
   };
   return query;
  },
 } as unknown as Parameters<typeof output.readProjectResourceSkills>[0];
 function fixture(size:number){
  const needs=Array.from({length:size},(_,i)=>({id:'need-'+i,project_id:projectId,title:'Need '+i,staffing_status:'open'}));
  const employees=Array.from({length:size},(_,i)=>({id:'person-'+i,name:'Person '+i}));
  const assignments=employees.map(person=>({employee_id:person.id,assignment_status:'active'}));
  return {needs:[...needs,{id:'foreign-need',project_id:foreign,title:'Foreign',staffing_status:'open'},{id:'archived-need',project_id:projectId,title:'Archived',staffing_status:'archived'}],employees,assignments};
 }
 const atScope=fixture(101);
 const read=(data:ReturnType<typeof fixture>)=>output.readProjectResourceSkills(db,tenant,projectId,data.assignments,data.employees,data.needs);
 await assert.rejects(read(atScope),/RESOURCE_READ_DENIED/);
 assert.equal(scopes.length,0);
 canRead=true;
 const result=await read(atScope);
 assert.equal(result.needs.length,101);
 assert.equal(result.catalog.length,100);
 assert.equal(result.people.length,101);
 const needPages=scopes.filter(scope=>scope.table==='project_staffing_need_skills').flatMap(scope=>[scope.filters.staffing_need_id]);
 assert.deepEqual(needPages.map(page=>page.length),[80,21]);
 assert.ok(needPages.flat().every(id=>id.startsWith('need-')));
 const readsBefore=scopes.length;
 await assert.rejects(read(fixture(1100)),/RESOURCE_SKILLS_COVERAGE_UNAVAILABLE/);
 assert.ok(!scopes.slice(readsBefore).some(scope=>scope.table==='hr_employee_skills'));
});

test('the mounted panel retries the same protected read without exposing stale records or writes',()=>{
 const panel=readFileSync('src/components/projects/ProjectStaffingPanel.tsx','utf8');
 assert.match(panel,/readProjectStaffingResponse\(await fetch\(url,\{signal,cache:'no-store'\}\),projectId\)/);
 assert.match(panel,/query\.error\?<P6EmptyState title=\{readCopy\.title\} description=\{readCopy\.description\}/);
 assert.match(panel,/onClick=\{\(\)=>void query\.refetch\(\)\}>\{readCopy\.retry\}/);
 assert.match(panel,/requestedAssignment&&<P6Button onClick=\{\(\)=>selectAssignment\(''\)\}>\{readCopy\.close\}/);
 assert.match(panel,/if\(!assignmentsReady\|\|!data\?\.canWrite\)throw Error/);
 assert.match(panel,/editor&&data\.canWrite&&assignmentsReady&&<P6Drawer/);
 assert.doesNotMatch(panel,/description=\{query\.error\.message\}/);
});
