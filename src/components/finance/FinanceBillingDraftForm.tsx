'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useQueries, useQuery } from '@tanstack/react-query';
import { P6Button, P6CoverageNotice, P6SectionCard } from '@/components/p6/P6Primitives';
import { goldenInputClassName } from '@/components/golden/GoldenPage';
import { p6Typography } from '@/lib/p6-ui/typography';
import FinanceBillingIssueAction, {useFinanceBillingIssueState} from '@/components/finance/FinanceBillingIssueAction';
import {FinanceBillingBlAvailabilityLookup} from '@/components/finance/FinanceBillingBlReceipt';
import OnepilotPdfButton from '@/components/projects/OnepilotPdfButton';
import { billingDraftPdfConfig, formatBillingDraftCents } from '@/lib/finance/billingDraftPdf';
import { useP6SelectorLanguage } from '@/components/p6/p6SelectorLanguage';
import { useWorkspaceQuery } from '@/components/p6/useWorkspaceQuery';
import { commerceRecordId } from '@/lib/business/commerceContinuity';
import { resourcePagedCollection } from '@/lib/hr/resourcePagedCollection';
import { billingContractLinePrefill, billingDraftHeaderProjectId, billingDraftReceipt, billingDraftStorageCapability, readBillingPublishedOrder, readSavedBillingDraft, type BillingDraftKind, type BillingDraftReceipt, type SavedBillingDraft } from '@/lib/finance/billingDraftRead';
import { financeProjectHref } from '@/lib/business/financePeriods';
import { createClient } from '@/lib/supabase/client';
import { billingDocumentUnits, evaluateBillingDocumentDraft, type BillingDocumentLineDraft } from '@/lib/finance/billingDocumentDraft';

type Row = Omit<BillingDocumentLineDraft, 'projectId'> & { key: number; projectId?: string | null };
type ProjectChoice = {id: string; code: string; name: string};
type OrderChoice = {id: string; reference: string; title: string};
const workspaceDefaults = {finance_bl_draft: '', finance_bdf_draft: ''};
const draftGetRpc = 'p6one_billing_document_draft_get';
const probeId = '00000000-0000-0000-0000-000000000000';

function fetchBillingDraft(organizationId: string, id: string, signal: AbortSignal) {
  return createClient().rpc(draftGetRpc as never, {p_tenant: organizationId, p_id: id} as never).abortSignal(signal);
}
const blankLine = (key: number): Row => ({ key, description: '', quantity: '1', unit: 'unit', unitPriceExcludingTax: '' });

