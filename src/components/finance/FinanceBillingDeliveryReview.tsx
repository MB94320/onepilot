'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';
import { P6DataTable } from '@/components/p6/P6DataTable';
import { P6SemanticBadge } from '@/components/p6/P6BusinessBadge';
import { P6EmptyState, P6PropertyGrid, P6SectionCard } from '@/components/p6/P6Primitives';
import { useP6Tenant } from '@/components/p6/P6TenantContext';
import { useP6SelectorLanguage } from '@/components/p6/p6SelectorLanguage';
import { useAuth } from '@/lib/AuthContext';
import { formatP6Date } from '@/lib/p6-ui/formatters';
import { createClient } from '@/lib/supabase/client';
import { projectHandoverOrderId } from '@/lib/projects/projectSemantics';
import { projectPlanningTaskId, resolveProjectDeliverable } from '@/lib/projects/projectDetailNavigation';
import { readProjectPlanningCollection } from '@/lib/projects/projectCriticalPath';
import { deliverableReadDecision } from '@/lib/projects/deliverableReadDecision';
import { deliverableEvidenceCode } from '@/lib/projects/deliverableDocumentEvidence';
import { billingDeliveryProjectHref, matchesBillingDeliveryPeriod, readBillingDeliverySelection } from '@/lib/projects/projectBillingDeliveryNavigation';

type BillingProject = Parameters<typeof projectHandoverOrderId>[0] & {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  client_name?: string | null;
  billing_model?: string | null;
  currency?: string | null;
  archived_at?: string | null;
};

const billingModels: Record<string, {fr: string; en: string}> = {
  fixed_price: {fr: 'Forfait', en: 'Fixed price'},
  time_and_material: {fr: 'Régie', en: 'Time and materials'},
  retainer: {fr: 'Abonnement ou forfait récurrent', en: 'Retainer'},
  internal: {fr: 'Interne', en: 'Internal'},
  non_billable: {fr: 'Non facturable', en: 'Non-billable'},
};

async function loadDeliveries(organizationId: string, projectId: string, signal: AbortSignal) {
  const db = createClient();
  return readProjectPlanningCollection((from, to) => db.from('project_deliverables')
    .select('id,organization_id,project_id,code,name,owner_name,actual_delivery_date,accepted_date,acceptance_decision,acceptance_comment,evidence_url,archived_at', {count: 'exact'})
    .eq('organization_id', organizationId).eq('project_id', projectId).is('archived_at', null)
    .order('id').range(from, to).abortSignal(signal));
}

type Delivery = Awaited<ReturnType<typeof loadDeliveries>>[number];

