import test from 'node:test';
import assert from 'node:assert/strict';
import {resourceDirectoryCurrencies,resourceDirectoryCostAverages} from '../../src/lib/hr/resourceDirectoryCurrency.ts';

test('directory currency follows the exact canonical contract, not another primary candidate',()=>{
 const row={id:'person',organization_id:'tenant',primary_contract_id:'selected'};
 assert.equal(resourceDirectoryCurrencies([row],[{id:'other',organization_id:'tenant',employee_id:'person',cost_currency:'EUR'},{id:'selected',organization_id:'tenant',employee_id:'person',cost_currency:'CAD'}])[0].cost_currency,'CAD');
});
test('source averages never mix currencies, round away decimals or discard explicit zero',()=>{
 const rows=[{name:'Delivery',amount:25.5,currency:'CAD'},{name:'Delivery',amount:0,currency:'CAD'},{name:'Delivery',amount:100,currency:'EUR'},{name:'Delivery',amount:5,currency:null}];
 assert.deepEqual(resourceDirectoryCostAverages(rows,'CAD'),[{name:'Delivery',value:12.75,count:2}]);
 assert.deepEqual(resourceDirectoryCostAverages(rows,'EUR'),[{name:'Delivery',value:100,count:1}]);
 assert.deepEqual(resourceDirectoryCostAverages(rows,''),[]);
 assert.deepEqual(resourceDirectoryCostAverages([{name:'Delivery',amount:null,currency:'CAD'}],'CAD'),[]);
});
test('directory currency rejects tenant and person mismatches and never defaults missing data',()=>{
 const row={id:'person',organization_id:'tenant',primary_contract_id:'selected'};
 for(const source of [{id:'selected',organization_id:'other',employee_id:'person',cost_currency:'EUR'},{id:'selected',organization_id:'tenant',employee_id:'other',cost_currency:'EUR'},{id:'selected',organization_id:'tenant',employee_id:'person',cost_currency:null}])assert.equal(resourceDirectoryCurrencies([row],[source])[0].cost_currency,null);
 assert.equal(resourceDirectoryCurrencies([row],[])[0].cost_currency,null);
 assert.equal(resourceDirectoryCurrencies([{...row,primary_contract_id:null}],[{id:'selected',organization_id:'tenant',employee_id:'person',cost_currency:'EUR'}])[0].cost_currency,null);
});
