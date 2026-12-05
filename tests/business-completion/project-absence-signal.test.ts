import assert from 'node:assert/strict';
import test from 'node:test';
import {projectAbsenceMonth,projectAbsenceMonths,readProjectAbsenceSignal} from '../../src/lib/projects/projectAbsenceSignal.ts';

const tenant = 'd3600000-0000-4000-8002-000000000000';
const project = '0678dde3-ffd2-4134-b06c-e4d64391151d';
const month = '2026-02';
const payload = {projectId:project,periodMonth:month+'-01',status:'observed'};

test('month selection is exactly the last twelve closed UTC months',()=>{
 const months=projectAbsenceMonths(new Date('2026-03-01T00:15:00Z'));
 assert.equal(months.length,12);
 assert.equal(months[0],'2026-02');
 assert.equal(months.at(-1),'2025-03');
 assert.equal(projectAbsenceMonth(undefined,months),'2026-02');
 assert.equal(projectAbsenceMonth('2025-03',months),'2025-03');
 for(const invalid of ['2026-03','2025-02','2026-2','2026-02-01',['2026-02'],['2026-02','2026-01']]){
  assert.equal(projectAbsenceMonth(invalid,months),null);
 }
 assert.equal(projectAbsenceMonths(new Date('2026-03-01T00:05:00+01:00'))[0],'2026-01');
});

test('the consumer sends the exact project, tenant and closed month to its single RPC',async()=>{
 const result=await readProjectAbsenceSignal(async args=>{
  assert.deepEqual(args,{p_tenant:tenant,p_project:project,p_month:'2026-02-01'});
  return {data:payload,error:null};
 },tenant,project.toUpperCase(),month);
 assert.deepEqual(result,{kind:'available',status:'observed'});
});

test('denial, collective suppression and missing provider have distinct states',async()=>{
 for(const [code,kind] of [['42501','denied'],['PGRST202','source-unavailable'],['22023','invalid-period']]){
  assert.deepEqual(await readProjectAbsenceSignal(async()=>({data:null,error:{code}}),tenant,project,month),{kind});
 }
 assert.deepEqual(await readProjectAbsenceSignal(async()=>({data:{...payload,status:'unavailable'},error:null}),tenant,project,month),
  {kind:'available',status:'unavailable'});
 const invalid=await readProjectAbsenceSignal(()=>{throw Error('must not call provider');},tenant,'invalid',month);
 assert.deepEqual(invalid,{kind:'denied'});
});

test('unexpected detail and cross-project or cross-period responses fail closed',async()=>{
 for(const bad of [{...payload,absenceHours:8},{...payload,employeeIds:[]},{...payload,projectId:tenant},
   {...payload,periodMonth:'2026-01-01'},{...payload,status:'clear'},null,[]]){
  assert.deepEqual(await readProjectAbsenceSignal(async()=>({data:bad,error:null}),tenant,project,month),
  {kind:'source-unavailable'});
 }
});
