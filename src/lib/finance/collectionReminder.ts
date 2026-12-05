import {dateDay} from '../business/calendar.ts';
import {formatP6Currency, formatP6Date} from '../p6-ui/formatters.ts';
import {financeCollectionCurrencyCode} from './collectionCurrencyCoverage.ts';

export type FinanceCollectionReminderSource = Readonly<{
  invoiceReference: string | null | undefined;
  dueDate: string | null;
  outstanding: number | null;
  currency: string | null;
  collectionStatus: string | null | undefined;
  forecastCollectionDate: string | null | undefined;
  needsReconciliation: boolean;
}>;

type Language = 'FR' | 'EN';
export type FinanceCollectionReminderKind = 'payment-reminder' | 'payment-follow-up';

type FinanceCollectionReminderDraft = Readonly<{
  kind: FinanceCollectionReminderKind;
  title: string;
  subject: string;
  message: string;
}>;

function reminderDay(value: string | null | undefined) {
  if (!value) return null;
  try { dateDay(value); return value; } catch { return null; }
}

/** Render the current, authorized receivable only. Forecast dates describe a
 * promise solely when the collection workflow records one. */
export function financeCollectionReminderDrafts(source: FinanceCollectionReminderSource, language: Language): readonly FinanceCollectionReminderDraft[] {
  const reference = source.invoiceReference?.trim();
  const due = reminderDay(source.dueDate);
  const denomination = financeCollectionCurrencyCode(source.currency);
  const status = source.collectionStatus?.trim().toLowerCase();
  const cents = source.outstanding === null ? 0 : Math.round(source.outstanding * 100);
  if (!reference || /[\r\n]/.test(reference) || !due || !denomination || source.outstanding === null
    || !Number.isSafeInteger(cents) || cents <= 0
    || source.needsReconciliation || status === 'disputed' || status === 'written_off' || status === 'collected') return [];

  const english = language === 'EN';
  const locale = english ? 'en' : 'fr';
  const dueDate = formatP6Date(due, {locale});
  const outstanding = formatP6Currency(source.outstanding, {locale, currency: denomination, precision: 2});
  const promisedDay = status === 'promise_received' ? reminderDay(source.forecastCollectionDate) : null;
  const promisedDate = promisedDay ? formatP6Date(promisedDay, {locale}) : null;
  const invoice = english ? `Invoice ${reference}. Due date ${dueDate}. Outstanding balance ${outstanding}.`
    : `Facture ${reference}. Échéance au ${dueDate}. Solde restant dû de ${outstanding}.`;
  const promise = promisedDate ? (english ? `The recorded payment commitment is for ${promisedDate}.`
    : `La date de règlement convenue est le ${promisedDate}.`) : null;
  const greeting = english ? 'Hello,' : 'Bonjour,';
  const closing = english ? 'Kind regards,' : 'Cordialement,';
  const message = (request: string) => [greeting, invoice, promise, request, closing].filter(Boolean).join('\n\n');

  return [
    {
      kind: 'payment-reminder',
      title: english ? 'Payment reminder' : 'Rappel de paiement',
      subject: english ? `Payment reminder for invoice ${reference}` : `Rappel de paiement pour la facture ${reference}`,
      message: message(english ? 'Please let us know if this payment has already been made.'
        : 'Merci de nous indiquer si ce règlement a déjà été effectué.'),
    },
    {
      kind: 'payment-follow-up',
      title: english ? 'Payment follow-up' : 'Suivi de règlement',
      subject: english ? `Payment follow-up for invoice ${reference}` : `Suivi de règlement de la facture ${reference}`,
      message: message(promisedDate
        ? (english ? 'Please confirm whether you can keep the agreed payment date.' : 'Merci de confirmer si la date de règlement convenue peut être tenue.')
        : (english ? 'Please let us know when you expect to pay, or tell us if anything is holding up payment.'
          : 'Merci de nous indiquer la date de règlement prévue ou de nous signaler un éventuel point de blocage.')),
    },
  ];
}
