'use client';

import { use, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GoldenFormField } from '@/components/golden/GoldenForms';
import { goldenInputClassName } from '@/components/golden/GoldenPage';
import { P6BusinessForm } from '@/components/p6/P6BusinessForm';
import { P6DataTable } from '@/components/p6/P6DataTable';
import { P6DateInput } from '@/components/p6/P6DateInput';
import {
  P6Accordion, P6Button, P6CoverageNotice, P6Drawer, P6KpiCard, P6KpiGroup,
  P6Loading, P6PageHeader, P6PageShell, P6PropertyGrid, P6SemanticBadge,
} from '@/components/p6/P6Primitives';
import { useP6SelectorLanguage } from '@/components/p6/p6SelectorLanguage';
import { useWorkspaceQuery } from '@/components/p6/useWorkspaceQuery';
import PageHelp from '@/components/ui/PageHelp';
import { hrAuditQuestionEnglish } from '@/lib/hr/hrAuditReferenceEnglish';
import { formatP6Date } from '@/lib/p6-ui/formatters';
import { p6RequestedPage } from '@/lib/p6-ui/dataPagination';

type Translate = (fr: string, en: string) => string;

type AuditRow = { id: string; number: string; title: string; date: string; stage: string };
type AuditQuestion = { id: string; code: string; theme_id: string; question_text: string;
  conformity_criteria: string; evidence_examples: string };
type AuditDetail = AuditRow & {
  scope: string | null;
  template: {
    id: string;
    version: number;
    themes: { id: string; name: string; name_en: string }[];
    questions: AuditQuestion[];
  };
};
type AuditRegistry = { rows: AuditRow[]; total: number; planned: number; inProgress: number;
  validated: number; page: number; pageSize: number; canCreate: boolean };

const contextDefaults = { search: '', page: '', audit: '' };
const contextAliases = { search: 'hrAudit.search', page: 'hrAudit.page', audit: 'hrAudit.id' };
class AuditRequestError extends Error {
  constructor(readonly status: number) {
    super(`HR audit HTTP ${status}`);
  }
}

async function auditRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...options });
  if (!response.ok) throw new AuditRequestError(response.status);
  return response.json() as Promise<T>;
}

function errorMessage(error: unknown, t: Translate) {
  switch (error instanceof AuditRequestError ? error.status : 0) {
    case 403: return t('Votre session doit être vérifiée par MFA et disposer des droits RH et Qualité nécessaires.',
      'Your session requires MFA and the appropriate HR and Quality permissions.');
    case 404: return t('Cet audit est introuvable dans cette organisation.', 'This audit was not found in this organization.');
    case 409: return t('Cette référence correspond à un brouillon différent. Fermez puis rouvrez le formulaire.',
      'This reference belongs to a different draft. Close and reopen the form.');
    case 400: return t('Vérifiez les informations saisies.', 'Check the information you entered.');
    default: return t('Le service est temporairement indisponible.', 'The service is temporarily unavailable.');
  }
}

const workflowLabels: Record<string, readonly [string, string]> = {
  planned: ['Planifié', 'Planned'],
  prepared: ['Préparé', 'Prepared'],
  auditing: ['En cours', 'In progress'],
  findings: ['Constats', 'Findings'],
  action_plan: ['Plan d’action', 'Action plan'],
  verification: ['Vérification', 'Verification'],
  reevaluation: ['Réévaluation', 'Reassessment'],
  validated: ['Validé', 'Validated'],
  closed: ['Clôturé', 'Closed'],
};

function AuditStage({ stage, t }: { stage: string; t: Translate }) {
  const labels = workflowLabels[stage] ?? ['Statut non renseigné', 'Status unavailable'];
  return <P6SemanticBadge label={t(...labels)} tone={stage === 'validated' || stage === 'closed' ? 'success' : 'neutral'}
    semanticValue={stage} />;
}

