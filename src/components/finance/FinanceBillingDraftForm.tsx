'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { P6Button, P6CoverageNotice, P6SectionCard } from '@/components/p6/P6Primitives';
import { goldenInputClassName } from '@/components/golden/GoldenPage';
import { useP6SelectorLanguage } from '@/components/p6/p6SelectorLanguage';
import { createClient } from '@/lib/supabase/client';
import { formatP6Currency } from '@/lib/p6-ui/formatters';
import { billingDocumentUnits, evaluateBillingDocumentDraft, type BillingDocumentLineDraft } from '@/lib/finance/billingDocumentDraft';

type Row = BillingDocumentLineDraft & { key: number };
type Receipt = { id: string; version: number };
const blankLine = (key: number): Row => ({ key, description: '', quantity: '1', unit: 'unit', unitPriceExcludingTax: '' });
const validReceipt = (value: unknown): value is Receipt =>
  typeof value === 'object' && value !== null && 'id' in value && typeof value.id === 'string'
  && 'version' in value && typeof value.version === 'number' && Number.isSafeInteger(value.version) && value.version > 0;
const copy = {
  FR: { bl: 'Nouveau bon de livraison', bdf: 'Nouveau bon de facturation', close: 'Fermer le formulaire', customer: 'Client',
    select: 'Sélectionner un client', currency: 'Devise', start: 'Début de prestation', end: 'Fin de prestation',
    unavailable: 'Enregistrement indisponible sur cet environnement', preview: 'Préparer les lignes et vérifier le total HT',
    save: 'Enregistrer le brouillon', saved: 'Brouillon enregistré', refused: 'Enregistrement refusé ou indisponible',
    conflict: 'Version modifiée entre-temps. Rouvrez ce brouillon avant de le modifier.', add: 'Ajouter une ligne',
    duplicate: 'Dupliquer', remove: 'Retirer', reorder: 'Monter', description: 'Désignation', qty: 'Quantité',
    unit: 'Unité', price: 'Prix unitaire HT', lineTotal: 'Total ligne HT', total: 'Total HT',
    missing: 'Complétez ou corrigez les lignes pour afficher le total.', customersUnavailable: 'Registre des clients indisponible.',
    pct: 'Pour un pourcentage, le prix unitaire est la base contractuelle HT à laquelle ce pourcentage est appliqué.',
    units: ['Heure', 'Jour', 'Unité', 'Forfait', 'Pourcentage'] },
  EN: { bl: 'New delivery note', bdf: 'New billing request', close: 'Close form', customer: 'Customer',
    select: 'Select a customer', currency: 'Currency', start: 'Service start', end: 'Service end',
    unavailable: 'Saving is unavailable in this environment', preview: 'Prepare the lines and check the total excluding tax',
    save: 'Save draft', saved: 'Draft saved', refused: 'Saving refused or unavailable',
    conflict: 'The version changed. Reopen this draft before editing it.', add: 'Add line',
    duplicate: 'Duplicate', remove: 'Remove', reorder: 'Move up', description: 'Description', qty: 'Quantity',
    unit: 'Unit', price: 'Unit price excluding tax', lineTotal: 'Line total excluding tax', total: 'Total excluding tax',
    missing: 'Incomplete or invalid lines prevent the total from being calculated.', customersUnavailable: 'Customer register unavailable.',
    pct: 'For a percentage, the unit price is the contractual amount excluding tax to which the percentage applies.',
    units: ['Hour', 'Day', 'Unit', 'Fixed price', 'Percentage'] },
} as const;

export function FinanceBillingDraftForm({ organizationId, kind }: { organizationId: string; kind: 'bl' | 'bdf' }) {
  const language = useP6SelectorLanguage() === 'EN' ? 'EN' : 'FR';
  const labels = copy[language];
  const [open, setOpen] = useState(false);
  const title = labels[kind];
  if (!open) return <P6Button variant="primary" onClick={() => setOpen(true)}>{title}</P6Button>;
  return <FinanceBillingDraftEditor organizationId={organizationId} kind={kind} language={language} onClose={() => setOpen(false)} />;
}

