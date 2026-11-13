import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceTimeSaveError} from '../../src/lib/hr/resourceTime.ts';
test('an uncertain Time acknowledgement requires server reread and never claims rollback or leaks diagnostics',()=>{
 const message=resourceTimeSaveError('NETWORK','SENSITIVE_SENTINEL');assert.match(message,/non confirmée/);assert.match(message,/relecture serveur/);assert.ok(!message.includes('SENSITIVE_SENTINEL'));assert.ok(!message.includes('Aucune ligne'));
});
test('Time concurrency, approved immutability and validation failures keep actionable business feedback',()=>{
 assert.match(resourceTimeSaveError('P0001','RH_TIME_CONCURRENT_UPDATE'),/changé/);assert.match(resourceTimeSaveError('P0001','RH_APPROVED_TIME_IMMUTABLE'),/approuvée/);assert.match(resourceTimeSaveError('P0001','RH_TIME_DAILY_TOTAL_EXCEEDED'),/24 heures/);assert.match(resourceTimeSaveError('42501','SENSITIVE_SENTINEL'),/autorisation/);assert.ok(!resourceTimeSaveError('42501','SENSITIVE_SENTINEL').includes('SENSITIVE_SENTINEL'));
});
