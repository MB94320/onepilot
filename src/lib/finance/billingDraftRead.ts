import {commerceRecordId} from '../business/commerceContinuity.ts';
import {orderVersionPageSize} from '../business/orderVersionRead.ts';
import {billingDocumentUnits, type BillingDocumentLineDraft, type BillingDocumentUnit} from './billingDocumentDraft.ts';

export type BillingDraftKind = 'bl' | 'bdf';
export type BillingDraftReceipt = {id: string; version: number};
export type SavedBillingDraft = BillingDraftReceipt & {
  kind: BillingDraftKind;
  clientId: string;
  currency: string;
  projectId?: string;
  lineProjectsVersion?: 1;
  lineProjectsStored?: boolean;
  customerReference?: string;
  observations?: string;
  periodStart: string;
  periodEnd: string;
  lines: BillingDocumentLineDraft[];
};
export type BillingPublishedLine = {id: string; lot: string; designation: string; unitPrice: string; unit?: BillingDocumentUnit};
type PublishedOrder = {currency: string; lines: BillingPublishedLine[]; projectId?: string};
export type BillingOrderChoice = {id:string;reference:string;title:string;versionId:string;projectId:string|null};
type BillingOrderScope = {organizationId:string;clientId:string;currency:string};

/** The legacy contract stores a common project on the document header. */
export function billingDraftHeaderProjectId(projects: readonly (string | undefined)[]) {
  const first = projects[0];
  return first && projects.every(project => project === first) ? first : undefined;
}

