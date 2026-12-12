import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {delegatedTimeCommand,delegatedTimePreflight,saveDelegatedTimeCommand} from '../../src/lib/hr/delegatedTimeDraft.ts';

const scope={organizationId:'org',employeeId:'other',projectId:'project',day:'2026-11-25'};
const fields={avv:'0.25',management:'0',production:'2',rework:'0',training:'0',intercontract:'0',comments:' Documented reason '};
const success={data:true,error:null,status:200};

test('preflight accepts only exact server true and denies mismatched scopes and failures',async()=>{
  const calls:unknown[]=[];
  assert.equal(await delegatedTimePreflight((...args)=>{calls.push(args);return Promise.resolve(success);},'org',scope),true);
  assert.deepEqual(calls,[['p6one_hr_delegated_time_preflight',{p_org:'org',p_employee:'other',p_project:'project',p_day:'2026-11-25'}]]);
  assert.equal(await delegatedTimePreflight(()=>{throw Error('must not call');},'other-org',scope),false);
  assert.equal(await delegatedTimePreflight(async()=>({...success,data:'true'}),'org'),false);
  assert.equal(await delegatedTimePreflight(async()=>({...success,error:{code:'PGRST202'}}),'org'),false);
});

test('one target day goes to the canonical draft RPC with hours and reason only',()=>{
  const result=delegatedTimeCommand(scope,{...fields,status:'approved',rate:999,purchase:'40'} as typeof fields,'cmd');
  assert.deepEqual(result,{
    p_org:'org',p_employee:'other',p_project:'project',p_day:'2026-11-25',p_command:'cmd',
    p_hours:{avv_hours:0.25,management_hours:0,production_hours:2,rework_hours:0,training_hours:0,intercontract_hours:0},
    p_reason:'Documented reason',
  });
  for(const values of [{comments:''},{comments:'x'.repeat(2001)},{production:'25'},{production:'-1'},{production:'NaN'},{production:'0',avv:'0'}]){
    assert.equal(delegatedTimeCommand(scope,{...fields,...values},'cmd'),null);
  }
});

test('lost response can replay only the same frozen command and an exact UUID confirms save',async()=>{
  const command=delegatedTimeCommand(scope,fields,'cmd')!;
  const calls:unknown[]=[];
  assert.equal(await saveDelegatedTimeCommand((...args)=>{calls.push(args);return Promise.resolve({status:503,error:{},data:null});},command),'unconfirmed');
  assert.equal(await saveDelegatedTimeCommand((...args)=>{calls.push(args);return Promise.resolve({status:200,error:null,data:'cmd'});},command),'saved');
  assert.deepEqual(calls,[['p6one_hr_create_delegated_time_draft',command],['p6one_hr_create_delegated_time_draft',command]]);
  assert.equal(await saveDelegatedTimeCommand(async()=>({status:200,error:null,data:['cmd']}),command),'unconfirmed');
  assert.equal(await saveDelegatedTimeCommand(async()=>({status:409,error:{},data:null}),command),'rejected');
});

test('the existing editor gates the delegated mode on server checks and leaves personal submit behind its own branch',()=>{
  const source=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
  assert.match(source,/if\(!eligible\|\|authority\.data!==true\|\|authority\.isError\)return null/);
  assert.match(source,/await delegatedTimePreflight\(delegatedTimeRpc,organizationId,next\)[\s\S]*?setReview/);
  assert.match(source,/lines\.length!==1\|\|line\.date!==delegated\.day/);
  assert.match(source,/delegated\.employeeId===data\.selfEmployeeId/);
  assert.match(source,/if\(!await delegatedTimePreflight\(delegatedTimeRpc,data\.organization\.id,delegated\)\)/);
  assert.match(source,/event\.preventDefault\(\);if\(delegated\)\{void saveDelegated\(\);return;\}const submitter=/);
  assert.match(source,/if\(delegated\|\|pending\.current\|\|committed\)return/);
  assert.match(source,/secondaryActions=\{!delegated&&<>/);
  assert.match(source,/!delegated&&!isIc&&project&&<P6Accordion/);
  assert.match(source,/const canOpenWeek=canWriteWeek&&!!selfEmployee/);
});
