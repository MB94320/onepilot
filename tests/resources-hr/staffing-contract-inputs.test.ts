import assert from 'node:assert/strict';
import test from 'node:test';
import {readStaffingContractInputs, staffingContractInputsRpc} from '../../src/lib/hr/resourceStaffingContractInputs.ts';

const period = {from: '2026-11-01', to: '2026-11-30'};
const empty = {contracts: [], schedules: []};
type Rpc = Parameters<typeof readStaffingContractInputs>[3];

test('the dated projection supplies only the requested roster and merges duplicate schedules across batches', async () => {
  const ids = Array.from({length: 201}, (_, index) => String(index));
  const calls: string[][] = [];
  const rpc: Rpc = async args => {
    assert.equal(args.p_organization_id, 'nexa');
    assert.equal(args.p_from, period.from);
    assert.equal(args.p_to, period.to);
    calls.push(args.p_employee_ids);
    return {
      data: {
        organizationId: 'nexa', ...period, employeeIds: args.p_employee_ids,
        contracts: [{employee_id: args.p_employee_ids[0], activity_rate: 100}],
        schedules: [{id: 'schedule', monday_hours: 7}],
      }, error: null,
    };
  };
  const rows = await readStaffingContractInputs('nexa', [...ids, ids[0]], period, rpc, async () => assert.fail('legacy read'));
  assert.deepEqual(calls.map(batch => batch.length), [200, 1]);
  assert.deepEqual(rows.contracts.map(row => row.employee_id), ['0', '200']);
  assert.deepEqual(rows.schedules.map(row => row.id), ['schedule']);
});

test('a successful empty projection is distinct from an authorization denial', async () => {
  const success: Rpc = async () => ({data: {organizationId: 'nexa', ...period, employeeIds: ['employee'], ...empty}, error: null});
  const noFallback = async () => assert.fail('legacy read');
  assert.deepEqual(await readStaffingContractInputs('nexa', ['employee'], period, success, noFallback), empty);
  const denied = {code: '42501', message: staffingContractInputsRpc};
  const forbidden: Rpc = async () => ({data: null, error: denied});
  await assert.rejects(readStaffingContractInputs('nexa', ['employee'], period, forbidden, noFallback), error => error === denied);
});

test('only the exact missing RPC or the undated view uses the historic source', async () => {
  let reads = 0;
  const legacy = async () => {
    reads += 1;
    return {contracts: [{employee_id: 'employee', weekly_hours: 35}], schedules: []};
  };
  const missing: Rpc = async () => ({data: null, error: {code: 'PGRST202', message: 'Could not find public.' + staffingContractInputsRpc}});
  assert.equal((await readStaffingContractInputs('nexa', ['employee'], period, missing, legacy)).contracts[0].weekly_hours, 35);
  await readStaffingContractInputs('nexa', ['employee'], undefined, async () => assert.fail('undated RPC'), legacy);
  const other = {code: '42883', message: 'Could not find unrelated function'};
  await assert.rejects(readStaffingContractInputs('nexa', ['employee'], period, async () => ({data: null, error: other}), legacy), error => error === other);
  const foreign: Rpc = async () => ({data: {organizationId: 'orion', ...period, employeeIds: ['employee'], ...empty}, error: null});
  await assert.rejects(readStaffingContractInputs('nexa', ['employee'], period, foreign, legacy), /périmètre demandé/);
  assert.equal(reads, 2);
});