const copy = {
  FR: { bl: 'Nouveau bon de livraison', bdf: 'Nouveau bon de facturation', close: 'Fermer le formulaire', customer: 'Client',
    resume: 'Reprendre un brouillon', draftId: 'Identifiant du brouillon',
    previewDraft: 'Aperçu du document',
    loading: 'Lecture du brouillon…', loadRefused: 'Ce brouillon est introuvable ou inaccessible.',
    orders: 'Commande', noOrder: 'Sans commande', lot: 'Lot', allLots: 'Sans lot', orderLine: 'Ligne contractuelle',
    subtotal: 'Sous-totaux HT', byOrder: 'Par commande', byLot: 'Par lot',
    orderSearch: 'Rechercher une commande', noMatches: 'Aucune commande ne correspond à la recherche.', lineNumber: 'Ligne',
    project: 'Projet de la ligne', noProject: 'Sans projet', projectLoading: 'Lecture des projets…',
    projectLegacy: 'Cet environnement accepte le projet de commande au niveau du document. La sélection autonome par ligne est indisponible.',
    projectUnavailable: 'Projet indisponible pour ce client et cette devise.',
    projectsUnavailable: 'La liste des projets autorisés est indisponible.',
    projectOrderMismatch: 'Le projet sélectionné ne correspond pas à la commande de cette ligne.',
    projectContractUnavailable: 'La version de stockage des projets par ligne a changé. Rechargez la page avant d’enregistrer.',
    prefillContract: 'Préremplir depuis la commande',
    noOrderLine: 'Sans ligne contractuelle', ordersUnavailable: 'Registre des commandes indisponible ou à accès restreint.',
    orderUnavailable: 'Commande ou version publiée indisponible dans cette devise.', loadingOrder: 'Lecture de la commande…',
    missingOrderReference: 'Le lot ou la ligne enregistrée ne figure plus dans la version publiée.',
    clientRef: 'Référence client', notes: 'Observations', restricted: 'Enregistrement à accès restreint.',
    select: 'Sélectionner un client', currency: 'Devise', start: 'Début de prestation', end: 'Fin de prestation',
    unavailable: 'Enregistrement indisponible sur cet environnement', preview: 'Préparer les lignes et vérifier le total HT',
    save: 'Enregistrer le brouillon', saved: 'Brouillon enregistré', refused: 'Enregistrement refusé ou indisponible',
    conflict: 'Version modifiée entre-temps. Rouvrez ce brouillon avant de le modifier.', add: 'Ajouter une ligne',
    duplicate: 'Dupliquer', remove: 'Retirer', reorder: 'Monter', description: 'Désignation', qty: 'Quantité',
    unit: 'Unité', price: 'Prix unitaire HT', lineTotal: 'Total ligne HT', total: 'Total HT',
    missing: 'Complétez ou corrigez les lignes pour afficher le total.', customersUnavailable: 'Registre des clients indisponible.', customerScopeDenied: 'La lecture des tiers Commerce exige un rôle métier autorisé dans cette organisation.', noVisibleCustomers: 'Aucun client actif visible dans ce périmètre.',
    pct: 'Pour un pourcentage, le prix unitaire est la base contractuelle HT à laquelle ce pourcentage est appliqué.',
    units: ['Heure', 'Jour', 'Unité', 'Forfait', 'Pourcentage'] },
  EN: { bl: 'New delivery note', bdf: 'New billing request', close: 'Close form', customer: 'Customer',
    resume: 'Resume a draft', draftId: 'Draft ID',
    previewDraft: 'Document preview',
    loading: 'Loading draft…', loadRefused: 'This draft could not be found or accessed.',
    orders: 'Order', noOrder: 'No order', lot: 'Lot', allLots: 'No lot', orderLine: 'Contract line',
    subtotal: 'Subtotals excluding tax', byOrder: 'By order', byLot: 'By lot',
    orderSearch: 'Search orders', noMatches: 'No orders match the search.', lineNumber: 'Line',
    project: 'Line project', noProject: 'No project', projectLoading: 'Loading projects…',
    projectLegacy: 'This environment supports the order project at document level. Independent projects per line are unavailable.',
    projectUnavailable: 'Project unavailable for this customer and currency.',
    projectsUnavailable: 'The list of authorised projects is unavailable.',
    projectOrderMismatch: 'The selected project does not match the order on this line.',
    projectContractUnavailable: 'The line-project storage version changed. Reload the page before saving.',
    prefillContract: 'Fill from order',
    noOrderLine: 'No contract line', ordersUnavailable: 'The order register is unavailable or access is restricted.',
    orderUnavailable: 'The order or a published version in this currency is unavailable.', loadingOrder: 'Loading order…',
    missingOrderReference: 'The saved lot or line is no longer part of the published version.',
    clientRef: 'Customer reference', notes: 'Notes', restricted: 'Saving access is restricted.',
    select: 'Select a customer', currency: 'Currency', start: 'Service start', end: 'Service end',
    unavailable: 'Saving is unavailable in this environment', preview: 'Prepare the lines and check the total excluding tax',
    save: 'Save draft', saved: 'Draft saved', refused: 'Saving refused or unavailable',
    conflict: 'The version changed. Reopen this draft before editing it.', add: 'Add line',
    duplicate: 'Duplicate', remove: 'Remove', reorder: 'Move up', description: 'Description', qty: 'Quantity',
    unit: 'Unit', price: 'Unit price excluding tax', lineTotal: 'Line total excluding tax', total: 'Total excluding tax',
    missing: 'Incomplete or invalid lines prevent the total from being calculated.', customersUnavailable: 'Customer register unavailable.', customerScopeDenied: 'Reading Commerce accounts requires an authorised business role in this organisation.', noVisibleCustomers: 'No active customers are visible in this scope.',
    pct: 'For a percentage, the unit price is the contractual amount excluding tax to which the percentage applies.',
    units: ['Hour', 'Day', 'Unit', 'Fixed price', 'Percentage'] },
} as const;

