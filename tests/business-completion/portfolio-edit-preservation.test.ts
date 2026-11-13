import {test} from 'node:test';
import assert from 'node:assert/strict';
import {managementAmountDefault,portfolioEditPatch,convertedProjectLockedFields} from '../../src/lib/projects/portfolioEditPatch.ts';

test('form amounts never borrow another business dimension or replace zero with progress',()=>{
 const row={ordered_budget:0,budget_amount:100,planned_hours:64,progress_percent:28.4};
 assert.equal(managementAmountDefault('portfolio',row),'0');
 assert.equal(managementAmountDefault('gantt',row),'64');
 assert.equal(managementAmountDefault('actions',row),'28.4');
 assert.equal(managementAmountDefault('performance',row),'28.4');
 assert.equal(managementAmountDefault('portfolio',{planned_hours:64,progress_percent:28.4}),'');
 assert.equal(managementAmountDefault('gantt',{planned_hours:0,progress_percent:28.4}),'0');
 assert.equal(managementAmountDefault('actions',{ordered_budget:120000,planned_hours:64}),'');
 assert.equal(managementAmountDefault('portfolio',{ordered_budget:null,budget_amount:120000}),'120000');
 assert.equal(managementAmountDefault('timeline',row),'');
});
test('editing a project date does not overwrite source links, status defaults or reviewed cost',()=>{
 const initial={start_date:'',end_date:'',source_id:'opp-a',origin_reference:'OPP-2026-000002',amount:'120000',status:'draft'};
 const payload={start_date:'2027-01-04',end_date:null,source_id:'opp-a',opportunity_id:'opp-a',source_type:'opportunity',opportunity_number:'OPP-2026-000002',ordered_budget:120000,budget_amount:120000,status:'draft'};
 assert.deepEqual(portfolioEditPatch(payload,initial,{...initial,start_date:'2027-01-04'}),{start_date:'2027-01-04'});
});
test('only changed editable fields are sent',()=>{
 assert.deepEqual(portfolioEditPatch({name:'Updated',description:'Detail',project_manager_employee_id:'employee-a'}, {name:'Original',description:'Detail',manager_id:''},{name:'Updated',description:'Detail',manager_id:'employee-a'}),{name:'Updated',project_manager_employee_id:'employee-a'});
});
test('approved handover identity and economics are not generic editable fields',()=>{
 for(const field of ['code','source_id','opportunity_id','source_type','source_reference','budget_amount','ordered_budget'])assert.ok((convertedProjectLockedFields as readonly string[]).includes(field));
});
