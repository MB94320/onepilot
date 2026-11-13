import {test} from 'node:test';import assert from 'node:assert/strict';import {resourceCommandError as feedback} from '../../src/lib/hr/resourceContracts.ts';
test('unknown SQL/provider failures never expose the original diagnostic or imply success',()=>{
 const result=feedback(new Error('Provider diagnostic SENSITIVE_SENTINEL'));assert.ok(!result.includes('SENSITIVE_SENTINEL'));assert.match(result,/pas confirmée/);assert.match(result,/Actualisez/);
});
test('stale and uncertain create responses give a safe recovery action without homonym lookup',()=>{
 assert.match(feedback(new Error('RH_STALE_CONTRACT')),/Rechargez/);assert.match(feedback(new Error('RH_IDEMPOTENCY_CONFLICT')),/avant toute nouvelle création/);assert.match(feedback(new Error('duplicate key detail SENSITIVE_SENTINEL')),/aucune fiche homonyme/);assert.ok(!feedback(new Error('duplicate key detail SENSITIVE_SENTINEL')).includes('SENSITIVE_SENTINEL'));
});
test('a confirmed commit with refresh failure remains a confirmed commit',()=>{
 assert.match(feedback(new Error('RH_CREATE_CONFIRMED_REFRESH_REQUIRED')),/^Création confirmée/);assert.ok(!feedback(new Error('RH_CREATE_CONFIRMED_REFRESH_REQUIRED')).includes('pas confirmée'));
});
