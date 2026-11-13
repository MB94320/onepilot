import {p6MeasuredNumber} from '../p6-ui/formatters.ts';

export const financePeriodMeasuredFields=[
 'baseline_budget','production_amount','actual_cost','purchase_amount','expense_amount',
 'forecast_production_amount','forecast_cost_amount','invoiced_amount','collected_amount','forecast_invoice_amount',
] as const;

export type FinancePeriodMeasuredField=typeof financePeriodMeasuredFields[number];

/** Keep an absent historical measure visibly absent when a period is opened for editing. */
export function financeMeasuredDraftValue(value:unknown){
 const measured=p6MeasuredNumber(value);
 return measured===null?'':String(measured);
}

type Draft = Partial<Record<FinancePeriodMeasuredField, unknown>>;

/** An edit submits only changed amounts. Clearing a recorded, non-nullable
 * measure requires an explicit replacement, including an intentional zero. */
export function financeMeasuredDraftPatch(values: Draft, original?: Draft) {
 const patch: Partial<Record<FinancePeriodMeasuredField, number>> = {};
 let invalid = false;
 for (const field of financePeriodMeasuredFields) {
  const raw = values[field];
  const measured = p6MeasuredNumber(raw);
  const previous = p6MeasuredNumber(original?.[field]);
  if (original && raw === original[field]) continue;
  if (measured === null) {
   if (previous !== null || (raw != null && String(raw).trim() !== '')) invalid = true;
   continue;
  }
  if (!original || measured !== previous) patch[field] = measured;
 }
 return { patch, invalid };
}
