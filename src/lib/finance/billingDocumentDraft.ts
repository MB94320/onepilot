import {readDecimal, roundDecimalRatio} from '../business/decimal.ts';
import {moneyCurrency} from '../business/money.ts';

export const billingDocumentUnits = ['hour', 'day', 'unit', 'fixed', 'percent'] as const;
export type BillingDocumentUnit = typeof billingDocumentUnits[number];

export type BillingDocumentDraft = {
  organizationId: string;
  clientId: string;
  currency: string;
  issuerEntityId?: string;
  lines: readonly BillingDocumentLineDraft[];
};

export type BillingDocumentLineDraft = {
  description: string;
  quantity: string;
  unit: BillingDocumentUnit;
  unitPriceExcludingTax: string;
  projectId?: string;
  orderId?: string;
  orderLineId?: string;
  lotId?: string;
  lotLabel?: string;
  deliverableId?: string;
};

export type BillingDocumentDraftSources = {
  orders?: readonly {id: string; organizationId: string; clientId: string; currency: string | null; issuerEntityId?: string}[];
  orderLines?: readonly {id: string; organizationId: string; orderId: string}[];
  lots?: readonly {id: string; organizationId: string; orderId: string}[];
};

type IssueCode =
  | 'INVALID_SCOPE' | 'UNSUPPORTED_CURRENCY' | 'NO_LINES' | 'TOO_MANY_LINES'
  | 'DESCRIPTION_REQUIRED' | 'INVALID_QUANTITY' | 'INVALID_UNIT' | 'INVALID_UNIT_PRICE'
  | 'ORDER_REQUIRED_FOR_REFERENCE' | 'ORDER_UNAVAILABLE' | 'ORDER_SCOPE_MISMATCH'
  | 'ORDER_LINE_MISMATCH' | 'LOT_MISMATCH' | 'TOTAL_OUT_OF_RANGE';

type Issue = {lineNumber?: number; code: IssueCode};
type ValuedLine = BillingDocumentLineDraft & {lineNumber: number; totalCents: number};
type Subtotal = {id: string | null; totalCents: number};
type DraftValuation =
  | {ok: false; issues: Issue[]}
  | {ok: true; currency: string; lines: ValuedLine[]; totalCents: number; byOrder: Subtotal[]; byLot: (Subtotal & {orderId: string | null})[]};

const zeros = BigInt(0);
const million = BigInt(1_000_000);
const hundred = BigInt(100);
const maxCents = BigInt(Number.MAX_SAFE_INTEGER);
const maxLines = 200;

/** Parses a non-negative decimal without floating-point, exponent, or grouping. */
function scaledDecimal(value: string) {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d{1,12}(?:\.\d{1,6})?$/.test(normalized)) return null;
  const parsed = readDecimal(normalized);
  return parsed && parsed.coefficient * BigInt(10) ** BigInt(6 - parsed.scale);
}

/** Rounding is per invoicable line, to the nearest cent, ties upwards. */
function lineCents(quantity: bigint, price: bigint, unit: BillingDocumentUnit) {
  const divisor = million * million * (unit === 'percent' ? hundred : BigInt(1));
  return roundDecimalRatio(quantity * price * hundred, divisor, 'HALF_UP');
}

function currencySupportsCents(currency: string) {
  return moneyCurrency(currency) !== null
    && new Intl.NumberFormat('en', {style: 'currency', currency}).resolvedOptions().maximumFractionDigits === 2;
}

export function evaluateBillingDocumentDraft(draft: BillingDocumentDraft, sources: BillingDocumentDraftSources = {}): DraftValuation {
  const issues: Issue[] = [];
  if (!draft.organizationId || !draft.clientId) issues.push({code: 'INVALID_SCOPE'});
  if (!currencySupportsCents(draft.currency)) issues.push({code: 'UNSUPPORTED_CURRENCY'});
  if (!draft.lines.length) issues.push({code: 'NO_LINES'});
  if (draft.lines.length > maxLines) issues.push({code: 'TOO_MANY_LINES'});
  if (issues.length) return {ok: false, issues};

  const orders = new Map(sources.orders?.map(source => [source.id, source]));
  const orderLines = new Map(sources.orderLines?.map(source => [source.id, source]));
  const lots = new Map(sources.lots?.map(source => [source.id, source]));
  const byOrder = new Map<string | null, bigint>();
  const byLot = new Map<string | null, Map<string | null, bigint>>();
  const lines: ValuedLine[] = [];
  let total = zeros;

  for (const [index, line] of draft.lines.entries()) {
    const lineNumber = index + 1;
    const invalid = (code: IssueCode) => issues.push({lineNumber, code});
    const previousIssueCount = issues.length;
    const orderId = line.orderId || null;
    const lotId = line.lotId || null;
    const quantity = scaledDecimal(line.quantity);
    const price = scaledDecimal(line.unitPriceExcludingTax);
    const description = line.description.trim();
    if (!description || description.length > 2000) invalid('DESCRIPTION_REQUIRED');
    if (!billingDocumentUnits.includes(line.unit)) invalid('INVALID_UNIT');
    if (quantity === null || quantity <= zeros || line.unit === 'percent' && quantity > hundred * million) invalid('INVALID_QUANTITY');
    if (price === null) invalid('INVALID_UNIT_PRICE');

    if (!orderId && (line.orderLineId || lotId)) invalid('ORDER_REQUIRED_FOR_REFERENCE');
    if (orderId) {
      const order = orders.get(orderId);
      if (!order) invalid('ORDER_UNAVAILABLE');
      else if (order.organizationId !== draft.organizationId || order.clientId !== draft.clientId
        || order.currency !== draft.currency || order.issuerEntityId !== draft.issuerEntityId) invalid('ORDER_SCOPE_MISMATCH');

      const reference = line.orderLineId ? orderLines.get(line.orderLineId) : undefined;
      if (line.orderLineId && (reference?.organizationId !== draft.organizationId || reference.orderId !== orderId)) invalid('ORDER_LINE_MISMATCH');
      const lot = lotId ? lots.get(lotId) : undefined;
      if (lotId && (lot?.organizationId !== draft.organizationId || lot.orderId !== orderId)) invalid('LOT_MISMATCH');
    }

    if (issues.length !== previousIssueCount || quantity === null || price === null) continue;
    const cents = lineCents(quantity, price, line.unit);
    if (total + cents > maxCents) {
      invalid('TOTAL_OUT_OF_RANGE');
      continue;
    }
    total += cents;
    lines.push({...line, description, lineNumber, totalCents: Number(cents)});
    byOrder.set(orderId, (byOrder.get(orderId) ?? zeros) + cents);
    if (lotId) {
      let subtotals = byLot.get(orderId);
      if (!subtotals) {
        subtotals = new Map();
        byLot.set(orderId, subtotals);
      }
      subtotals.set(lotId, (subtotals.get(lotId) ?? zeros) + cents);
    }
  }

  return issues.length > 0 ? {ok: false, issues} : {
    ok: true, currency: draft.currency, lines, totalCents: Number(total),
    byOrder: [...byOrder].map(([id, cents]) => ({id, totalCents: Number(cents)})),
    byLot: [...byLot].flatMap(([orderId, subtotals]) => [...subtotals].map(([id, cents]) => ({orderId, id, totalCents: Number(cents)}))),
  };
}
