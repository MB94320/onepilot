import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {ProjectRequirementReadError,projectRequirementReadCopy,readProjectRequirementResponse} from '../../src/lib/projects/projectRequirementRead.ts';

const projection={canWrite:false,requirements:[],people:[],tasks:[],deliverables:[],gates:[]};
const response=(data:unknown,status=200)=>Response.json(data,{status});

test('only a complete protected read can mean a genuinely empty requirements register',async()=>{
 assert.deepEqual(await readProjectRequirementResponse(response(projection)),projection);
 assert.equal((await readProjectRequirementResponse(response({...projection,canWrite:true}))).canWrite,true);
 for(const data of [null,{}, {...projection,gates:undefined},{...projection,canWrite:null},{...projection,requirements:[null]},{...projection,deliverables:[{label:'No id'}]}]){
  await assert.rejects(readProjectRequirementResponse(response(data)),error=>error instanceof ProjectRequirementReadError&&error.state==='projection');
 }
 await assert.rejects(readProjectRequirementResponse(new Response('non-json',{status:200})),error=>error instanceof ProjectRequirementReadError&&error.state==='projection');
});

test('the unavailable, denied and authority states are bilingual and omit backend diagnostics',async()=>{
 for(const [status,error,state] of [[401,'AUTH_REQUIRED','denied'],[403,'ROLE_DENIED','denied'],[503,'AUTHORIZATION_BACKEND_ERROR','authority'],[503,'SOURCE_OF_TRUTH_UNAVAILABLE','authority'],[503,'BACKEND_UNAVAILABLE','projection'],[400,'detail','unknown']] as const){
  await assert.rejects(readProjectRequirementResponse(response({error,message:'internal 42703 schema detail'},status)),failure=>{
   assert.ok(failure instanceof ProjectRequirementReadError);
   assert.equal(failure.state,state);
   const fr=projectRequirementReadCopy(failure,false),en=projectRequirementReadCopy(failure,true);
   assert.notEqual(fr.title,en.title);
   assert.notEqual(fr.description,en.description);
   assert.equal(fr.retry,'Relancer la lecture protégée');
   assert.equal(en.retry,'Retry protected read');
   assert.doesNotMatch(JSON.stringify({fr,en}),/42703|schema detail/);
   return true;
  });
 }
});

test('an unavailable register retries the same protected read or clears only its selection',()=>{
 const panel=readFileSync('src/components/projects/ProjectRequirementsPanel.tsx','utf8');
 assert.match(panel,/readProjectRequirementResponse\(await fetch\(url,\{signal,cache:'no-store'\}\)\)/);
 assert.match(panel,/query\.error\?<P6EmptyState title=\{readCopy\.title\} description=\{readCopy\.description\}/);
 assert.match(panel,/onClick=\{\(\)=>void query\.refetch\(\)\}>\{readCopy\.retry\}/);
 assert.match(panel,/selection\.requested&&<P6Button onClick=\{\(\)=>setSelectedId\(''\)\}>\{readCopy\.back\}/);
 assert.match(panel,/updateSelection\(\{projectRequirement:id,projectRequirementProject:id\?projectId:''\}\)/);
 assert.doesNotMatch(panel,/description=\{query\.error\.message\}/);
});

test('an open draft only resumes with confirmed WRITE on the same project',()=>{
 const panel=readFileSync('src/components/projects/ProjectRequirementsPanel.tsx','utf8');
 assert.match(panel,/canWrite=Boolean\(inProjectScope&&query\.isSuccess&&query\.isFetchedAfterMount&&!query\.isFetching&&data\?\.canWrite\)/);
 assert.match(panel,/editor=canWrite&&draft\?\.scope===scope\?draft\.record:null/);
 assert.match(panel,/if\(!editor\|\|!canWrite\)throw Error/);
 assert.match(panel,/toolbarActions=\{canWrite\?/);
 assert.match(panel,/canWrite&&selected\?<P6Button onClick=\{\(\)=>start\(selected\)\}/);
});
