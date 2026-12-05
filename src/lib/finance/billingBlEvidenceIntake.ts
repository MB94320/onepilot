import {commerceRecordId} from '../business/commerceContinuity.ts';

export const billingBlEvidenceMaxBytes = 10 * 1024 * 1024;
const bucket = 'p6one-demo360-private';
const requestLifetimeMs = 60 * 60 * 1000;

type RequestStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type RequestScope = {userId: string; organizationId: string; reference: string};
export type BillingBlEvidenceClientRequest = {id: string; scopeKey: string; fingerprint: string; expiresAt: number};

export function billingBlEvidenceRequestKey({userId, organizationId, reference}: RequestScope) {
  return `finance:bl-evidence:${userId}:${organizationId}:${reference}`;
}

export function billingBlEvidenceRequestStorage(): RequestStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export async function billingBlEvidenceFingerprint(file: Blob) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function readSavedRequest(storage: RequestStorage | null, scope: RequestScope): unknown {
  try {
    const saved = storage?.getItem(billingBlEvidenceRequestKey(scope));
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

export function findBillingBlEvidenceRequest(storage: RequestStorage | null, scope: RequestScope, fingerprint: string,
  current: BillingBlEvidenceClientRequest | null, now = Date.now()) {
  const scopeKey = billingBlEvidenceRequestKey(scope);
  const saved = readSavedRequest(storage, scope) as Partial<BillingBlEvidenceClientRequest> | null;
  if (typeof saved?.expiresAt === 'number' && saved.expiresAt <= now && typeof saved.id === 'string') {
    forgetBillingBlEvidenceRequest(storage, scope, saved.id);
  }
  const eligible = (candidate: Partial<BillingBlEvidenceClientRequest> | null): candidate is BillingBlEvidenceClientRequest => {
    return !!candidate && exactId(candidate.id) && candidate.scopeKey === scopeKey && candidate.fingerprint === fingerprint
      && typeof candidate.expiresAt === 'number' && Number.isFinite(candidate.expiresAt) && candidate.expiresAt > now;
  };
  if (eligible(current)) return current;
  return eligible(saved) ? saved : {id: crypto.randomUUID(), scopeKey, fingerprint, expiresAt: now + requestLifetimeMs};
}

export function rememberBillingBlEvidenceRequest(storage: RequestStorage | null, scope: RequestScope, request: BillingBlEvidenceClientRequest) {
  if (request.scopeKey !== billingBlEvidenceRequestKey(scope)) return;
  try {
    storage?.setItem(request.scopeKey, JSON.stringify(request));
  } catch {
    // The form's in-memory request remains valid when browser storage is disabled.
  }
}

export function forgetBillingBlEvidenceRequest(storage: RequestStorage | null, scope: RequestScope, requestId: string) {
  const saved = readSavedRequest(storage, scope) as Partial<BillingBlEvidenceClientRequest> | null;
  try {
    if (saved?.id === requestId) storage?.removeItem(billingBlEvidenceRequestKey(scope));
  } catch {
    // The expired token is also rejected by the server.
  }
}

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
  const expiration = typeof row.expiresAt === 'string' ? Date.parse(row.expiresAt) : NaN;
  return {bucket, path: row.path, documentId: row.documentId, status: row.status,
    expiresAt: Number.isFinite(expiration) ? expiration : null};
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
