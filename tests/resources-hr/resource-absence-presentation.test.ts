import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceAbsenceChartCounts,resourceEligibleAbsenceBalances,resourceAbsenceUnit,resourceAbsenceStatusTone,resourceAbsenceBalanceScope,resourceAbsenceBalanceAvailable,resourceAbsenceBalanceIndicators,resourceAbsenceRegisterError,resourceAbsenceProjectionMode} from '../../src/lib/hr/resourceAbsencePresentation.ts';
test('absence charts count literal labels and keep every request in the shared export cohort',()=>{
 const counts=resourceAbsenceChartCounts(['constructor','Non renseigné','__proto__','constructor']);
 assert.deepEqual(counts,[{label:'constructor',count:2},{label:'Non renseigné',count:1},{label:'__proto__',count:1}]);
 assert.deepEqual(resourceAbsenceChartCounts([]),[]);
});
test('absence unit preserves hours/half-days/days and never guesses a day for unknown data',()=>{
 assert.equal(resourceAbsenceUnit('half_day'),'Demi-journées');assert.equal(resourceAbsenceUnit('hour',true),'h');assert.equal(resourceAbsenceUnit('day',true),'j');
 for(const value of [null,undefined,'',0,'unknown'])assert.equal(resourceAbsenceUnit(value,true),'Unité non renseignée');
});


test('absence cards and tables share canonical decision tones, manager approval remains intermediate',()=>{
 assert.equal(resourceAbsenceStatusTone('submitted'),'info');
 assert.equal(resourceAbsenceStatusTone('manager_approved'),'warning');
 assert.equal(resourceAbsenceStatusTone('approved'),'success');
 assert.equal(resourceAbsenceStatusTone('rejected'),'danger');
 assert.equal(resourceAbsenceStatusTone('draft'),'neutral');
 assert.equal(resourceAbsenceStatusTone('cancelled'),'neutral');
 for(const value of [null,undefined,'',0,'__proto__','active','future_state'])assert.equal(resourceAbsenceStatusTone(value),'neutral');
});

test('un solde d’absence couvre toute la période et appartient au bon type et à la bonne ressource',()=>{
 const valid={id:'a',employee_id:'emp',absence_type_id:'leave',period_start:'2026-01-01',period_end:'2026-12-31'};
 const rows=[valid,{...valid,id:'foreign',employee_id:'other'},{...valid,id:'wrong',absence_type_id:'other'},{...valid,id:'invalid',period_start:null}];
 const scope={employee:'emp',kind:'leave',from:'2026-01-01',to:'2026-12-31'};
 assert.deepEqual(resourceEligibleAbsenceBalances(rows,scope).map(row=>row.id),['a']);
 assert.deepEqual(resourceEligibleAbsenceBalances(rows,{...scope,to:'2027-01-01'}),[]);
 assert.deepEqual(resourceEligibleAbsenceBalances(rows,{...scope,from:''}),[]);
 assert.deepEqual(resourceEligibleAbsenceBalances(rows,{...scope,from:'2027-01-01'}),[]);
});

test('available balance uses native dated quantities and preserves unknown, zero and negative values',()=>{
 const balance={opening_balance:10,carried_over_amount:2,accrued_amount:'1.30',
  adjustment_amount:-0.75,consumed_amount:5.25,pending_amount:1.04,annual_entitlement:28};
 assert.equal(resourceAbsenceBalanceAvailable(balance),6.26);
 assert.equal(resourceAbsenceBalanceAvailable({...balance,pending_amount:7.30}),0);
 assert.equal(resourceAbsenceBalanceAvailable({...balance,pending_amount:8}),-0.7);
 for(const value of [undefined,null,'',false,Infinity])assert.equal(resourceAbsenceBalanceAvailable({...balance,pending_amount:value}),null);
 assert.equal(resourceAbsenceBalanceAvailable({annual_entitlement:28}),null);
});

