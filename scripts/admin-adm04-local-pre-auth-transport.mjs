import { strict as assert } from 'node:assert';
import { handleInvitationAdmission, invitationAdmissionPath } from '../src/lib/auth/invitationAdmission.ts';

const origin = 'http://127.0.0.1:53263';
const path = invitationAdmissionPath;

export function handleLocalInvitationAdmission(request, adapters) {
  return handleInvitationAdmission(request, origin, adapters);
}

export function localAdmissionRequest(payload, options = {}) {
  return new Request(origin + path + (options.suffix ?? ''), {method: options.method ?? 'POST', headers: {
    origin: options.origin ?? origin, 'sec-fetch-site': options.site ?? 'same-origin',
    'content-type': 'application/json',
  }, body: JSON.stringify(payload)});
}

export async function verifyAdmissionTransport({payload, adapters, observe, confirmed = false, submit = null}) {
  async function send(body, options) {
    const response = await handleLocalInvitationAdmission(localAdmissionRequest(body, options), adapters);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
    const expected = response.status === 202 ? (confirmed ? 'attachment_required' : 'confirmation_required') : 'unavailable';
    assert.deepEqual(await response.json(), {state: expected});
    return response.status;
  }

  assert.equal(await send(payload, {origin: 'http://untrusted.invalid', site: 'cross-site'}), 403);
  assert.equal(await send(payload, {suffix: '?code=unexpected'}), 403);
  assert.equal(await send({...payload, undocumented: true}), 400);
  assert.equal(await send({...payload, code: '0'.repeat(64)}), 403);
  assert.deepEqual(await observe(), {providerCalls: 0, accounts: 0, memberships: 0, reservations: 0});
  if(submit)await submit();
  else assert.equal(await send(payload), 202);
  assert.equal(await send(payload), 403);
  assert.deepEqual(await observe(), {providerCalls: 1, accounts: 1, memberships: 0, reservations: 1});

  let attempts = 0;
  let reserved = false;
  const uncertain = {
    reserve() { if (reserved) return false; reserved = true; return true; },
    create() { attempts++; throw new Error('Uncertain provider receipt'); },
    reconcile() { throw new Error('Missing receipt must never be reconciled as accepted'); },
  };
  assert.equal((await handleLocalInvitationAdmission(localAdmissionRequest(payload), uncertain)).status, 503);
  assert.equal((await handleLocalInvitationAdmission(localAdmissionRequest(payload), uncertain)).status, 403);
  assert.equal(attempts, 1);
}
