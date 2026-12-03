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