function CreateAudit({ endpoint, t, onClose, onCreated }: {
  endpoint: string; t: Translate; onClose: () => void; onCreated: (record: AuditDetail) => void;
}) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [scope, setScope] = useState('');
  const attempted = useRef<{ payload: string; id: string } | null>(null);
  const titleHelp = t('Obligatoire, 240 caractères au plus. Par exemple, « Audit RH annuel ».',
    'Required, up to 240 characters. For example, “Annual HR audit”.');
  const dateHelp = t('Obligatoire. Renseignez la date prévue pour l’audit.', 'Required. Enter the planned audit date.');
  const scopeHelp = t('Facultatif. Indiquez les activités, équipes ou périodes auditées. Évitez les noms et données personnelles.',
    'Optional. Identify the activities, teams or periods being audited. Avoid names and personal data.');

  async function save() {
    const draft = { title: title.trim(), date, scope: scope.trim() };
    const payload = JSON.stringify(draft);
    if (attempted.current?.payload !== payload) attempted.current = { payload, id: crypto.randomUUID() };
    try {
      const row = await auditRequest<AuditDetail>(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, id: attempted.current.id }),
      });
      onCreated(row);
    } catch (error) {
      throw new Error(errorMessage(error, t));
    }
  }

  return <P6Drawer title={t('Planifier un audit RH', 'Schedule an HR audit')} onClose={onClose}>
    <P6BusinessForm dirty={Boolean(title || date || scope)} valid={Boolean(title.trim() && date)}
      onSave={save} onCancel={onClose} submitLabel={t('Créer le brouillon', 'Create draft')}>
      <GoldenFormField label={t('Intitulé', 'Title')} required>
        <input aria-describedby="rh-audit-title-help" className={goldenInputClassName} required maxLength={240}
          value={title} onChange={event => setTitle(event.target.value)} />
        <span id="rh-audit-title-help" className="block text-xs text-slate-500 dark:text-slate-400">{titleHelp}</span>
      </GoldenFormField>
      <GoldenFormField label={t('Date prévue', 'Planned date')} required>
        <P6DateInput value={date} onValueChange={setDate} required aria-describedby="rh-audit-date-help" />
        <span id="rh-audit-date-help" className="block text-xs text-slate-500 dark:text-slate-400">{dateHelp}</span>
      </GoldenFormField>
      <GoldenFormField label={t('Périmètre', 'Scope')}>
        <textarea rows={4} aria-describedby="rh-audit-scope-help" className={goldenInputClassName + ' min-h-24 py-2'}
          maxLength={12000} value={scope} onChange={event => setScope(event.target.value)} />
        <span id="rh-audit-scope-help" className="block text-xs text-slate-500 dark:text-slate-400">{scopeHelp}</span>
      </GoldenFormField>
    </P6BusinessForm>
  </P6Drawer>;
}

function AuditTemplate({ record, english, t }: { record: AuditDetail; english: boolean; t: Translate }) {
  const { template } = record;
  return <div className="space-y-3">
    <P6PropertyGrid columns={2} items={[
      { label: t('Date prévue', 'Planned date'), value: record.date },
      { label: t('Périmètre', 'Scope'), value: record.scope },
    ]} />
    <P6CoverageNotice title={t('Référentiel figé à la création', 'Reference frozen at creation')}>
      {t('Le questionnaire est disponible en consultation. La saisie et la revue ne sont pas encore ouvertes.',
        'The questionnaire is available for reference. Entry and review are not yet available.')}
    </P6CoverageNotice>
    {template.themes.map(theme => <P6Accordion key={theme.id} title={english ? theme.name_en : theme.name}>
      <ol className="divide-y divide-slate-200 dark:divide-slate-700">
        {template.questions.filter(question => question.theme_id === theme.id).map(question => {
          const translation = english && template.id === 'P6ONE_HR_AUDIT' && template.version === 1
            ? hrAuditQuestionEnglish[question.code as keyof typeof hrAuditQuestionEnglish] : undefined;
          const [label, criteria, evidence] = translation ?? [
            question.question_text, question.conformity_criteria, question.evidence_examples,
          ];
          return <li key={question.id} className="space-y-2 py-3 text-sm first:pt-0 last:pb-0">
            <h3 className="font-semibold"><span className="me-2 text-xs text-slate-500">{question.code}</span>{label}</h3>
            <dl className="space-y-2">
              <div><dt className="font-medium">{t('Attendus de conformité', 'Conformity criteria')}</dt><dd>{criteria}</dd></div>
              <div><dt className="font-medium">{t('Exemples de preuves', 'Evidence examples')}</dt><dd>{evidence}</dd></div>
            </dl>
          </li>;
        })}
      </ol>
    </P6Accordion>)}
  </div>;
}

