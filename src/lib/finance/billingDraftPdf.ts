import type {OnepilotPdfConfig} from '../projects/onepilotPdf';
import {formatP6Date} from '../p6-ui/formatters.ts';
import {decimalString} from '../business/decimal.ts';
import {formatConvertedMoney} from '../business/money.ts';
import {billingDocumentUnits, type evaluateBillingDocumentDraft} from './billingDocumentDraft.ts';
import type {BillingDraftKind} from './billingDraftRead.ts';

type Valuation = Extract<ReturnType<typeof evaluateBillingDocumentDraft>, {ok: true}>;
type Copy = {
  title: Record<BillingDraftKind, string>;
  draft: string; notice: string; customer: string; currency: string; reference: string; periodStart: string; periodEnd: string;
  total: string; lines: string; columns: string[]; units: string[]; unlinked: string; emptyLot: string;
  subtotal: string; subtotalColumns: string[]; orders: string; lots: string;
  unknownProject: string;
};

const copy: Record<'FR' | 'EN', Copy> = {
  FR: {
    title: {bl: 'Bon de livraison', bdf: 'Bon de facturation'},
    draft: 'BROUILLON', notice: 'Brouillon de préparation. Sans émission, visa, signature, transmission ni acceptation.',
    customer: 'Client', currency: 'Devise', reference: 'Référence client', periodStart: 'Début de prestation', periodEnd: 'Fin de prestation',
    total: 'Total HT', lines: 'Lignes de prestations',
    columns: ['Ligne', 'Projet', 'Commande', 'Lot', 'Désignation', 'Quantité', 'Unité', 'Prix unitaire HT', 'Total ligne HT'],
    units: ['Heure', 'Jour', 'Unité', 'Forfait', '%'], unlinked: 'Sans commande', emptyLot: 'Sans lot',
    subtotal: 'Sous-totaux HT', subtotalColumns: ['Périmètre', 'Commande', 'Lot', 'Total HT'], orders: 'Commande', lots: 'Lot',
    unknownProject: 'Non confirmé',
  },
  EN: {
    title: {bl: 'Delivery note', bdf: 'Billing request'},
    draft: 'DRAFT', notice: 'Working draft. No issuance, approval, signature, transmission or acceptance.',
    customer: 'Customer', currency: 'Currency', reference: 'Customer reference', periodStart: 'Service start', periodEnd: 'Service end',
    total: 'Total excluding tax', lines: 'Service lines',
    columns: ['Line', 'Project', 'Order', 'Lot', 'Description', 'Quantity', 'Unit', 'Unit price excl. tax', 'Line total excl. tax'],
    units: ['Hour', 'Day', 'Unit', 'Fixed price', '%'], unlinked: 'No order', emptyLot: 'No lot',
    subtotal: 'Subtotals excluding tax', subtotalColumns: ['Scope', 'Order', 'Lot', 'Total excl. tax'], orders: 'Order', lots: 'Lot',
    unknownProject: 'Unconfirmed',
  },
};

export function formatBillingDraftCents(cents: number, currency: string, language: 'FR' | 'EN') {
  return formatConvertedMoney({total_amount: decimalString(BigInt(cents), 2), currency, status: 'COMPLETE'}, language === 'FR' ? 'fr-FR' : 'en-GB');
}

export function billingDraftPdfConfig(input: {
  kind: BillingDraftKind; language: 'FR' | 'EN'; client: string; customerReference: string; periodStart: string; periodEnd: string;
  orderReferences: ReadonlyMap<string, string>; value: Valuation;
  projectReferences?: ReadonlyMap<string, string>;
  lineProjectReferences?: ReadonlyMap<number, string>;
  byLot: ReadonlyMap<string, {orderId: string; lot: string; cents: number}>;
}): OnepilotPdfConfig {
  const {kind, language, value, orderReferences, byLot} = input;
  const labels = copy[language];
  const locale = language === 'FR' ? 'fr' : 'en';
  const date = (value: string) => value ? formatP6Date(value, {locale}) : '';
  const money = (cents: number) => formatBillingDraftCents(cents, value.currency, language);
  const decimal = (amount: string) => amount.trim().replace(/[.,]/, language === 'FR' ? ',' : '.');
  function orderName(id?: string | null) {
    if (!id) return labels.unlinked;
    const reference = orderReferences.get(id);
    if (!reference) throw Error('BILLING_DRAFT_PDF_ORDER_REFERENCE_UNAVAILABLE');
    return reference;
  }

  const projectName = (line: Valuation['lines'][number]) => input.lineProjectReferences?.get(line.lineNumber)
    ?? (line.orderId ? input.projectReferences?.get(line.orderId) : undefined) ?? labels.unknownProject;
  return {
    brand: 'p6one', language: locale, compactTables: true,
    title: `${labels.title[kind]} - ${labels.draft}`,
    subtitle: labels.draft,
    context: labels.notice,
    filters: {
      [labels.customer]: input.client, [labels.currency]: value.currency,
      [labels.reference]: input.customerReference, [labels.periodStart]: date(input.periodStart), [labels.periodEnd]: date(input.periodEnd),
    },
    kpis: [{label: labels.total, value: money(value.totalCents)}],
    tables: [{
      title: `${labels.draft} - ${labels.lines}`, columns: labels.columns,
      columnWeights: [0.52, 1.12, 1.09, 1.02, 2.23, 0.74, 0.77, 1.14, 1.17],
      rows: value.lines.map(line => [
        line.lineNumber, projectName(line), orderName(line.orderId), line.lotLabel || labels.emptyLot, line.description,
        decimal(line.quantity), labels.units[billingDocumentUnits.indexOf(line.unit)],
        decimal(line.unitPriceExcludingTax), money(line.totalCents),
      ]),
    }, ...(value.byOrder.some(item => item.id) || byLot.size ? [{
      title: `${labels.draft} - ${labels.subtotal}`,
      columns: labels.subtotalColumns,
      rows: [
        ...value.byOrder.map(item => [labels.orders, orderName(item.id), '', money(item.totalCents)]),
        ...[...byLot.values()].map(item => [labels.lots, orderName(item.orderId), item.lot, money(item.cents)]),
      ],
    }] : [])],
  };
}
