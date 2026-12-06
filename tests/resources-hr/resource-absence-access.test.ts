import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decideAbsence,
  previewAbsence,
  readAbsenceHistory,
  readGovernedAbsenceRegister,
  saveAbsence,
} from '../../src/lib/hr/resourceAbsenceAccess.ts';

const scopedTenant = 'tenant-a';
const rpc = 'p6one_hr_absence_register';
const missing = { status: 404, data: null, error: { code: 'PGRST202', message: `Could not find the function public.${rpc}(p_from, p_organization_id, p_to) in the schema cache` } };
const denied = { status: 403, data: null, error: { code: '42501', message: 'RH_ABSENCE_READ_DENIED' } };
function client(result: unknown) {
  const calls: { name: string; args: unknown }[] = [];
  const db = {
    rpc(name: string, args: unknown) { calls.push({ name, args }); return Promise.resolve(result); },
    from() { throw Error('Legacy read reached unexpectedly'); },
  } as unknown as Parameters<typeof readGovernedAbsenceRegister>[0];
  return { db, calls };
}

test('the legacy register is eligible only when its exact replacement is absent', async () => {
  assert.equal(await readGovernedAbsenceRegister(client(missing).db, scopedTenant), null);
  const dependency = { ...missing, error: { ...missing.error, message: 'Could not find the function public.other_rpc(' } };
  await assert.rejects(() => readGovernedAbsenceRegister(client(dependency).db, scopedTenant), dependency.error);
  await assert.rejects(() => readGovernedAbsenceRegister(client(denied).db, scopedTenant), denied.error);
});

test('the governed register rejects a response for a different tenant', async () => {
  const data = { organizationId: 'tenant-b', requests: [], employees: [], types: [], balances: [] };
  await assert.rejects(() => readGovernedAbsenceRegister(client({ status: 200, data, error: null }).db, scopedTenant), /RH_ABSENCE_RESPONSE_INVALID/);
  const valid = await readGovernedAbsenceRegister(client({ status: 200, data: { ...data, organizationId: scopedTenant }, error: null }).db, scopedTenant);
  assert.equal(valid?.source, 'governed');
});

test('a configured register never falls back to legacy commands, preview or history', async () => {
  const { db, calls } = client(missing);
  await decideAbsence(db, 'governed', scopedTenant, 'request', 'version', 'manager_approve', 'reviewed');
  await saveAbsence(db, 'governed', scopedTenant, 'request', 'version', { status: 'draft' });
  await previewAbsence(db, 'governed', { organizationId: scopedTenant, employee: 'employee', from: '2026-11-16', to: '2026-11-16', first: 'full_day', last: 'full_day' });
  await assert.rejects(() => readAbsenceHistory(db, 'governed', scopedTenant, 'request'), missing.error);
  assert.deepEqual(calls.map(call => call.name), ['p6one_hr_absence_operate', 'p6one_hr_absence_operate', 'p6one_hr_absence_preview', 'p6one_hr_absence_history']);
  assert.deepEqual(calls[0].args, {
    p_organization_id: scopedTenant, p_request_id: 'request', p_expected_updated_at: 'version',
    p_action: 'manager_approve', p_comment: 'reviewed',
  });
});
