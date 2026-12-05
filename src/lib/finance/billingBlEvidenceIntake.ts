import {commerceRecordId} from '../business/commerceContinuity.ts';

export const billingBlEvidenceMaxBytes = 10 * 1024 * 1024;
const bucket = 'p6one-demo360-private';

export async function assertBillingBlEvidencePdf(file: Blob) {
  if (file.type !== 'application/pdf' || file.size < 8 || file.size > billingBlEvidenceMaxBytes
    || await file.slice(0, 5).text() !== '%PDF-') {
    throw Error('BILLING_BL_EVIDENCE_PDF_INVALID');
  }
}

export function readBillingBlEvidenceReservation(value: unknown, organizationId: string) {
  if (!value || typeof value !== 'object') throw Error('BILLING_BL_EVIDENCE_RESERVATION_INVALID');
  const row = value as Record<string, unknown>;
  if (typeof row.documentId !== 'string' || typeof row.versionId !== 'string'
    || commerceRecordId(row.documentId) !== row.documentId || commerceRecordId(row.versionId) !== row.versionId
    || row.bucket !== bucket || row.path !== `${organizationId}/${row.documentId}/${row.versionId}/acceptance-proof.pdf`
    || (row.status !== 'reserved' && row.status !== 'uploaded_unverified')) {
    throw Error('BILLING_BL_EVIDENCE_RESERVATION_INVALID');
  }
  return {bucket, path: row.path, documentId: row.documentId, status: row.status};
}

function exactId(value: unknown): value is string {
  return typeof value === 'string' && commerceRecordId(value) === value;
}

export function readBillingBlEvidenceReviews(value: unknown, organizationId: string, reference: string) {
  const result = value as {reference?: unknown; reviews?: unknown} | null;
  if (!result || result.reference !== reference || !Array.isArray(result.reviews) || result.reviews.length > 100) {
    throw Error('BILLING_BL_EVIDENCE_REVIEWS_INVALID');
  }
  const objects = new Set<string>();
  return result.reviews.map((value: unknown) => {
    const row = value as Record<string, unknown> | null;
    if (!row || !exactId(row.documentId) || !exactId(row.versionId) || !exactId(row.objectId)
      || typeof row.uploadedAt !== 'string' || !Number.isFinite(Date.parse(row.uploadedAt))
      || objects.has(row.objectId) || row.path !== `${organizationId}/${row.documentId}/${row.versionId}/acceptance-proof.pdf`) {
      throw Error('BILLING_BL_EVIDENCE_REVIEWS_INVALID');
    }
    objects.add(row.objectId);
    return {bucket, documentId: row.documentId, versionId: row.versionId, objectId: row.objectId, uploadedAt: row.uploadedAt, path: row.path};
  });
}
