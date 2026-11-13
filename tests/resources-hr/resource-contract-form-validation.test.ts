import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceContractInputError} from '../../src/lib/hr/resourceContracts.ts';
test('required contract dates are validated even while the identity section is displayed',()=>{
 assert.match(resourceContractInputError('','','100')??'',/date de début/);assert.match(resourceContractInputError('2026-02-29','','100')??'',/date de début/);assert.equal(resourceContractInputError('2028-02-29','','100'),null);assert.match(resourceContractInputError('2026-10-01','2026-09-30','100')??'',/fin/);
});
test('blank activity is not silently changed to 100%, while explicit zero and decimals remain values',()=>{
 assert.match(resourceContractInputError('2026-10-01','','')??'',/explicitement/);assert.equal(resourceContractInputError('2026-10-01','','0'),null);assert.equal(resourceContractInputError('2026-10-01','','37,5'),null);assert.match(resourceContractInputError('2026-10-01','','101')??'',/0 et 100/);
});
test('an identity-only resource without a contract is not forced to invent a contractual period',()=>{
 assert.equal(resourceContractInputError('','','',false),null);assert.match(resourceContractInputError('invalid','','',false)??'',/date/);
});