export function FinanceBillingDraftForm({organizationId, kind}: {organizationId: string; kind: BillingDraftKind}) {
  const language = useP6SelectorLanguage() === 'EN' ? 'EN' : 'FR';
  const labels = copy[language];
  const [workspace, updateWorkspace] = useWorkspaceQuery(workspaceDefaults);
  const field = kind === 'bl' ? 'finance_bl_draft' : 'finance_bdf_draft';
  const updateReceipt = (id: string) => updateWorkspace({[field]: id});
  const [initialId, setInitialId] = useState(() => commerceRecordId(workspace[field]));
  const [open, setOpen] = useState(Boolean(initialId));
  const [typedId, setTypedId] = useState('');
  const requestedId = commerceRecordId(typedId.trim());
  const draft = useQuery({queryKey: ['billing-draft', organizationId, kind, initialId], enabled: Boolean(open && initialId), retry: false, gcTime: 0,
    queryFn: async ({signal}) => {
      if (!initialId) throw Error('BILLING_DRAFT_NOT_FOUND');
      const result = await fetchBillingDraft(organizationId, initialId, signal);
      if (result.error) throw result.error;
      return readSavedBillingDraft(result.data, initialId, kind);
    },
  });
  const close = () => {setOpen(false); setInitialId(null); updateReceipt('');};
  if (!open) return <div className="flex flex-wrap items-end gap-2">
    <P6Button variant="primary" onClick={() => setOpen(true)}>{labels[kind]}</P6Button>
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      if (requestedId) {setInitialId(requestedId); updateReceipt(requestedId); setOpen(true);}
    }}>
      <label className={p6Typography.label}>{labels.draftId}<input className={goldenInputClassName} value={typedId} maxLength={36} onChange={event => setTypedId(event.target.value)} /></label>
      <P6Button type="submit" disabled={!requestedId}>{labels.resume}</P6Button>
    </form>
  </div>;
  if (initialId && !draft.data) return <P6SectionCard title={labels.resume}>
    <p role="status">{draft.isError ? labels.loadRefused : labels.loading}</p>
    <P6Button type="button" onClick={close}>{labels.close}</P6Button>
  </P6SectionCard>;
  return <FinanceBillingDraftEditor key={initialId ?? 'new'} organizationId={organizationId} kind={kind} language={language}
    draft={draft.data} onSaved={updateReceipt} onClose={close} />;
}

