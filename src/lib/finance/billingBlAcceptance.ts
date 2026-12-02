import {commerceRecordId} from '../business/commerceContinuity.ts';
import {billingDocumentUnits, type BillingDocumentUnit} from './billingDocumentDraft.ts';

export type BillingBdfAllocation = {blReference: string; blLineNumber: number};

export type BillingBlProof = {
  documentId: string; versionId: string; code: string; title: string; versionNumber: number;
};

type AvailableLine = {
  lineNumber: number; unit: BillingDocumentUnit; remainingQuantity: string; remainingCents: number;
};

type BillingBlAvailability =
  | {state: 'awaiting_acceptance' | 'evidence_changed'}
  | {state: 'accepted'; currency: string; acceptedOn: string; lines: AvailableLine[]};

const asRecord = (value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

const invalid = () => Error('BILLING_BL_ACCEPTANCE_SOURCE_INVALID');

export const billingBlReferenceMaxLength = 18;

function officialReference(value: string, prefix: 'BL' | 'BFA') {
  const parsed = /^(BL|BFA)-[1-9]\d{3}-(00[1-9]|0[1-9]\d|[1-9]\d{2,9})$/.exec(value);
  return parsed?.[1] === prefix && Number(parsed[2]) <= 2147483647 ? value : null;
}

export function billingBlReference(value: string) {
  return officialReference(value.trim().toUpperCase(), 'BL');
}

export function billingBdfReference(value: string) {
  return officialReference(value, 'BFA');
}

export function readBillingBdfAllocations(value: unknown, lineCount: number): BillingBdfAllocation[] {
  if (!Array.isArray(value) || value.length !== lineCount || lineCount < 1 || lineCount > 200) throw invalid();
  return value.map(value => {
    const row = asRecord(value);
    const ref = typeof row?.blReference === 'string' ? billingBlReference(row.blReference) : null;
    if (!row || !ref || ref !== row.blReference || typeof row.blLineNumber !== 'number'
      || !Number.isSafeInteger(row.blLineNumber) || row.blLineNumber < 1 || row.blLineNumber > 200) throw invalid();
    return {blReference: ref, blLineNumber: row.blLineNumber};
  });
}

function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function readBillingBlAvailability(value: unknown, reference: string): BillingBlAvailability {
  const source = asRecord(value);
  if (!source || source.reference !== reference || !Array.isArray(source.lines)) throw invalid();
  const {state} = source;
  if (state === 'awaiting_acceptance' || state === 'evidence_changed') {
    if (source.lines.length !== 0) throw invalid();
    return {state};
  }
  if (state !== 'accepted' || typeof source.currency !== 'string' || !/^[A-Z]{3}$/.test(source.currency)
    || !isDay(source.acceptedOn) || source.lines.length < 1 || source.lines.length > 200) throw invalid();

  const lines = source.lines.map((value, index): AvailableLine => {
    const line = asRecord(value);
    const unit = billingDocumentUnits.find(unit => unit === line?.unit);
    if (!line || line.lineNumber !== index + 1 || !unit || typeof line.remainingQuantity !== 'string'
      || !/^\d{1,12}(?:\.\d{1,6})?$/.test(line.remainingQuantity) || typeof line.remainingCents !== 'number'
      || !Number.isSafeInteger(line.remainingCents) || line.remainingCents < 0) throw invalid();
    return {lineNumber: line.lineNumber, unit, remainingQuantity: line.remainingQuantity, remainingCents: line.remainingCents};
  });
  return {state, currency: source.currency, acceptedOn: source.acceptedOn, lines};
}

export function readBillingBlProofs(value: unknown, reference: string): BillingBlProof[] {
  const row = asRecord(value);
  if (!row || row.reference !== reference || !Array.isArray(row.proofs) || row.proofs.length > 100) throw invalid();
  const seen = new Set<string>();
  return row.proofs.map(value => {
    const proof = asRecord(value);
    const documentId = commerceRecordId(proof?.documentId);
    const versionId = commerceRecordId(proof?.versionId);
    if (!proof || !documentId || !versionId || seen.has(versionId) || typeof proof.code !== 'string' || !proof.code
      || typeof proof.title !== 'string' || !proof.title || typeof proof.versionNumber !== 'number'
      || !Number.isSafeInteger(proof.versionNumber) || proof.versionNumber < 1) throw invalid();
    seen.add(versionId);
    return {documentId, versionId, code: proof.code, title: proof.title, versionNumber: proof.versionNumber};
  });
}

export function readBillingBlAttestation(value: unknown, reference: string, acceptedOn: string) {
  const row = asRecord(value);
  if (!row || row.reference !== reference || row.acceptedOn !== acceptedOn || !isDay(row.acceptedOn)
    || row.proofKind !== 'client_document_attested' || typeof row.recordedAt !== 'string'
    || !Number.isFinite(Date.parse(row.recordedAt))) throw invalid();
  return {acceptedOn: row.acceptedOn};
}