function FinanceBillingDraftEditor({ organizationId, kind, language, onClose }: {
  organizationId: string; kind: 'bl' | 'bdf'; language: 'FR' | 'EN'; onClose: () => void;
}) {
  const labels = copy[language];
  const locale = language === 'EN' ? 'en' : 'fr';
  const [clientId, setClient] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const [periodStart, setStart] = useState('');
  const [periodEnd, setEnd] = useState('');
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rows, setRows] = useState<Row[]>([blankLine(1)]);
  const clients = useQuery({ queryKey: ['billing-draft-clients', organizationId], retry: false, gcTime: 0,
    queryFn: async () => {
      const result = await createClient().from('external_organizations').select('id,legal_name')
        .eq('organization_id', organizationId).contains('roles', ['client']).order('legal_name').order('id').limit(200);
      if (result.error) throw result.error;
      return result.data;
    },
  });
  const storage = useQuery({ queryKey: ['billing-draft-storage', organizationId], retry: false, gcTime: 0,
    queryFn: async () => {
      const result = await createClient().from('finance_billing_document_drafts' as never).select('id').eq('organization_id' as never, organizationId).limit(0);
      if (result.error) throw result.error;
      return true;
    },
  });
  const lines = rows.map(({ key, ...line }) => { void key; return line; });
  const value = evaluateBillingDocumentDraft({ organizationId, clientId, currency, lines });
  const periodValid = (!periodStart && !periodEnd) || Boolean(periodStart && periodEnd && periodEnd >= periodStart);
  const payload = { kind, clientId, currency, periodStart, periodEnd, lines };
  const snapshot = JSON.stringify(payload);
  const money = (cents: number) => formatP6Currency(cents / 100, { locale, currency, precision: 2 });
  const update = (key: number, patch: Partial<BillingDocumentLineDraft>) =>
    setRows(current => current.map(item => item.key === key ? { ...item, ...patch } : item));
  const insert = (row?: Row) => setRows(current => {
    const key = Math.max(...current.map(item => item.key)) + 1;
    return current.length >= 200 ? current : [...current, row ? { ...row, key } : blankLine(key)];
  });
  const moveUp = (index: number) => setRows(current => {
    if (index < 1) return current;
    const next = [...current];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    return next;
  });

  async function saveDraft() {
    if (busy || !value.ok || !periodValid || !storage.data || snapshot === savedSnapshot) return;
    setBusy(true);
    setError('');
    try {
      const result = await createClient().rpc('p6one_billing_document_draft_save' as never, {
        p_tenant: organizationId, p_id: receipt?.id ?? null,
        p_expected_version: receipt?.version ?? null, p_draft: payload,
      } as never);
      if (result.error?.code === 'PT409') setError(labels.conflict);
      else if (result.error || !validReceipt(result.data)) setError(labels.refused);
      else {
        setReceipt(result.data);
        setSavedSnapshot(snapshot);
      }
    } catch { setError(labels.refused); }
    finally { setBusy(false); }
  }

  return <P6SectionCard title={labels[kind]}>
    <form onSubmit={event => {event.preventDefault(); void saveDraft();}} className="space-y-4">
      <fieldset disabled={busy} className="space-y-3">
        <p className="text-sm">{labels.preview}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">{labels.customer}<select className={goldenInputClassName} value={clientId} onChange={event => setClient(event.target.value)} disabled={Boolean(receipt)}>
            <option value="">{labels.select}</option>{clients.data?.map(row => <option key={row.id} value={row.id}>{row.legal_name}</option>)}
          </select></label>
          <label className="text-sm">{labels.currency}<input className={goldenInputClassName} value={currency} maxLength={3} onChange={event => setCurrency(event.target.value.toUpperCase())} readOnly={Boolean(receipt)} /></label>
          <label className="text-sm">{labels.start}<input className={goldenInputClassName} type="date" value={periodStart} onChange={event => setStart(event.target.value)} /></label>
          <label className="text-sm">{labels.end}<input className={goldenInputClassName} type="date" min={periodStart || undefined} value={periodEnd} onChange={event => setEnd(event.target.value)} /></label>
        </div>
        {clients.isError && <p role="status">{labels.customersUnavailable}</p>}
        <ol className="space-y-3">{rows.map((row, index) => <li key={row.key} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <label>{index + 1}. {labels.description}<input className={goldenInputClassName} value={row.description} maxLength={500} onChange={event => update(row.key, {description: event.target.value})} /></label>
            <label>{labels.qty}<input className={goldenInputClassName} inputMode="decimal" value={row.quantity} onChange={event => update(row.key, {quantity: event.target.value})} /></label>
            <label>{labels.unit}<select className={goldenInputClassName} value={row.unit} onChange={event => update(row.key, {unit: event.target.value as Row['unit']})}>
              {billingDocumentUnits.map((unit, unitIndex) => <option key={unit} value={unit}>{labels.units[unitIndex]}</option>)}
            </select></label>
            <label>{labels.price}<input className={goldenInputClassName} inputMode="decimal" value={row.unitPriceExcludingTax} onChange={event => update(row.key, {unitPriceExcludingTax: event.target.value})} /></label>
            <div className="text-sm">{labels.lineTotal}<p>{value.ok ? money(value.lines[index].totalCents) : '—'}</p></div>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <P6Button type="button" onClick={() => insert(row)} disabled={rows.length >= 200}>{labels.duplicate}</P6Button>
            <P6Button type="button" onClick={() => moveUp(index)} disabled={index === 0}>{labels.reorder}</P6Button>
            <P6Button type="button" onClick={() => setRows(current => current.filter(line => line.key !== row.key))} disabled={rows.length < 2}>{labels.remove}</P6Button>
          </div>
        </li>)}</ol>
        <P6Button type="button" onClick={() => insert()} disabled={rows.length >= 200}>{labels.add}</P6Button>
        <p className="text-xs">{labels.pct}</p>
        <p aria-live="polite" className="text-sm font-semibold">{labels.total} · {value.ok ? money(value.totalCents) : '—'}</p>
        {!value.ok && <p className="text-xs">{labels.missing}</p>}
      </fieldset>
      {storage.isError && <P6CoverageNotice title={labels.unavailable}>{labels.preview}</P6CoverageNotice>}
      {receipt && snapshot === savedSnapshot && <p role="status">{labels.saved}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <P6Button variant="primary" type="submit" disabled={!storage.data || !value.ok || !periodValid || busy || snapshot === savedSnapshot}>{labels.save}</P6Button>
        <P6Button variant="secondary" type="button" onClick={onClose} disabled={busy}>{labels.close}</P6Button>
      </div>
    </form>
  </P6SectionCard>;
}
