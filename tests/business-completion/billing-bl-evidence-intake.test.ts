import assert from 'node:assert/strict';
import test from 'node:test';
import {assertBillingBlEvidencePdf, billingBlEvidenceMaxBytes, readBillingBlEvidenceReservation} from '../../src/lib/finance/billingBlEvidenceIntake.ts';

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
