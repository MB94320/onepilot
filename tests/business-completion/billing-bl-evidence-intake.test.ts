import assert from 'node:assert/strict';
import test from 'node:test';
import {assertBillingBlEvidencePdf, billingBlEvidenceMaxBytes, readBillingBlEvidenceReservation, readBillingBlEvidenceReviews} from '../../src/lib/finance/billingBlEvidenceIntake.ts';

const tenant = '10000000-0000-0000-0000-000000000001';
const documentId = '10000000-0000-0000-0000-000000000002';
const versionId = '10000000-0000-0000-0000-000000000003';
const receipt = {
  bucket: 'p6one-demo360-private', path: `${tenant}/${documentId}/${versionId}/acceptance-proof.pdf`,
  documentId, versionId, status: 'reserved',
};

test('reservations are confined to the exact tenant, document, version and private bucket', () => {
  assert.deepEqual(readBillingBlEvidenceReservation(receipt, tenant), {bucket: receipt.bucket, path: receipt.path, documentId, status: 'reserved'});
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