export default function HrAuditWorkspace({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = use(params);
  const english = useP6SelectorLanguage() === 'EN';
  const t: Translate = (fr, en) => english ? en : fr;
  const title = t('Audit RH', 'HR audit');
  const endpoint = `/api/organizations/${encodeURIComponent(orgId)}/quality/hr-audits`;
  const queryClient = useQueryClient();
  const [context, setContext] = useWorkspaceQuery(contextDefaults, contextAliases);
  const [typedSearch, setTypedSearch] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const search = context.search.slice(0, 120);
  const page = Math.min(100000, p6RequestedPage(context.page));

  useEffect(() => {
    if (typedSearch === null) return;
    const timeout = setTimeout(() => {
      const next = typedSearch.trim();
      if (next !== search) setContext({ search: next, page: '' });
      setTypedSearch(null);
    }, 350);
    return () => clearTimeout(timeout);
  }, [typedSearch, search, setContext]);

  const registry = useQuery({
    queryKey: ['hr-audit-registry', orgId, search, page],
    queryFn: ({ signal }) => auditRequest<AuditRegistry>(`${endpoint}?${new URLSearchParams({ search, page: String(page) })}`, { signal }),
    gcTime: 0, retry: false,
  });
  const detail = useQuery({
    queryKey: ['hr-audit-detail', orgId, context.audit],
    queryFn: ({ signal }) => auditRequest<AuditDetail>(`${endpoint}?${new URLSearchParams({ id: context.audit })}`, { signal }),
    enabled: Boolean(context.audit), gcTime: 0, retry: false,
  });
  const data = registry.isFetching || registry.isError ? undefined : registry.data;
  const record = detail.isFetching || detail.isError ? undefined : detail.data;
  const scopeLabel = t('Registre des audits RH', 'HR audit register');

  function onCreated(created: AuditDetail) {
    setCreating(false);
    setTypedSearch(null);
    setContext({ audit: created.id, search: '', page: '' });
    void queryClient.invalidateQueries({ queryKey: ['hr-audit-registry', orgId] });
  }

  return <P6PageShell>
    <P6PageHeader title={title}
      description={t('Planifier les audits du processus RH et consulter leur questionnaire.', 'Schedule HR process audits and review their questionnaire.')}
      primaryAction={data?.canCreate && <P6Button variant="primary" onClick={() => setCreating(true)}>
        {t('Planifier un audit', 'Schedule an audit')}
      </P6Button>}
      helpAction={<PageHelp title={title} content={{
        objective: t('Préparer et retrouver les audits RH d’organisation.', 'Prepare and find organization-level HR audits.'),
        audience: [t('Auditeurs habilités aux périmètres RH et Qualité.', 'Auditors authorized for HR and Quality.')],
        whenToUse: [t('Pour planifier une évaluation du processus RH.', 'When scheduling an HR process assessment.')],
        whyItMatters: t('Chaque audit conserve son propre référentiel.', 'Each audit retains its own reference.'),
        howToRead: [t('Ouvrez une ligne pour consulter le périmètre et les questions.', 'Open a row to see the scope and questions.')],
        recommendedActions: [t('Indiquez les activités et périodes dans le périmètre.', 'Name the activities and periods in the scope.')],
        commonMistakes: [t('Évitez les noms et les données personnelles dans le périmètre.', 'Avoid names and personal data in the scope.')],
        practicalExample: t('Audit annuel du recrutement prévu le 12 avril.', 'Annual recruitment audit planned for 12 April.'),
      }} />}/>
    {data && <P6KpiGroup>
      <P6KpiCard label={t('Audits', 'Audits')} value={data.total} meaning="volume" />
      <P6KpiCard label={t('Planifiés', 'Planned')} value={data.planned} meaning="review" />
      <P6KpiCard label={t('En cours', 'In progress')} value={data.inProgress} meaning="in_progress" />
      <P6KpiCard label={t('Validés ou clôturés', 'Validated or closed')} value={data.validated} meaning="completed" />
    </P6KpiGroup>}
    <P6DataTable label={scopeLabel} rows={data?.rows ?? []} contextKey="hr-audits"
      loading={registry.isFetching} error={registry.isError ? errorMessage(registry.error, t) : undefined}
      onRetry={() => void registry.refetch()} canCopy={false} canExport={false}
      selectedId={context.audit} onSelect={row => setContext({ audit: row.id })}
      searchControl={{ value: typedSearch ?? search, onChange: value => setTypedSearch(value.slice(0, 120)), rowsAlreadyFiltered: true }}
      serverPagination={data && { page: data.page, pageSize: data.pageSize, total: data.total,
        onPageChange: item => setContext({ page: item ? String(item) : '' }) }}
      columns={[
        { key: 'number', label: t('Référence', 'Reference'), value: row => row.number, sortable: false },
        { key: 'title', label: t('Intitulé', 'Title'), value: row => row.title, sortable: false },
        { key: 'date', label: t('Date prévue', 'Planned date'), value: row => row.date, sortable: false,
          displayValue: row => formatP6Date(row.date, { locale: english ? 'en' : 'fr' }) },
        { key: 'stage', label: t('Statut', 'Status'), value: row => row.stage, sortable: false,
          render: row => <AuditStage stage={row.stage} t={t} /> },
      ]}
      actions={row => <P6Button onClick={() => setContext({ audit: row.id })}>{t('Ouvrir', 'Open')}</P6Button>}
      emptyTitle={search ? t('Aucun audit trouvé', 'No matching audit') : t('Aucun audit planifié', 'No scheduled audits')}
      emptyDescription={t('Les audits autorisés apparaissent ici.', 'Authorized audits appear here.')} />
    {creating && <CreateAudit endpoint={endpoint} t={t} onClose={() => setCreating(false)} onCreated={onCreated} />}
    {context.audit && <P6Drawer onClose={() => setContext({ audit: '' })} size="large" expandable
      title={record?.title ?? title} subtitle={record?.number}
      status={record && <AuditStage stage={record.stage} t={t} />}>
      {detail.isFetching ? <P6Loading /> : record ? <AuditTemplate record={record} english={english} t={t} />
        : <P6CoverageNotice title={t('Lecture indisponible', 'Read unavailable')} tone="danger">{errorMessage(detail.error, t)}</P6CoverageNotice>}
    </P6Drawer>}
  </P6PageShell>;
}
