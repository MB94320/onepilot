import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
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