export function billingContractLinePrefill(line: BillingPublishedLine): Partial<BillingDocumentLineDraft> {
  return {
    orderLineId: line.id, lotLabel: line.lot || undefined, description: line.designation,
    unitPriceExcludingTax: line.unitPrice, ...(line.unit ? {unit: line.unit} : {}),
  };
}
const invalid = () => Error('BILLING_DRAFT_SOURCE_UNAVAILABLE');
const asRecord = (value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

export function billingDraftReceipt(value: unknown): BillingDraftReceipt | null {
  const row = asRecord(value);
  const id = commerceRecordId(row?.id);
  return id && typeof row?.version === 'number' && Number.isSafeInteger(row.version) && row.version > 0
    ? {id, version: row.version} : null;
}

/** The read endpoint probes the same scope as a draft without creating any data. */
export function billingDraftStorageCapability(value: unknown, error: {code: string; message: string} | null) {
  if (error) {
    if (error.code !== 'P0002') throw error;
    if (error.message === 'BILLING_DRAFT_NOT_FOUND_LINE_PROJECTS_V1') return 'line-projects-v1';
    if (error.message === 'BILLING_DRAFT_NOT_FOUND') return 'legacy';
    throw invalid();
  }
  const row = asRecord(value);
  if (!row) throw invalid();
  if (row.lineProjectsVersion === 1) return 'line-projects-v1';
  if (!Object.hasOwn(row, 'lineProjectsVersion')) return 'legacy';
  throw invalid();
}

export function readSavedBillingDraft(value: unknown, id: string, kind: BillingDraftKind): SavedBillingDraft {
  const row = asRecord(value);
  const receipt = billingDraftReceipt(value);
  const clientId = commerceRecordId(row?.clientId);
  if (!row || !receipt || receipt.id !== id || row.kind !== kind || !clientId || typeof row.currency !== 'string'
    || !/^[A-Z]{3}$/.test(row.currency) || !Array.isArray(row.lines) || !row.lines.length || row.lines.length > 200
    || (Object.hasOwn(row, 'lineProjectsVersion') && row.lineProjectsVersion !== 1)
    || (row.lineProjectsVersion === 1 && typeof row.lineProjectsStored !== 'boolean')) throw invalid();

  function optionalText(source: Record<string, unknown>, key: string) {
    const field = source[key];
    if (field == null) return undefined;
    if (typeof field !== 'string') throw invalid();
    return field;
  }

  function optionalId(source: Record<string, unknown>, key: string) {
    const field = optionalText(source, key);
    if (field === undefined) return undefined;
    const id = commerceRecordId(field);
    if (!id) throw invalid();
    return id;
  }

  return {
    ...receipt, kind, clientId, currency: row.currency, projectId: optionalId(row, 'projectId'),
    ...(row.lineProjectsVersion === 1 ? {lineProjectsVersion: 1 as const, lineProjectsStored: row.lineProjectsStored === true} : {}),
    customerReference: optionalText(row, 'customerReference'), observations: optionalText(row, 'observations'),
    periodStart: optionalText(row, 'periodStart') ?? '', periodEnd: optionalText(row, 'periodEnd') ?? '',
    lines: row.lines.map((value, index) => {
      const line = asRecord(value);
      if (!line || line.lineNumber !== index + 1 || typeof line.description !== 'string' || typeof line.quantity !== 'string'
        || typeof line.unitPriceExcludingTax !== 'string') throw invalid();
      const unit = billingDocumentUnits.find(unit => unit === line.unit);
      const projectId = optionalId(line, 'projectId');
      if (!unit || (projectId && row.lineProjectsVersion !== 1)) throw invalid();
      return {
        ...(projectId ? {projectId} : {}),
        description: line.description, quantity: line.quantity, unitPriceExcludingTax: line.unitPriceExcludingTax, unit,
        orderId: optionalId(line, 'orderId'), orderLineId: optionalId(line, 'orderLineId'),
        deliverableId: optionalId(line, 'deliverableId'), lotLabel: optionalText(line, 'lotLabel'),
      };
    }),
  };
}

export function readBillingOrderChoices(value:unknown,scope:BillingOrderScope):BillingOrderChoice[] {
  const page=asRecord(value);
  if(!page||page.organizationId!==scope.organizationId||page.clientId!==scope.clientId||page.currency!==scope.currency
    ||!Array.isArray(page.orders)||page.orders.length>1000) throw invalid();
  const ids=new Set<string>();
  return page.orders.map(value=>{
    const row=asRecord(value),id=commerceRecordId(row?.id),versionId=commerceRecordId(row?.versionId);
    const projectId=commerceRecordId(row?.projectId);
    if(!row||!id||ids.has(id)||!versionId||(row.projectId!==null&&!projectId)
      ||typeof row.reference!=='string'||!row.reference.trim()||typeof row.title!=='string'||!row.title.trim()) throw invalid();
    ids.add(id);
    return {id,versionId,projectId,reference:row.reference,title:row.title};
  });
}

/** Mirror the draft command's contract source: latest published version in the billing currency. */
export async function readBillingPublishedOrder(
  orderId: string, currency: string, readPage: (offset: number) => Promise<unknown>, signal: AbortSignal,
  expected?:{organizationId:string;clientId:string;versionId:string;projectId:string|null},
): Promise<PublishedOrder | null> {
  const seen = new Set<string>();
  let total: number | undefined;
  let scopedProjectId: string | null = null;
  for (let offset = 0; offset < orderVersionPageSize * 50; offset += orderVersionPageSize) {
    signal.throwIfAborted();
    const page = asRecord(await readPage(offset));
    signal.throwIfAborted();
    const order=asRecord(page?.order);
    if (order?.id !== orderId || expected&&(order.organization_id!==expected.organizationId||order.third_party_id!==expected.clientId)
      || typeof page?.versionsTotal !== 'number'
      || !Number.isSafeInteger(page.versionsTotal) || page.versionsTotal < 0
      || (total !== undefined && total !== page.versionsTotal) || !Array.isArray(page.versions)
      || page.versions.length !== Math.min(orderVersionPageSize, Math.max(0, page.versionsTotal - offset))) throw invalid();
    total = page.versionsTotal;
    const handover = asRecord(page.handover);
    const handoverVersionId = commerceRecordId(handover?.versionId);
    const projectId = handoverVersionId ? commerceRecordId(handover?.projectId) : null;
    if (expected && handover && handoverVersionId !== expected.versionId) throw invalid();
    if (offset > 0 && projectId !== scopedProjectId || expected&&projectId!==expected.projectId) throw invalid();
    scopedProjectId = projectId;

    for (const rawVersion of page.versions) {
      const version = asRecord(rawVersion);
      const id = commerceRecordId(version?.id);
      if (!version || version.order_id !== orderId || !id || seen.has(id)) throw invalid();
      seen.add(id);
      if (version.status !== 'PUBLISHED' || asRecord(version.totals)?.currency !== currency) continue;
      if (expected&&id!==expected.versionId) throw invalid();
      if (!Array.isArray(version.lines)) throw invalid();
      const ids = new Set<string>();
      const lines: BillingPublishedLine[] = [];
      for (const rawLine of version.lines) {
        const line = asRecord(rawLine);
        if (line?.status === 'CANCELLED') continue;
        const id = commerceRecordId(line?.id);
        if (!line || !id || ids.has(id) || typeof line.lot !== 'string' || typeof line.designation !== 'string'
          || typeof line.unitPrice !== 'string') throw invalid();
        ids.add(id);
        const unit = billingDocumentUnits.find(unit => unit === line.unit);
        lines.push({id, lot: line.lot, designation: line.designation, unitPrice: line.unitPrice, ...(unit ? {unit} : {})});
      }
      return {currency, lines, ...(scopedProjectId ? {projectId: scopedProjectId} : {})};
    }
    if (offset + orderVersionPageSize >= total) return null;
  }
  throw invalid();
}