export function FinanceBillingDeliveryReview({ orgId, project, month, year }: {
  orgId: string;
  project?: BillingProject;
  month?: string;
  year?: string;
}) {
  const { rawUser } = useAuth();
  const tenant = useP6Tenant();
  const search = useSearchParams();
  const locale = useP6SelectorLanguage() === 'EN' ? 'en' : 'fr';
  const text = (fr: string, en: string) => locale === 'en' ? en : fr;
  const missing = text('Non renseigné', 'Not provided');
  const title = text('BL / BdF · justificatifs de facturation', 'Delivery notes and billing requests · supporting records');
  const organization = tenant.active;
  const projectId = projectPlanningTaskId(project?.id);
  const activeScope = Boolean(organization && (organization.id === orgId || organization.slug === orgId)
    && !tenant.loading && !tenant.switching && !tenant.error && rawUser?.id
    && tenant.allowedModules.includes('finance') && tenant.allowedModules.includes('projects'));
  const scopedProject = activeScope && projectId && project?.organization_id === organization?.id && !project?.archived_at;
  const query = useQuery({
    queryKey: ['finance-billing-delivery-review', rawUser?.id, organization?.id, projectId, tenant.isFounder],
    enabled: Boolean(scopedProject),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    queryFn: ({ signal }) => loadDeliveries(organization!.id, projectId!, signal),
  });
  if (tenant.loading || tenant.switching) return <p role="status">{text('Vérification du périmètre…', 'Checking the active scope…')}</p>;
  if (!activeScope) return <P6EmptyState title={title} description={text('Accès aux justificatifs de projet indisponible dans ce périmètre.', 'Project supporting records are unavailable in the current scope.')} />;
  if (!scopedProject || !project || !organization || !projectId) {
    return <P6EmptyState title={title} description={text('Sélectionnez un projet dans le périmètre d’analyse pour rapprocher ses livrables et sa facturation.', 'Select a project in the analysis filters to reconcile its deliverables and billing.')} />;
  }

  const allRows = query.isSuccess ? query.data.filter(row => row.organization_id === organization.id && row.project_id === projectId && !row.archived_at) : [];
  const selection = readBillingDeliverySelection(search);
  const rows = allRows.filter(row => matchesBillingDeliveryPeriod(row.actual_delivery_date, month, year));
  const source = resolveProjectDeliverable(organization.id, projectId, selection.id, allRows);
  const selected = source && matchesBillingDeliveryPeriod(source.actual_delivery_date, month, year) ? source : null;
  const selectedHref = selected ? billingDeliveryProjectHref(orgId, selected) : null;
  const orderId = tenant.allowedModules.includes('commerce') ? projectHandoverOrderId(project) : null;
  const sourceOrder = orderId ? '/' + encodeURIComponent(orgId) + '/commandes/' + encodeURIComponent(orderId) : null;
  const model = project.billing_model ? billingModels[project.billing_model]?.[locale] : null;
  const recordHref = (row: Delivery) => billingDeliveryProjectHref(orgId, row);
  const date = (value: string | null) => formatP6Date(value, {locale, fallback: missing});
  const decision = (row: Delivery) => deliverableReadDecision(row, locale).clientDecision;
  const evidence = (row: Delivery) => deliverableEvidenceCode(row, 'decision') ?? deliverableEvidenceCode(row, 'recorded');

  return <P6SectionCard title={title}>
    <P6PropertyGrid columns={4} items={[
      {label: text('Projet', 'Project'), value: project.code + ' · ' + project.name},
      {label: text('Client du projet', 'Project customer'), value: project.client_name || missing},
      {label: text('Mode de facturation', 'Billing model'), value: model ?? missing},
      {label: text('Devise du projet', 'Project currency'), value: project.currency || missing},
    ]}/>
    <p className="mt-3 text-sm">{text(
      'Vérifiez la preuve prévue par le contrat, par exemple un BL signé, un PV de service ou des temps approuvés. Rapprochez la ligne vendue, la période, les quantités, les montants HT et la devise avant de préparer le BdF.',
      'Check the evidence specified in the contract, such as a signed delivery note, a statement of service or approved time. Reconcile the sold line, service period, quantities, net amounts and currency before preparing the billing request.',
    )}</p>
    {sourceOrder && <Link className={goldenSecondaryButtonClassName + ' mt-3'} href={sourceOrder} prefetch={false}>
      {text('Ouvrir la commande d’origine', 'Open the source order')}
    </Link>}
    {selected && selectedHref && <div className="mt-4">
      <P6PropertyGrid columns={4} items={[
        {label: text('Livrable d’origine', 'Source deliverable'), value: selected.code + ' · ' + selected.name},
        {label: text('Responsable du livrable', 'Deliverable owner'), value: selected.owner_name || missing},
        {label: text('Décision client enregistrée', 'Recorded customer decision'), value: decision(selected).label},
        {label: text('Référence de preuve à vérifier', 'Evidence reference to verify'), value: evidence(selected) ?? missing},
      ]}/>
      <Link className={goldenSecondaryButtonClassName + ' mt-3'} href={selectedHref} prefetch={false}>
        {text('Consulter le livrable et la preuve GED', 'Review the deliverable and document evidence')}
      </Link>
    </div>}
    {selection.requested && query.isSuccess && !selected && <p role="status" className="mt-3 text-sm">{source ? text(
      'La date de remise du livrable d’origine est hors filtre actif.',
      'The source deliverable date is outside the active filter.',
) : text(
      'Le livrable d’origine n’est pas accessible pour ce projet.',
      'The source deliverable is unavailable for this project.',
    )}</p>}
    <div className="mt-4">
      <P6DataTable label={text('Livrables du périmètre', 'Deliverables in scope')} rows={rows}
        loading={query.isPending} error={query.isError ? text('Les livrables n’ont pas pu être lus.', 'Could not read the deliverables.') : undefined}
        onRetry={() => void query.refetch()} selectedId={selected?.id}
        initialDensity="compact" canCopy={false} canExport={false}
        emptyTitle={text('Aucun livrable visible dans ce périmètre', 'No visible deliverables in this scope')}
        emptyDescription={text('Les filtres de période s’appliquent à la date de remise enregistrée.', 'Period filters apply to the recorded delivery date.')}
        columns={[
          {key: 'code', label: text('Référence', 'Reference'), value: row => row.code},
          {key: 'name', label: text('Livrable', 'Deliverable'), value: row => row.name},
          {key: 'actual_delivery_date', label: text('Remise', 'Delivery'), value: row => row.actual_delivery_date, render: row => date(row.actual_delivery_date)},
          {key: 'accepted_date', label: text('Date de décision', 'Decision date'), value: row => row.accepted_date, render: row => date(row.accepted_date)},
          {key: 'acceptance_decision', label: text('Décision client', 'Customer decision'), value: row => decision(row).label, render: row => <P6SemanticBadge {...decision(row)}/>},
        ]}
        actions={row => {
          const href = recordHref(row);
          return href ? <Link className={goldenSecondaryButtonClassName} href={href} prefetch={false}>
            {text('Voir le livrable', 'View deliverable')}
          </Link> : null;
        }}/>
    </div>
  </P6SectionCard>;
}
