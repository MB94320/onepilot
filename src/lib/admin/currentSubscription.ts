import {formatP6Currency, formatP6Date, formatP6DateTime, p6MeasuredNumber} from '../p6-ui/formatters.ts';

import {accountSubscriptionReceipt} from "../subscription/accountSubscriptionConfirmation.ts";

type SubscriptionRow = Readonly<Record<string, unknown>>;

export function confirmedAdminPlanChange(value:unknown,expected:{tenantId:string;previousId:string;cycle:string}) {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const response=value as SubscriptionRow;
  if(response.ok!==true||response.verified!==true||response.action!=="change_plan"||
    response.tenantId!==expected.tenantId||response.targetId!==expected.previousId)return false;
  const receipt=accountSubscriptionReceipt(response.result,"CHANGE_PLAN",expected.previousId);
  return receipt?.billingCycle===expected.cycle;
}

function sameOrganization(row: SubscriptionRow, source: SubscriptionRow) {
  return typeof row.organization_id === 'string' && row.organization_id !== '' &&
    source.organization_id === row.organization_id;
}

function uniqueSource(sources: readonly SubscriptionRow[]) {
  return sources.length === 1 ? sources[0] : undefined;
}

export function currentSubscriptionLicense(row: SubscriptionRow, licenses: readonly SubscriptionRow[]) {
  const sources = licenses.filter(source => sameOrganization(row, source));
  const exact = sources.filter(source => typeof row.id === 'string' && source.subscription_id === row.id);
  // The technical view used for the prepared catalogue has no subscription ID.
  return exact.length
    ? uniqueSource(exact)
    : uniqueSource(sources.filter(source => source.subscription_id == null && source.id === row.organization_id));
}

export function currentSubscriptionGuarantee(row: SubscriptionRow, guarantees: readonly SubscriptionRow[]) {
  return uniqueSource(guarantees.filter(source => sameOrganization(row, source) &&
    typeof row.id === 'string' && source.subscription_id === row.id));
}

export function currentSubscriptionPrice(amount: unknown, currency: unknown, cycle: 'monthly'|'annual'|'manual', locale: 'fr'|'en') {
  const value = p6MeasuredNumber(amount);
  if (value === null || value < 0 || typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency) || cycle === 'manual') return null;
  const precision = cycle === 'monthly' || !Number.isInteger(value) ? 2 : 0;
  const price = formatP6Currency(value, {currency, locale, precision});
  return price + (locale === 'en' ? (cycle === 'monthly' ? ' / month' : ' / year') : (cycle === 'monthly' ? ' / mois' : ' / an'));
}

export function currentSubscriptionDate(value: unknown, locale: 'fr'|'en', fallback: string) {
  return formatP6Date(typeof value === 'string' ? value : null, {locale, fallback});
}

export function currentSubscriptionManualWindow(row: SubscriptionRow, locale: 'fr'|'en', fallback: string) {
  if (row.billing_cycle !== 'manual') return null;
  const format = (value: unknown) => formatP6DateTime(typeof value === 'string' ? value : null, {locale, timeZone:'UTC', fallback});
  return {startsAt: format(row.starts_at), endsAt: format(row.ends_at)};
}
