import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertBillingBlEvidencePdf, billingBlEvidenceFingerprint, billingBlEvidenceMaxBytes, findBillingBlEvidenceRequest,
  forgetBillingBlEvidenceRequest, readBillingBlEvidenceReservation, readBillingBlEvidenceReviews, rememberBillingBlEvidenceRequest,
} from '../../src/lib/finance/billingBlEvidenceIntake.ts';

const tenant = '10000000-0000-0000-0000-000000000001';
const documentId = '10000000-0000-0000-0000-000000000002';
const versionId = '10000000-0000-0000-0000-000000000003';
const receipt = {
  bucket: 'p6one-demo360-private', path: `${tenant}/${documentId}/${versionId}/acceptance-proof.pdf`,
  documentId, versionId, status: 'reserved', expiresAt: '2026-12-05T11:00:00Z',
};

test('reservations are confined to the exact tenant, document, version and private bucket', () => {
  assert.deepEqual(readBillingBlEvidenceReservation(receipt, tenant), {bucket: receipt.bucket, path: receipt.path, documentId, status: 'reserved', expiresAt: Date.parse(receipt.expiresAt)});
  for (const invalid of [{...receipt, bucket: 'public'}, {...receipt, path: 'other/acceptance-proof.pdf'}, {...receipt, status: 'approved'}]) {
    assert.throws(() => readBillingBlEvidenceReservation(invalid, tenant), /RESERVATION_INVALID/);
  }
  assert.throws(() => readBillingBlEvidenceReservation(receipt, documentId), /RESERVATION_INVALID/);
});

test('the intake rejects wrong media, missing PDF header and oversize files', async () => {
  await assertBillingBlEvidencePdf(new Blob(['%PDF-1.7'], {type: 'application/pdf'}));
  await assert.rejects(assertBillingBlEvidencePdf(new Blob(['%PDF-1.7'], {type: 'text/plain'})), /PDF_INVALID/);
  await assert.rejects(assertBillingBlEvidencePdf(new Blob(['not-a-pdf'], {type: 'application/pdf'})), /PDF_INVALID/);
  await assert.rejects(assertBillingBlEvidencePdf(new Blob([new Uint8Array(billingBlEvidenceMaxBytes + 1)], {type: 'application/pdf'})), /PDF_INVALID/);
});

test('a later tab reuses the pending request for the same actor, BL and file bytes only', async () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {values.set(key, value);},
    removeItem: (key: string) => {values.delete(key);},
  };
  const time = Date.parse('2026-12-05T10:00:00Z');
  const scope = {userId: versionId, organizationId: tenant, reference: 'BL-2026-001'};
  const pdf = new File(['%PDF-1.7 data'], 'preuve.pdf', {type:'application/pdf'});
  const renamed = new File(['%PDF-1.7 data'], 'autre-nom.pdf', {type:'application/pdf'});
  const different = new File(['%PDF-1.7 fake'], 'preuve.pdf', {type:'application/pdf'});
  const hash = await billingBlEvidenceFingerprint(pdf);
  const first = findBillingBlEvidenceRequest(storage, scope, hash, null, time);
  rememberBillingBlEvidenceRequest(storage, scope, first);
  const same = findBillingBlEvidenceRequest(storage, scope, await billingBlEvidenceFingerprint(renamed), null, time + 1000);
  assert.deepEqual(same, first);
  assert.notEqual(findBillingBlEvidenceRequest(storage, scope, await billingBlEvidenceFingerprint(different), null, time).id, first.id);
  for (const otherScope of [{...scope,userId:documentId},{...scope,organizationId:documentId},{...scope,reference:'BL-2026-002'}]) {
    assert.notEqual(findBillingBlEvidenceRequest(storage, otherScope, hash, first, time).id, first.id);
    rememberBillingBlEvidenceRequest(storage, otherScope, first);
  }
  forgetBillingBlEvidenceRequest(storage, scope, tenant);
  assert.equal(findBillingBlEvidenceRequest(storage, scope, hash, null, time).id, first.id);
  assert.notEqual(findBillingBlEvidenceRequest(storage, scope, hash, null, first.expiresAt).id, first.id);
  assert.equal(values.size, 0);
  rememberBillingBlEvidenceRequest(storage, scope, first);
  forgetBillingBlEvidenceRequest(storage, scope, first.id);
  assert.notEqual(findBillingBlEvidenceRequest(storage, scope, hash, null, time).id, first.id);
  assert.deepEqual(findBillingBlEvidenceRequest(null, scope, hash, first, time), first);
  assert.deepEqual(values.size, 0);
});

test('review candidates bind the exact private BL object and its last update', () => {
  const {path} = receipt;
  const objectId = '10000000-0000-0000-0000-000000000004';
  const review = {documentId, versionId, objectId, path, uploadedAt: '2026-12-05T10:00:00.123+00:00'};
  const data = {reference: 'BL-2026-001', reviews: [review]};
  assert.deepEqual(readBillingBlEvidenceReviews(data, tenant, 'BL-2026-001'), [{...review, bucket: receipt.bucket}]);
  assert.throws(() => readBillingBlEvidenceReviews(data, tenant, 'BL-2026-002'), /REVIEWS_INVALID/);
  assert.throws(() => readBillingBlEvidenceReviews(data, documentId, 'BL-2026-001'), /REVIEWS_INVALID/);
  for (const reviews of [[review, review], [{...review, uploadedAt: 'bad'}], [{...review, objectId: ''}]]) {
    assert.throws(() => readBillingBlEvidenceReviews({...data, reviews}, tenant, 'BL-2026-001'), /REVIEWS_INVALID/);
  }
});
