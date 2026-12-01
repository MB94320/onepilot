import {billingDraftPdfConfig} from './billingDraftPdf.ts';
import {readSavedBillingDraft, type BillingDraftReceipt} from './billingDraftRead.ts';
import {evaluateBillingDocumentDraft} from './billingDocumentDraft.ts';

export function billingIssuedBlPdfConfig(raw: unknown, organizationId: string, receipt: BillingDraftReceipt,
  reference: string, language: 'FR' | 'EN') {
  const snapshot = raw as {reference?: unknown; issuedAt?: unknown; customerName?: unknown;
    lines: {projectCode?: string; orderReference?: string; totalCents?: unknown}[]};
  const draft = readSavedBillingDraft(raw, receipt.id, 'bl');
  if (draft.version !== receipt.version || snapshot.reference !== reference || !/^BL-\d{4}-\d{3}$/.test(reference)
    || typeof snapshot.issuedAt !== 'string' || !Number.isFinite(Date.parse(snapshot.issuedAt))
    || typeof snapshot.customerName !== 'string' || !snapshot.customerName.trim()) {
    throw Error('BILLING_ISSUE_SNAPSHOT_INVALID');
  }
  const value = evaluateBillingDocumentDraft({organizationId, ...draft}, {
    orders: draft.lines.flatMap(line => line.orderId
      ? [{id:line.orderId, organizationId, clientId:draft.clientId, currency:draft.currency}] : []),
    orderLines: draft.lines.flatMap(line => line.orderId && line.orderLineId
      ? [{id:line.orderLineId, organizationId, orderId:line.orderId}] : []),
  });
  if (!value.ok || value.lines.some((line,index) => snapshot.lines[index].totalCents !== line.totalCents)) {
    throw Error('BILLING_ISSUE_TOTAL_MISMATCH');
  }
  const orderReferences = new Map<string,string>();
  const lineProjectReferences = new Map<number,string>();
  const byLot = new Map<string,{orderId: string; lot: string; cents: number}>();
  for (const [index,line] of value.lines.entries()) {
    const source = snapshot.lines[index];
    if (typeof source.projectCode === 'string') lineProjectReferences.set(line.lineNumber,source.projectCode);
    if (!line.orderId) continue;
    if (typeof source.orderReference === 'string') orderReferences.set(line.orderId,source.orderReference);
    if (!line.lotLabel) continue;
    const key = JSON.stringify([line.orderId,line.lotLabel]);
    const old = byLot.get(key);
    byLot.set(key,{orderId:line.orderId,lot:line.lotLabel,cents:(old?.cents ?? 0)+line.totalCents});
  }
  const config = billingDraftPdfConfig({
    kind: 'bl', language, client: snapshot.customerName, customerReference: draft.customerReference ?? '',
    periodStart: draft.periodStart, periodEnd: draft.periodEnd, orderReferences, lineProjectReferences, byLot, value,
  });
  const french = language === 'FR';
  const date = new Intl.DateTimeFormat(french ? 'fr-FR' : 'en-GB',{dateStyle:'medium',timeZone:'UTC'})
    .format(new Date(snapshot.issuedAt));
  return {
    ...config,
    title: french ? 'Bon de livraison' : 'Delivery note',
    subtitle: reference,
    context: french ? 'Document émis. Le visa, la signature et l’acceptation font l’objet de preuves distinctes.'
      : 'Issued document. Approval, signature and acceptance require separate evidence.',
    filters: {...config.filters,[french ? 'Date d’émission (UTC)' : 'Issue date (UTC)']:date},
    tables: config.tables.map(table => ({...table,title:table.title.replace(/^(BROUILLON|DRAFT) - /, '')})),
  };
}
