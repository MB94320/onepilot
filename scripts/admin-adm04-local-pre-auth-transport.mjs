import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';

const origin = 'http://127.0.0.1:53263';
const path = '/api/auth/invitation-admission';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const emailAddress = /^[a-z0-9][a-z0-9._+-]{0,62}@p6one\.invalid$/;
const proofCode = /^[a-f0-9]{64}$/;
const maxBytes = 2048;

function unavailable(status = 503) {
  return Response.json({state: 'unavailable'}, {status, headers: {
    'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
  }});
}

async function readAdmission(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  try {
    let count = 0;
    const chunks = [];
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      count += value.length;
      if (count > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(Buffer.from(value));
    }
    const body = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(Buffer.concat(chunks)));
    if (!body || Object.keys(body).sort().join(',') !== 'code,email,invitationId,organizationId,password' ||
        !uuid.test(body.organizationId ?? '') || !uuid.test(body.invitationId ?? '') ||
        !emailAddress.test(body.email ?? '') || !proofCode.test(body.code ?? '') ||
        typeof body.password !== 'string' || body.password.length < 16 || body.password.length > 128 ||
        [body.organizationId, body.invitationId, body.email, body.code].some(value => typeof value !== 'string')) return null;
    return body;
  } catch {
    return null;
  } finally { reader.releaseLock(); }
}

// Local qualification boundary. The Auth endpoint is reachable only from the
// existing isolated Docker network. No production route imports this module.
export async function handleLocalInvitationAdmission(request, {reserve, create, reconcile}) {
  if (request.url !== origin + path || request.method !== 'POST' ||
      request.headers.get('origin') !== origin || request.headers.get('sec-fetch-site') !== 'same-origin') return unavailable(403);
  if (request.headers.get('content-type')?.split(';', 1)[0].trim() !== 'application/json') return unavailable(400);
  const body = await readAdmission(request);
  if (!body) return unavailable(400);
  const {password, ...proof} = body;
  const authRequestId = randomUUID();
  try {
    if (await reserve({...proof, authRequestId}) !== true) return unavailable(403);
    // Only the standard Auth credentials cross the provider boundary. Never
    // retry here, including when a timeout leaves account creation uncertain.
    const receipt = await create({email: proof.email, password});
    if (typeof receipt?.userId !== 'string' || !uuid.test(receipt.userId) ||
        await reconcile({authRequestId, userId: receipt.userId}) !== true) return unavailable();
    return Response.json({state: receipt.confirmed === true ? 'attachment_required' : 'confirmation_required'}, {status: 202, headers: {
      'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
    }});
  } catch { return unavailable(); }
}

export function localAdmissionRequest(payload, options = {}) {
  return new Request(origin + path + (options.suffix ?? ''), {method: options.method ?? 'POST', headers: {
    origin: options.origin ?? origin, 'sec-fetch-site': options.site ?? 'same-origin',
    'content-type': 'application/json',
  }, body: JSON.stringify(payload)});
}

export async function verifyAdmissionTransport({payload, adapters, observe, confirmed = false}) {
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
  assert.equal(await send(payload), 202);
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
