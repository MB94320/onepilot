import test from 'node:test';import assert from 'node:assert/strict';
import {resourceContractFormChanged,resourceContractEditPayload,resourceContractTypeChanged} from '../../src/lib/hr/resourceEditPatch.ts';
test('identity-only edits omit both contract paths and preserve employee fields sharing names',()=>{
 const form={contractComments:'historical',compensation:{costCurrency:'',weeklyHours:''},weeklyPattern:{days:{}}};assert.equal(resourceContractFormChanged(form,{...form}),false);
 const changes={site_free_text:'updated',employment_status:'notice_period',comments:'employee note',weekly_hours:null,external_hourly_rate:0,contract_end_date:null};
 const result=resourceContractEditPayload(changes,{comments:'unexpected generated summary',cost_currency:null},false);
 assert.deepEqual(result,{changes:{site_free_text:'updated',employment_status:'notice_period',comments:'employee note'},contractPatch:{}});assert.equal(changes.weekly_hours,null);
});
test('explicit contract edits retain the existing command including explicit null and zero',()=>{
 const original={compensation:{costCurrency:'EUR'},weeklyPattern:{days:{monday:6}},contractComments:'before'};
 for(const change of [{...original,contractComments:'after'},{...original,compensation:{costCurrency:'USD'}},{...original,weeklyPattern:{days:{monday:0}}}])assert.equal(resourceContractFormChanged(change,original),true);
 const changes={external_hourly_rate:0,contract_end_date:null},patch={cost_currency:null};assert.deepEqual(resourceContractEditPayload(changes,patch,true),{changes,contractPatch:patch});
});
test('opening a stored contract never reapplies type defaults while an explicit new type remains supported',()=>{
 assert.equal(resourceContractTypeChanged('same','same'),false);assert.equal(resourceContractTypeChanged('',null),false);assert.equal(resourceContractTypeChanged('new','same'),true);assert.equal(resourceContractTypeChanged('new',null),true);
});
