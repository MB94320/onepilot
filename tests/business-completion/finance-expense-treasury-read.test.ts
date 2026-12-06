import assert from 'node:assert/strict';
import test from 'node:test';
import {readTreasuryReimbursements,treasuryReimbursementPeriod} from '../../src/lib/finance/treasuryReimbursements.ts';

const tenant='d3600000-0000-4000-8002-000000000000';
const period={from:'2026-12-01',until:'2027-01-01'};
const source={id:'449bbee4-63fb-433c-b72b-ebe94e657c10',reference:'NDF-2026-001',paidOn:'2026-12-05',
 amountCents:'1200',currency:'EUR',auditId:'1402',evidenceAuditId:'1401'};

test('uses the selected calendar filters and the value date without midnight conversion',()=>{
 assert.deepEqual(treasuryReimbursementPeriod('2026-12-06','','2026-12'),period);
 assert.deepEqual(treasuryReimbursementPeriod('2026-12-06','2024','2024-02'),{from:'2024-02-01',until:'2024-03-01'});
 assert.deepEqual(treasuryReimbursementPeriod('2026-12-06','',''),{from:'2026-01-01',until:'2027-01-01'});
 assert.equal(treasuryReimbursementPeriod('2026-12-06','2025','2026-12'),null);
});

test('exposes an exact dated payment with both audits and no employee or bank reference',()=>{
 const response={organizationId:tenant,...period,rows:[{...source,bankReference:'private',employeeId:'private'}]};
 assert.deepEqual(readTreasuryReimbursements(response,tenant,period),[source]);
});

test('fails closed on duplicated proofs, mixed currencies, scope drift or invalid value dates',()=>{
 const parse=(rows:unknown[],organizationId=tenant)=>readTreasuryReimbursements({organizationId,...period,rows},tenant,period);
 assert.throws(()=>parse([source],source.id),/UNCONFIRMED/);
 assert.throws(()=>parse([source,source]),/UNCONFIRMED/);
 assert.throws(()=>parse([{...source,currency:'USD'}]),/UNCONFIRMED/);
 assert.throws(()=>parse([{...source,paidOn:period.until}]),/UNCONFIRMED/);
 assert.throws(()=>parse([{...source,paidOn:'2026-12-32'}]),/UNCONFIRMED/);
 assert.throws(()=>parse([{...source,evidenceAuditId:source.auditId}]),/UNCONFIRMED/);
});
