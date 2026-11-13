import test from 'node:test';
import assert from 'node:assert/strict';
import {commercialOutcome,commerceMetrics} from '../../src/lib/business/commerceMetrics.ts';
import {opportunityStageOptions} from '../../src/lib/business/opportunityEdit.ts';
test('explicit outcome is distinct from workflow stage and wins over legacy terminal compatibility',()=>{
 assert.equal(commercialOutcome({stage:'qualification',commercial_outcome:'won'}),'won');
 assert.equal(commercialOutcome({stage:'Gagnée'}),'won');
 assert.equal(commercialOutcome({stage:'qualification'}),null);
 assert.equal(opportunityStageOptions.some(s=>['won','lost','abandoned'].includes(s.value)),false);
});
test('won or abandoned outcomes do not remain in forecasts, without altering stage or probability',()=>{
 const base={id:'NOVA',title:'QA',stage:'qualification',status:'PENDING',third_party_id:null,estimated_revenue:120000,estimated_cost:84000,currency:'EUR',probability_percent:65,target_date:'2026-12-18',created_at:'2026-10-12'};
 const result=commerceMetrics([{...base,commercial_outcome:'won'},{...base,id:'abandon',commercial_outcome:'abandoned'}],[]);
 assert.equal(result.openCount,0);assert.equal(result.won,1);assert.equal(result.pipeline,0);assert.equal(result.forecast.length,0);
 assert.equal(base.stage,'qualification');assert.equal(base.probability_percent,65);
});
