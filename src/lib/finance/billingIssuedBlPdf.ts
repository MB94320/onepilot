import {billingDraftPdfConfig} from './billingDraftPdf.ts';
import {readSavedBillingDraft, type BillingDraftKind, type BillingDraftReceipt} from './billingDraftRead.ts';
import {evaluateBillingDocumentDraft} from './billingDocumentDraft.ts';
import {billingBdfReference, billingBlReference, readBillingBdfAllocations} from './billingBlAcceptance.ts';

function billingIssuedPdfConfig(raw: unknown, organizationId: string, receipt: BillingDraftReceipt,
  reference: string, language: 'FR' | 'EN', kind: BillingDraftKind) {
  const snapshot = raw as {reference?: unknown; issuedAt?: unknown; customerName?: unknown; blAllocations?: unknown; billingPurpose?:unknown;
    lines: {projectCode?: string; orderReference?: string; totalCents?: unknown}[]};
  const draft = readSavedBillingDraft(raw, receipt.id, kind);
  const referenceValid = (kind === 'bdf' ? billingBdfReference(reference) : billingBlReference(reference)) === reference;
  if (draft.version !== receipt.version || snapshot.reference !== reference || !referenceValid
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
    kind, language, client: snapshot.customerName, customerReference: draft.customerReference ?? '',
    periodStart: draft.periodStart, periodEnd: draft.periodEnd, orderReferences, lineProjectReferences, byLot, value,
  });
  const french = language === 'FR';
  const date = new Intl.DateTimeFormat(french ? 'fr-FR' : 'en-GB',{dateStyle:'medium',timeZone:'UTC'})
    .format(new Date(snapshot.issuedAt));
  const tables = config.tables.map(table => ({...table,title:table.title.replace(/^(BROUILLON|DRAFT) - /, '')}));
  const advance=kind==='bdf'&&snapshot.billingPurpose==='contractual_advance';
  if(advance&&(!Array.isArray(snapshot.blAllocations)||snapshot.blAllocations.length>0||!draft.periodStart||!draft.periodEnd||
    !draft.lines.every(line=>line.orderId&&line.orderLineId)))throw Error('BILLING_ISSUE_SNAPSHOT_INVALID');
  if (kind === 'bdf'&&!advance) {
    const allocations = readBillingBdfAllocations(snapshot.blAllocations, draft.lines.length);
    tables.push({
      title: french ? 'Bons de livraison sources' : 'Source delivery notes',
      columns: french ? ['Ligne BdF', 'Bon de livraison', 'Ligne BL'] : ['Request line', 'Delivery note', 'Delivery line'],
      rows: allocations.map((allocation, index) => [index + 1, allocation.blReference, allocation.blLineNumber]),
    });
  }
  return {
    ...config,
    title: kind === 'bl' ? (french ? 'Bon de livraison' : 'Delivery note') : advance ? (french ? 'Bon de facturation d’acompte' : 'Deposit billing request') : (french ? 'Bon de facturation' : 'Billing request'),
    subtitle: reference,
    generatedAt: snapshot.issuedAt,
    context: kind === 'bl' ? (french ? 'Document émis. Le visa, la signature et l’acceptation font l’objet de preuves distinctes.'
      : 'Issued document. Approval, signature and acceptance require separate evidence.')
      : advance ? (french ? 'Acompte sur commande publiée pour une prestation future.' : 'Deposit against a published order for future service.')
      : (french ? 'Bon de facturation émis sur des BL acceptés.' : 'Billing request issued against accepted delivery notes.'),
    filters: {...config.filters,[french ? 'Date d’émission (UTC)' : 'Issue date (UTC)']:date},
    tables,
  };
}

export function billingIssuedBlPdfConfig(raw: unknown, organizationId: string, receipt: BillingDraftReceipt,
  reference: string, language: 'FR' | 'EN') {
  return billingIssuedPdfConfig(raw, organizationId, receipt, reference, language, 'bl');
}

export function billingIssuedBdfPdfConfig(raw: unknown, organizationId: string, receipt: BillingDraftReceipt,
  reference: string, language: 'FR' | 'EN') {
  return billingIssuedPdfConfig(raw, organizationId, receipt, reference, language, 'bdf');
}
