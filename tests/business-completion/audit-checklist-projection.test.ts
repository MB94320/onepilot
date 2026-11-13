import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditChecklistProjection} from '../../src/lib/projects/auditChecklistProjection.ts';
const questions=[{id:'q1',weight:60},{id:'q2',weight:40}];
test('empty or partial audit does not display conformity',()=>{
  assert.equal(auditChecklistProjection([],{}).score,null);
  assert.equal(auditChecklistProjection(questions,{q1:{answer:'yes'}}).score,null);
});
test('all nonapplicable is neither zero nonconformity nor perfect compliance',()=>{
  const result=auditChecklistProjection(questions,{q1:{answer:'na'},q2:{answer:'na'}});
  assert.equal(result.score,null);assert.equal(result.nonApplicable,true);
});
test('only complete explicit valid weighted answers yield a measured score',()=>{
  assert.equal(auditChecklistProjection(questions,{q1:{answer:'yes'},q2:{answer:'no'}}).score,60);
  assert.equal(auditChecklistProjection([{id:'q1'}],{q1:{answer:'yes'}}).score,null);
  assert.equal(auditChecklistProjection([{id:'q1',weight:0}],{q1:{answer:'yes'}}).invalidWeights,true);
});
