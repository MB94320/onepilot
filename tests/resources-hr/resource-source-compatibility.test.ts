import test from 'node:test';
import assert from 'node:assert/strict';
import { missingResourceCapacityRpc, readResourceColumns } from '../../src/lib/hr/resourceSourceCompatibility.ts';

test('retries the historical projection only for the named optional column', async () => {
  let reads = 0;
  const historical = async () => { reads += 1; return { error: null, data: ['historical'] }; };
  for (const error of [
    { code: '42501', message: 'Access denied to canonical_project_id' },
    { code: '42703', message: 'column canonical_project_id_backup does not exist' },
  ]) {
    const result = await readResourceColumns(async () => ({ error }), historical, 'canonical_project_id');
    assert.equal(result.historical, false);
    assert.equal(result.result.error, error);
  }
  assert.equal(reads, 0);
  const result = await readResourceColumns(
    async () => ({ error: { code: '42703', message: 'column hr_time_activity_entries.canonical_project_id does not exist' } }),
    historical, 'canonical_project_id',
  );
  assert.deepEqual(result, { historical: true, result: { error: null, data: ['historical'] } });
  assert.equal(reads, 1);
});

test('does not treat forbidden or unrelated RPC calls as a missing capacity source', () => {
  const message = 'Could not find the function public.p6one_hr_capacity_absences(p_organization_id)';
  assert.equal(missingResourceCapacityRpc({ code: 'PGRST202', message }), true);
  assert.equal(missingResourceCapacityRpc({ code: '42501', message }), false);
  assert.equal(missingResourceCapacityRpc({ code: 'PGRST202', message: message.replace('absences', 'holidays') }), false);
});