function FinanceBillingDraftEditor({organizationId, kind, language, draft, onSaved, onClose}: {
  organizationId: string; kind: BillingDraftKind; language: 'FR' | 'EN'; draft?: SavedBillingDraft;
  onSaved: (id: string) => void; onClose: () => void;
}) {
  const labels = copy[language];
  const locale = language === 'EN' ? 'en' : 'fr';
  const [clientId, setClient] = useState(draft?.clientId ?? '');
  const [currency, setCurrency] = useState(draft?.currency ?? 'EUR');
  const [periodStart, setStart] = useState(draft?.periodStart ?? '');
  const [periodEnd, setEnd] = useState(draft?.periodEnd ?? '');
  const [customerReference, setCustomerReference] = useState(draft?.customerReference ?? '');
  const [observations, setObservations] = useState(draft?.observations ?? '');
  const [receipt, setReceipt] = useState<BillingDraftReceipt | null>(draft ?? null);
  const issueStatus = useFinanceBillingIssueState(organizationId, kind, receipt);
  const issued = Boolean(issueStatus.data?.reference);
  const locked = issued || issueStatus.isIssuing;
  const [requiresLineProjects, setRequiresLineProjects] = useState(draft?.lineProjectsStored ?? false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [orderSearch, setOrderSearch] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const [rows, setRows] = useState<Row[]>(() => draft?.lines.map((line, index) => ({
    ...line, key: index + 1, projectId: line.projectId ?? (draft.lineProjectsStored ? null : undefined),
  })) ?? [blankLine(1)]);
  const clients = useQuery({ queryKey: ['billing-draft-clients', organizationId], retry: false, gcTime: 0,
    queryFn: async ({signal}) => {
      const db = createClient();
      const [role, commerce] = await Promise.all([
        db.rpc('current_organization_role', {target_organization_id: organizationId}).abortSignal(signal),
        db.rpc('p6one_authorize' as never, {
          p_organization_id: organizationId, p_module_key: 'commerce', p_permission_key: 'READ',
        } as never).abortSignal(signal),
      ]);
      if (role.error || commerce.error) throw Error('BILLING_CLIENT_SOURCE_UNAVAILABLE');
      // Keep client records under Commerce RLS, including each object's explicit deny.
      if (!['tenant_owner', 'tenant_admin', 'manager', 'member'].includes(role.data ?? '') || commerce.data !== true) {
        return {state: 'restricted' as const, customers: []};
      }
      const customers = await resourcePagedCollection<{id: string; legal_name: string}>((from, to) => db
        .from('external_organizations').select('id,legal_name', {count: 'exact'})
        .eq('organization_id', organizationId).eq('status', 'ACTIVE').contains('roles', ['client'])
        .order('legal_name').order('id').range(from, to).abortSignal(signal), row => row.id, 100, 1_000);
      return {state: 'readable' as const, customers};
    },
  });
  const storage = useQuery({ queryKey: ['billing-draft-storage', organizationId], retry: false, gcTime: 0,
    queryFn: async ({signal}) => {
      const result = await fetchBillingDraft(organizationId, probeId, signal);
      return billingDraftStorageCapability(result.data, result.error);
    },
  });
  const lineProjectsAvailable = storage.data === 'line-projects-v1';
  const lineProjectsUnavailable = storage.data === 'legacy'
    && (requiresLineProjects || rows.some(row => Boolean(row.projectId)));
  const orders = useQuery({queryKey: ['billing-draft-orders', organizationId, clientId], enabled: Boolean(clientId), retry: false, gcTime: 0,
    queryFn: async ({signal}) => {
      const db = createClient();
      const access = await db.rpc('p6one_authorize' as never, {
        p_organization_id: organizationId, p_module_key: 'commerce', p_permission_key: 'READ',
      } as never).abortSignal(signal);
      if (access.error || access.data !== true) throw Error('BILLING_ORDER_ACCESS_UNAVAILABLE');
      return resourcePagedCollection<OrderChoice>((from, to) => db.from('commercial_documents' as never)
        .select('id,reference,title', {count: 'exact'}).eq('organization_id' as never, organizationId)
        .eq('third_party_id' as never, clientId).eq('document_type' as never, 'order').not('status', 'in', '(ARCHIVED,REVOKED,SUSPENDED)')
        .order('reference').order('id').range(from, to).abortSignal(signal).overrideTypes<OrderChoice[], {merge: false}>(), row => row.id, 100, 1_000);
    },
  });
  const availableOrderIds = new Set(orders.data?.map(order => order.id));
  const linkedOrderIds = [...new Set(rows.flatMap(row => row.orderId && availableOrderIds.has(row.orderId) ? [row.orderId] : []))];
  const versions = useQueries({queries: linkedOrderIds.map(orderId => ({
    queryKey: ['billing-draft-order-version', organizationId, orderId, currency], retry: false, gcTime: 0,
    queryFn: ({signal}: {signal: AbortSignal}) => readBillingPublishedOrder(orderId, currency, async offset => {
      const params = new URLSearchParams({module: 'commerce', orderDocument: orderId, offset: String(offset)});
      const response = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/business?${params}`, {signal, cache: 'no-store'});
      if (!response.ok) throw Error('BILLING_ORDER_SOURCE_UNAVAILABLE');
      return response.json();
    }, signal),
  }))});
  const orderVersions = new Map(linkedOrderIds.map((id, index) => [id, versions[index]]));
  const orderProjectIds = [...new Set(versions.flatMap(version => version.data?.projectId ? [version.data.projectId] : []))].sort();
  const legacyProjectIds = lineProjectsAvailable ? [] : orderProjectIds;
  const projects = useQuery({
    queryKey: ['billing-draft-projects', organizationId, clientId, currency, lineProjectsAvailable, legacyProjectIds],
    enabled: Boolean(clientId) && (lineProjectsAvailable || legacyProjectIds.length > 0),
    retry: false, gcTime: 0,
    queryFn: ({signal}) => {
      const db = createClient();
      return resourcePagedCollection<ProjectChoice>((from, to) => {
        let request = db.from('project_projects').select('id,code,name', {count: 'exact'})
          .eq('organization_id', organizationId).eq('currency', currency).eq('source_snapshot->>third_party_id', clientId)
          .is('archived_at', null);
        if (!lineProjectsAvailable) request = request.in('id', legacyProjectIds);
        return request.order('code').order('id').range(from, to).abortSignal(signal);
      }, row => row.id, 100, 1_000);
    },
  });
  const projectChoices = projects.data ?? [];
  const visibleProjects = new Map(projectChoices.map(project => [project.id, project]));
  const orderProjectId = (orderId?: string) => orderId ? orderVersions.get(orderId)?.data?.projectId : undefined;
  const projectForOrder = (orderId?: string) => {
    const id = orderProjectId(orderId);
    return id && visibleProjects.has(id) ? id : undefined;
  };
  const effectiveProjectId = (row: Row) => row.projectId === undefined
    ? lineProjectsAvailable ? orderProjectId(row.orderId) : projectForOrder(row.orderId)
    : row.projectId ?? undefined;
  const hasMissingProject = (row: Row) => {
    const id = effectiveProjectId(row);
    return Boolean(lineProjectsAvailable && id && !visibleProjects.has(id));
  };
  const sources = linkedOrderIds.flatMap((id, index) => {
    const source = versions[index].data;
    return source ? [{id, organizationId, clientId, ...source}] : [];
  });
  const lines = rows.map(({key, projectId, ...line}) => {
    void key;
    void projectId;
    return line;
  });
  const lineProjectIds = rows.map(effectiveProjectId);
  function hasStaleReference(row: Row) {
    if (!row.orderId) return false;
    const source = orderVersions.get(row.orderId)?.data;
    if (!source) return true;
    if (row.orderLineId && !source.lines.some(line => line.id === row.orderLineId && (!row.lotLabel || line.lot === row.lotLabel))) return true;
    return Boolean(row.lotLabel && !source.lines.some(line => line.lot === row.lotLabel));
  }
  const hasMissingReferences = rows.some(row => hasStaleReference(row) || hasMissingProject(row))
    || (legacyProjectIds.length > 0 && projects.isPending);
  const value = evaluateBillingDocumentDraft({organizationId, clientId, currency, lines}, {
    orders: sources,
    orderLines: sources.flatMap(source => source.lines.map(line => ({id: line.id, organizationId, orderId: source.id}))),
  });
  const periodValid = (!periodStart && !periodEnd) || Boolean(periodStart && periodEnd && periodEnd >= periodStart);
  const projectId = draft ? draft.projectId : lineProjectsAvailable ? undefined : billingDraftHeaderProjectId(lineProjectIds);
  const fields = {kind, clientId, currency, periodStart, periodEnd, customerReference, observations};
  const payload = {
    ...fields, projectId,
    ...(lineProjectsAvailable ? {lineProjectsVersion: 1, lines: lines.map((line, index) => ({...line, projectId: lineProjectIds[index]}))}
      : {lines}),
  };
  const snapshot = JSON.stringify({...fields, rows});
  const [savedSnapshot, setSavedSnapshot] = useState(() => draft ? snapshot : '');
  const money = (cents: number) => formatBillingDraftCents(cents, currency, language);
  const orderReferences = new Map(orders.data?.map(order => [order.id, order.reference]));
  const orderName = (id: string | null) => (id && orderReferences.get(id)) || labels.noOrder;
  const byLot = new Map<string, {orderId: string; lot: string; cents: number}>();
  if (value.ok && !hasMissingReferences) {
    for (const line of value.lines) {
      if (!line.orderId || !line.lotLabel) continue;
      const key = JSON.stringify([line.orderId, line.lotLabel]);
      const current = byLot.get(key);
      if (current) current.cents += line.totalCents;
      else byLot.set(key, {orderId: line.orderId, lot: line.lotLabel, cents: line.totalCents});
    }
  }
  const visibleCustomers = clients.data?.customers ?? [];
  const clientName = visibleCustomers.find(client => client.id === clientId)?.legal_name;
  const customerStatus = clients.isError ? labels.customersUnavailable
    : clients.data?.state === 'restricted' ? labels.customerScopeDenied
    : clients.isSuccess && visibleCustomers.length === 0 ? labels.noVisibleCustomers : null;
  const preview = clientName && value.ok && periodValid && !lineProjectsUnavailable && !hasMissingReferences
    && value.lines.every(line => !line.orderId || Boolean(orderReferences.get(line.orderId)))
    ? billingDraftPdfConfig({kind, language, value, client: clientName, customerReference, periodStart, periodEnd, orderReferences, byLot,
      lineProjectReferences: new Map(lineProjectIds.flatMap((id, index) => {
        const project = id ? visibleProjects.get(id) : undefined;
        return project ? [[index + 1, project.code] as const] : [];
      })),
    })
    : null;
  const update = (key: number, patch: Partial<BillingDocumentLineDraft>) =>
    setRows(current => current.map(item => item.key === key ? { ...item, ...patch } : item));
  const unlink = (row: Row) => row.orderId ? {...blankLine(row.key), quantity: row.quantity} : row;
  const changeClient = (id: string) => {
    setClient(id);
    setRows(current => current.map(row => ({...unlink(row), projectId: undefined})));
    setOrderSearch({});
  };
  const changeOrder = (row: Row, id: string) => {
    const next = unlink(row);
    const projectId = lineProjectsAvailable && !id ? effectiveProjectId(row) : undefined;
    setRows(current => current.map(item => item.key === row.key ? {...next, orderId: id || undefined, projectId} : item));
  };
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
    if (locked || saving.current || !clientName || !value.ok || !periodValid || !storage.data
      || lineProjectsUnavailable || hasMissingReferences || snapshot === savedSnapshot) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await createClient().rpc('p6one_billing_document_draft_save' as never, {
        p_tenant: organizationId, p_id: receipt?.id ?? null,
        p_expected_version: receipt?.version ?? null, p_draft: payload,
      } as never);
      const saved = billingDraftReceipt(result.data);
      if (result.error?.code === 'PT409') setError(labels.conflict);
      else if (result.error?.message === 'BILLING_DRAFT_PROJECT_ORDER_MISMATCH') setError(labels.projectOrderMismatch);
      else if (result.error?.message === 'BILLING_DRAFT_LINE_CONTRACT_INVALID') setError(labels.projectContractUnavailable);
      else if (result.error?.message === 'BILLING_DRAFT_INVALID' && lineProjectsAvailable) {
        const refreshed = await storage.refetch();
        setError(refreshed.data === 'legacy' ? labels.projectContractUnavailable : labels.refused);
      } else if (result.error || !saved) setError(labels.refused);
      else {
        setReceipt(saved);
        if (lineProjectsAvailable) {
          const savedRows = rows.map((row, index) => ({...row, projectId: lineProjectIds[index] ?? null}));
          setRows(savedRows);
          setRequiresLineProjects(true);
          setSavedSnapshot(JSON.stringify({...fields, rows: savedRows}));
        } else setSavedSnapshot(snapshot);
        onSaved(saved.id);
      }
    } catch { setError(labels.refused); }
    finally { saving.current = false; setBusy(false); }
  }

  return <P6SectionCard title={labels[kind]}>
    <form onSubmit={event => {event.preventDefault(); void saveDraft();}} className="space-y-4">
      {kind === 'bdf' && <FinanceBillingBlAvailabilityLookup key={organizationId} organizationId={organizationId} language={language} />}
      <fieldset disabled={busy || locked} className="space-y-3">
        <p className="text-sm">{labels.preview}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className={p6Typography.label}>{labels.customer}<select className={goldenInputClassName} value={clientId} onChange={event => changeClient(event.target.value)} disabled={Boolean(receipt) || clients.isPending || Boolean(customerStatus)} aria-describedby={customerStatus ? "billing-draft-client-status" : undefined}>
            <option value="">{labels.select}</option>
            {receipt && !visibleCustomers.some(row => row.id === clientId) && <option value={clientId}>{clientId}</option>}
            {visibleCustomers.map(row => <option key={row.id} value={row.id}>{row.legal_name}</option>)}
          </select></label>
          <label className={p6Typography.label}>{labels.currency}<input className={goldenInputClassName} value={currency} maxLength={3} onChange={event => setCurrency(event.target.value.toUpperCase())} readOnly={Boolean(receipt)} /></label>
          <label className={p6Typography.label}>{labels.start}<input className={goldenInputClassName} type="date" value={periodStart} onChange={event => setStart(event.target.value)} /></label>
          <label className={p6Typography.label}>{labels.end}<input className={goldenInputClassName} type="date" min={periodStart || undefined} value={periodEnd} onChange={event => setEnd(event.target.value)} /></label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={p6Typography.label}>{labels.clientRef}<input className={goldenInputClassName} value={customerReference} maxLength={200} onChange={event => setCustomerReference(event.target.value)} /></label>
          <label className={p6Typography.label}>{labels.notes}<textarea className={goldenInputClassName} value={observations} maxLength={8000} onChange={event => setObservations(event.target.value)} /></label>
        </div>
        {customerStatus && <p id="billing-draft-client-status" role="status">{customerStatus}</p>}
        {orders.isError && <p role="status">{labels.ordersUnavailable}</p>}
        {projects.isError && lineProjectsAvailable && <p role="status">{labels.projectsUnavailable}</p>}
        {storage.data === 'legacy' && !lineProjectsUnavailable && <p role="status">{labels.projectLegacy}</p>}
        {lineProjectsUnavailable && <p role="status">{labels.projectContractUnavailable}</p>}
        <ol className="space-y-3">{rows.map((row, index) => {
          const version = row.orderId ? orderVersions.get(row.orderId) : undefined;
          const contractLines = version?.data?.lines ?? [];
          const lots = [...new Set(contractLines.map(line => line.lot).filter(Boolean))];
          const visibleLines = contractLines.filter(line => !row.lotLabel || line.lot === row.lotLabel);
          const lineProjectId = effectiveProjectId(row);
          const project = lineProjectId ? visibleProjects.get(lineProjectId) : undefined;
          const projectHref = lineProjectId ? financeProjectHref(organizationId, lineProjectId) : null;
          const searchText = orderSearch[row.key] ?? '';
          const normalized = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase(locale);
          const needle = normalized(searchText.trim());
          const matchingOrders = orders.data?.filter(order => normalized(`${order.reference} ${order.title}`).includes(needle)) ?? [];
          const matchingIds = new Set(matchingOrders.map(order => order.id));
          const visibleOrders = orders.data?.filter(order => order.id === row.orderId || matchingIds.has(order.id)) ?? [];
          return <li key={row.key} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <div className="mb-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="text-sm font-medium">{labels.lineNumber} {index + 1}</p>
            {project && projectHref && <Link className="text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-300"
              href={projectHref} prefetch={false}>{project.code} · {project.name}</Link>}
          </div>
          <div className="mb-2 grid gap-2 sm:grid-cols-3">
            <label>{labels.project}
              <select className={goldenInputClassName} value={lineProjectId ?? ''}
                disabled={!lineProjectsAvailable || !clientId || projects.isPending}
                onChange={event => {
                  const picked = event.target.value || null;
                  setRows(current => current.map(item => item.key === row.key ? {...item, projectId: picked} : item));
                }}>
                <option value="">{projects.isFetching && !project ? labels.projectLoading : labels.noProject}</option>
                {lineProjectId && !project && <option value={lineProjectId} disabled>{labels.projectUnavailable}</option>}
                {projectChoices.map(picked => <option key={picked.id} value={picked.id}>{picked.code} · {picked.name}</option>)}
              </select>
            </label>
            {orders.data && orders.data.length > 0 && <label className="sm:col-span-3">{labels.orderSearch}<input className={goldenInputClassName}
              value={searchText} maxLength={120} onChange={event => {
                const value = event.target.value;
                setOrderSearch(current => ({...current, [row.key]: value}));
              }} />
              {needle && matchingOrders.length === 0 && <span className="text-sm" role="status">{labels.noMatches}</span>}
            </label>}
            <label>{labels.orders}<select className={goldenInputClassName} value={row.orderId ?? ''} disabled={!clientId || !orders.data && !row.orderId} onChange={event => changeOrder(row, event.target.value)}>
              <option value="">{labels.noOrder}</option>
              {row.orderId && !availableOrderIds.has(row.orderId) && <option value={row.orderId} disabled>{labels.orderUnavailable}</option>}
              {visibleOrders.map(order => <option key={order.id} value={order.id}>{order.reference} · {order.title}</option>)}
            </select></label>
            {row.orderId && <>
              <label>{labels.lot}<select className={goldenInputClassName} value={row.lotLabel ?? ''} disabled={!version?.data}
                onChange={event => {
                  const lotLabel = event.target.value || undefined;
                  const candidates = lotLabel ? contractLines.filter(line => line.lot === lotLabel) : [];
                  update(row.key, candidates.length === 1 ? billingContractLinePrefill(candidates[0]) : {
                    lotLabel, orderLineId: undefined, ...(row.orderLineId ? {description: '', unitPriceExcludingTax: ''} : {}),
                  });
                }}>
                <option value="">{labels.allLots}</option>
                {row.lotLabel && !lots.includes(row.lotLabel) && <option value={row.lotLabel} disabled>{row.lotLabel}</option>}
                {lots.map(lot => <option key={lot} value={lot}>{lot}</option>)}
              </select></label>
              <label>{labels.orderLine}<select className={goldenInputClassName} value={row.orderLineId ?? ''} disabled={!version?.data}
                onChange={event => {
                  const picked = visibleLines.find(line => line.id === event.target.value);
                  update(row.key, picked ? billingContractLinePrefill(picked) : {orderLineId: undefined});
                }}>
                <option value="">{labels.noOrderLine}</option>
                {row.orderLineId && !visibleLines.some(line => line.id === row.orderLineId) && <option value={row.orderLineId} disabled>{labels.missingOrderReference}</option>}
                {visibleLines.map(line => <option key={line.id} value={line.id}>{line.designation}</option>)}
              </select></label>
            </>}
          </div>
          {row.orderId && !version?.data && <p role="status" className="mb-2 text-sm">{orders.isFetching || version?.isFetching ? labels.loadingOrder : labels.orderUnavailable}</p>}
          {version?.data && hasStaleReference(row) && <p role="status" className="mb-2 text-sm">{labels.missingOrderReference}</p>}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <label>{labels.description}<input className={goldenInputClassName} value={row.description} maxLength={500} onChange={event => update(row.key, {description: event.target.value})} /></label>
            <label>{labels.qty}<input className={goldenInputClassName} inputMode="decimal" value={row.quantity} onChange={event => update(row.key, {quantity: event.target.value})} /></label>
            <label>{labels.unit}<select className={goldenInputClassName} value={row.unit} onChange={event => update(row.key, {unit: event.target.value as Row['unit']})}>
              {billingDocumentUnits.map((unit, unitIndex) => <option key={unit} value={unit}>{labels.units[unitIndex]}</option>)}
            </select></label>
            <label>{labels.price}<input className={goldenInputClassName} inputMode="decimal" value={row.unitPriceExcludingTax} onChange={event => update(row.key, {unitPriceExcludingTax: event.target.value})} /></label>
            <div className="text-sm">{labels.lineTotal}<p>{value.ok ? money(value.lines[index].totalCents) : '—'}</p></div>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {row.orderId && !row.orderLineId && visibleLines.length === 1 && <P6Button type="button"
              onClick={() => update(row.key, billingContractLinePrefill(visibleLines[0]))}>{labels.prefillContract}</P6Button>}
            <P6Button type="button" onClick={() => insert(row)} disabled={rows.length >= 200}>{labels.duplicate}</P6Button>
            <P6Button type="button" onClick={() => moveUp(index)} disabled={index === 0}>{labels.reorder}</P6Button>
            <P6Button type="button" onClick={() => setRows(current => current.filter(line => line.key !== row.key))} disabled={rows.length < 2}>{labels.remove}</P6Button>
          </div>
        </li>;
        })}</ol>
        <P6Button type="button" onClick={() => insert()} disabled={rows.length >= 200}>{labels.add}</P6Button>
        <p className="text-xs">{labels.pct}</p>
        <p aria-live="polite" className="text-sm font-semibold">{labels.total} · {value.ok ? money(value.totalCents) : '—'}</p>
        {!value.ok && <p className="text-xs">{labels.missing}</p>}
        {value.ok && !hasMissingReferences && (value.byOrder.some(item => item.id) || byLot.size > 0) && <details className="text-sm">
          <summary className="cursor-pointer">{labels.subtotal}</summary>
          <ul className="mt-2 space-y-1">
            {value.byOrder.map(item => <li key={item.id ?? 'unlinked'}>{labels.byOrder} · {orderName(item.id)} · {money(item.totalCents)}</li>)}
            {[...byLot].map(([key, item]) => <li key={key}>{labels.byLot} · {orderName(item.orderId)} · {item.lot} · {money(item.cents)}</li>)}
          </ul>
        </details>}
      </fieldset>
      {preview && <details className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
        <summary className="cursor-pointer text-sm font-medium">{labels.previewDraft}</summary>
        <p className="text-sm font-semibold">{preview.title}</p>
        <p className="text-sm">{preview.context}</p>
        <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {Object.entries(preview.filters).filter(([, value]) => value).map(([field, value]) => <div key={field}>
            <dt className="text-xs text-slate-600 dark:text-slate-300">{field}</dt><dd>{String(value)}</dd>
          </div>)}
        </dl>
        {preview.tables.map(table => <div className="overflow-x-auto" key={table.title}>
          <table className="w-full text-left text-[13px]">
            <caption className="sr-only">{table.title}</caption>
            <thead className="border-b border-slate-200 dark:border-slate-700"><tr>
              {table.columns.map(column => <th key={column} scope="col" className="p-2">{column}</th>)}
            </tr></thead>
            <tbody>{table.rows.map((row, index) => <tr key={index} className="border-b border-slate-100 dark:border-slate-800">
              {row.map((cell, column) => <td key={column} className="break-words p-2">{cell}</td>)}
            </tr>)}</tbody>
          </table>
        </div>)}
        <p className="text-sm font-semibold">{preview.kpis[0].label} · {preview.kpis[0].value}</p>
        <OnepilotPdfButton config={preview} fileName={`p6one-${kind}-${language === 'FR' ? 'brouillon' : 'draft'}.pdf`} disabled={busy || issueStatus.isIssuing} />
      </details>}
      {storage.isError && <P6CoverageNotice title={'code' in storage.error && storage.error.code === '42501' ? labels.restricted : labels.unavailable}>{labels.preview}</P6CoverageNotice>}
      {receipt && <p className="break-all text-sm" role="status">{snapshot === savedSnapshot ? labels.saved : labels.draftId} · {receipt.id}</p>}
      {receipt && <FinanceBillingIssueAction key={receipt.id+'-'+receipt.version} organizationId={organizationId}
        receipt={receipt} language={language} status={issueStatus} kind={kind} lines={lines} currency={currency}
        disabled={busy || snapshot !== savedSnapshot || lineProjectsUnavailable} />}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <P6Button variant="primary" type="submit" disabled={locked || !storage.data || lineProjectsUnavailable || !clientName || !value.ok || !periodValid || hasMissingReferences || busy || snapshot === savedSnapshot}>{labels.save}</P6Button>
        <P6Button variant="secondary" type="button" onClick={onClose} disabled={busy || issueStatus.isIssuing}>{labels.close}</P6Button>
      </div>
    </form>
  </P6SectionCard>;
}