test('balance indicators count unique resources and types without combining native units',()=>{
 const rows=[
  {employee_id:'a',absence_type_id:'hour',pending_amount:0},
  {employee_id:'a',absence_type_id:'day',pending_amount:'1.5'},
  {employee_id:'b',absence_type_id:'day',pending_amount:3},
 ];
 assert.deepEqual(resourceAbsenceBalanceIndicators(rows),{records:3,employees:2,types:2,pending:2});
 assert.equal(resourceAbsenceBalanceIndicators([...rows,{employee_id:'b',pending_amount:null}]).pending,null);
 assert.equal(resourceAbsenceBalanceIndicators([]).pending,0);
});

test('balance scope matches names, employee numbers and types on inclusive periods without changing measured zero',()=>{
 const balance={id:'overlap',employee_id:'emp',period_start:'2026-01-01',period_end:'2026-03-31',name:'Élodie Martin',number:'M-007',type:'Congés payés',opening_balance:0};
 const rows=[
  balance,{...balance,id:'foreign',employee_id:'other'},
  {...balance,id:'unknown-period',period_end:null},{...balance,id:'invalid-period',period_end:'2026-02-30'},
  {...balance,id:'wrong-period',period_start:'2025-01-01',period_end:'2025-12-31'},
 ];
 const scope={resource:'emp',from:'2026-03-31',to:'2026-04-15',search:''};
 const fields=(row:typeof rows[number])=>[row.name,row.number,row.type];
 for(const search of ['','elodie','M-007','conges payes']){
  assert.deepEqual(resourceAbsenceBalanceScope(rows,{...scope,search},fields),{state:'ready',rows:[balance]});
 }
 assert.deepEqual(resourceAbsenceBalanceScope(rows,{...scope,search:'unknown'},fields),{state:'ready',rows:[]});
 assert.deepEqual(resourceAbsenceBalanceScope(rows,{resource:'all',from:'',to:'',search:''},fields),{state:'ready',rows});
 for(const from of ['2026-04-16','2026-02-30','31/03/2026']){
  assert.deepEqual(resourceAbsenceBalanceScope(rows,{...scope,from},fields),{state:'invalid-period',rows:[]});
 }
});


test('host-backed canonical absences always win over the permitted demo supplement',()=>{
 const state={eligible:true,pending:false,error:null,requestCount:1};
 assert.equal(resourceAbsenceProjectionMode(state),'hidden');
 assert.equal(resourceAbsenceProjectionMode({...state,requestCount:0}),'supplement');
 assert.equal(resourceAbsenceProjectionMode({...state,eligible:false,requestCount:0}),'hidden');
 assert.equal(resourceAbsenceProjectionMode({...state,pending:true,requestCount:0}),'hidden');
 assert.equal(resourceAbsenceProjectionMode({...state,requestCount:0,error:new Error('Refetch failed')}),'hidden');
});

test('the demo absence fallback requires explicit schema or permission failure and an eligible scope',()=>{
 const state={eligible:true,pending:false};
 const unavailable=resourceAbsenceRegisterError('Safe error',[{code:'42501'},{code:'PGRST205'}]);
 assert.equal(unavailable.message,'Safe error');
 assert.equal(resourceAbsenceProjectionMode({...state,error:unavailable}),'fallback');
 assert.equal(resourceAbsenceProjectionMode({...state,eligible:false,error:unavailable}),'hidden');
 assert.equal(resourceAbsenceProjectionMode({...state,pending:true,error:unavailable}),'hidden');
 for(const errors of [[],[{code:'PGRST301'}],[{code:'42501'},{code:'PGRST301'}],[new Error('Network failed')]]){
  assert.equal(resourceAbsenceProjectionMode({...state,error:resourceAbsenceRegisterError('Safe error',errors)}),'hidden');
 }
 const forged=new Error('RH_ABSENCE_REGISTER_SOURCE_UNAVAILABLE');
 assert.equal(resourceAbsenceProjectionMode({...state,error:forged}),'hidden');
});
