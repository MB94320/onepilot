'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GoldenFormField } from '@/components/golden/GoldenForms';
import { goldenInputClassName, goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';
import { P6BusinessForm } from '@/components/p6/P6BusinessForm';
import { P6GovernedBadge } from '@/components/p6/P6BusinessBadge';
import { qualityNcLabel } from '@/components/quality/qualityNcCopy';
import { P6DateInput } from '@/components/p6/P6DateInput';
import { P6Button, P6CoverageNotice, P6Drawer } from '@/components/p6/P6Primitives';
import { executiveQualityActionHref } from '@/lib/pilotage/executiveSignals';
import { formatP6Date } from '@/lib/p6-ui/formatters';
import HrAuditActionOwnerForm from './HrAuditActionOwnerForm';
import HrAuditActionImplementationForm from './HrAuditActionImplementationForm';
import HrAuditActionEffectivenessForm from './HrAuditActionEffectivenessForm';

type Translate = (fr: string, en: string) => string;
type Selection = { questionId: string; revision: number; code: string };
type Action = { id: string; questionId: string; number: string; title: string; dueDate: string | null;
  owner: string | null; status: string; effective?: boolean; canReview?: boolean };
type ActionList = { auditId: string; canCreate: boolean; actions: Action[] };

function message(code: string | undefined, t: Translate) {
  switch (code) {
    case 'denied': return t('La création nécessite les droits RH Reporting et Qualité sur cet écart.',
      'Creating an action requires HR Reporting and Quality permissions for this finding.');
    case 'stale': return t('Le constat a changé. Fermez le formulaire et ouvrez sa dernière version.',
      'This finding changed. Close the form and open its latest revision.');
    case 'conflict': return t('Cette action existe déjà. Relisez le registre avant de continuer.',
      'This action already exists. Review the register before continuing.');
    case 'invalid': return t('Vérifiez l’intitulé, l’échéance et le résultat attendu.',
      'Check the title, due date and expected result.');
    default: return t('Les actions correctives sont temporairement indisponibles.', 'Corrective actions are temporarily unavailable.');
  }
}

class ActionRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function actionRequest(url: string, auditId: string, t: Translate, options?: RequestInit): Promise<ActionList> {
  const result = await fetch(url, { cache: 'no-store', ...options });
  const data = await result.json().catch(() => null);
  if (!result.ok || data?.auditId !== auditId) throw new ActionRequestError(message(data?.code, t), result.status);
  return data as ActionList;
}

function ActionForm({ selection, url, auditId, t, onClose, onCreated, onStale }: {
  selection: Selection; url: string; auditId: string; t: Translate; onClose: () => void;
  onCreated: (data: ActionList) => void; onStale: () => void;
}) {
  const initialTitle = t(`Traiter l’écart ${selection.code}`, `Address finding ${selection.code}`);
  const [title, setTitle] = useState(initialTitle);
  const [date, setDate] = useState('');
  const [expected, setExpected] = useState('');
  const attempt = useRef<{ payload: string; id: string } | null>(null);

  async function save() {
    const payload = {
      questionId: selection.questionId, revision: selection.revision,
      title: title.trim(), dueDate: date, expected: expected.trim(),
    };
    const exact = JSON.stringify(payload);
    if (attempt.current?.payload !== exact) attempt.current = { payload: exact, id: crypto.randomUUID() };
    try {
      onCreated(await actionRequest(url, auditId, t, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, id: attempt.current.id }),
      }));
    } catch (error) {
      if (error instanceof ActionRequestError && error.status === 409) onStale();
      throw error;
    }
  }

  return <P6Drawer title={t('Créer une action corrective', 'Create a corrective action')}
    subtitle={`${selection.code} · ${t('Révision', 'Revision')} ${selection.revision}`} onClose={onClose}>
    <P6BusinessForm dirty={Boolean(date || expected || title !== initialTitle)} valid={Boolean(title.trim() && date && expected.trim())}
      onCancel={onClose} onSave={save} submitLabel={t('Créer l’action', 'Create action')}>
      <GoldenFormField label={t('Intitulé', 'Title')} required>
        <input className={goldenInputClassName} maxLength={200} required value={title}
          onChange={event => setTitle(event.target.value)} />
        <span className="block text-xs text-slate-500">{t('Décrivez l’action sans mentionner de données individuelles.',
          'Describe the action without including individual employee data.')}</span>
      </GoldenFormField>
      <GoldenFormField label={t('Échéance', 'Due date')} required>
        <P6DateInput value={date} onValueChange={setDate} required />
        <span className="block text-xs text-slate-500">{t('Indiquez la date prévue pour terminer l’action.',
          'Enter the planned completion date.')}</span>
      </GoldenFormField>
      <GoldenFormField label={t('Résultat attendu', 'Expected result')} required>
        <textarea className={goldenInputClassName + ' min-h-20 py-2'} rows={3} maxLength={2000}
          value={expected} onChange={event => setExpected(event.target.value)} required />
        <span className="block text-xs text-slate-500">{t('Précisez le résultat que le responsable devra vérifier.',
          'Describe the outcome for the assignee to verify.')}</span>
      </GoldenFormField>
    </P6BusinessForm>
  </P6Drawer>;
}

export function useHrAuditCorrectiveActions({
  endpoint, orgId, auditId, enabled, english, onStale, onCreated,
}: {
  endpoint: string; orgId: string; auditId: string; enabled: boolean; english: boolean;
  onStale: () => void; onCreated: () => void;
}) {
  const t: Translate = (fr, en) => english ? en : fr;
  const queryClient = useQueryClient();
  const url = `${endpoint}/actions?${new URLSearchParams({ id: auditId })}`;
  const queryKey = ['hr-audit-corrective-actions', endpoint, auditId];
  const [selected, setSelected] = useState<Selection | null>(null);
  const [created, setCreated] = useState(false);
  const [assigning, setAssigning] = useState<Action | null>(null);
  const [assigned, setAssigned] = useState(false);
  const [implementing, setImplementing] = useState<Action | null>(null);
  const [implemented, setImplemented] = useState(false);
  const [reviewing, setReviewing] = useState<Action | null>(null);
  const [reviewResult, setReviewResult] = useState<'closed' | 'open' | null>(null);
  const query = useQuery({
    queryKey,
    enabled,
    queryFn: ({ signal }) => actionRequest(url, auditId, t, { signal }),
    gcTime: 0,
    retry: false,
  });
  const data = query.isError ? undefined : query.data;
  const actions = new Map<string, Action[]>();
  for (const action of data?.actions ?? []) {
    const list = actions.get(action.questionId) ?? [];
    list.push(action);
    actions.set(action.questionId, list);
  }

  function control(selection: Selection, actionable: boolean, pendingChanges: boolean) {
    const list = actions.get(selection.questionId) ?? [];
    const canCreate = data?.canCreate && actionable && !pendingChanges;
    if (!list.length && !canCreate) return null;
    return <section aria-label={t('Actions correctives', 'Corrective actions')} className="space-y-2">
      {list.length > 0 && <ul className="space-y-1">
        {list.map(action => {
          const href = executiveQualityActionHref(orgId, { id: action.id, projectId: null });
          return <li key={action.id} className="flex flex-wrap items-center gap-2">
            {href ? <Link className={goldenSecondaryButtonClassName} href={href} target="_blank" rel="noopener"
              prefetch={false}>{action.number} · {action.title}</Link> : <span>{action.number} · {action.title}</span>}
            <P6GovernedBadge reference="action_status" value={action.status} displayLabel={qualityNcLabel('action_status',action.status,english)} />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {action.owner ?? t('Responsable à affecter', 'Assignee to be assigned')}
              {action.dueDate && ` · ${formatP6Date(action.dueDate, { locale: english ? 'en' : 'fr' })}`}
            </span>
            {data?.canCreate && !['done', 'completed', 'closed', 'cancelled', 'archived'].includes(action.status)
              && <P6Button onClick={() => { setImplemented(false); setAssigned(false); setAssigning(action); }}>
                {action.owner ? t('Modifier le responsable', 'Change owner') : t('Affecter un responsable', 'Assign an owner')}
              </P6Button>}
            {data?.canCreate && action.owner && ['draft', 'open', 'todo', 'planned', 'active', 'in_progress', 'pending', 'on_hold', 'blocked', 'review'].includes(action.status)
              && <P6Button onClick={() => { setImplemented(false); setImplementing(action); }}>
                {t('Constater la mise en œuvre', 'Record implementation')}
              </P6Button>}
            {action.canReview && <P6Button onClick={() => { setReviewResult(null); setReviewing(action); }}>
              {t('Vérifier l’efficacité', 'Review effectiveness')}
            </P6Button>}
          </li>;
        })}
      </ul>}
      {canCreate && <P6Button onClick={() => { setCreated(false); setSelected(selection); }}>
        {t('Créer une action corrective', 'Create corrective action')}
      </P6Button>}
    </section>;
  }

  return {
    control,
    forQuestion: (id: string) => actions.get(id) ?? [],
    error: query.isError && <P6CoverageNotice tone="warning" title={t('Actions correctives indisponibles', 'Corrective actions unavailable')}
      action={<P6Button onClick={() => void query.refetch()}>{t('Réessayer', 'Retry')}</P6Button>}>
      {query.error.message}
    </P6CoverageNotice>,
    success: (created || assigned || implemented || reviewResult) && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">
      {reviewResult === 'closed' ? t('Efficacité vérifiée et action clôturée.', 'Effectiveness verified and action closed.')
        : reviewResult === 'open' ? t('Décision enregistrée. L’action reste ouverte.', 'Decision recorded. The action stays open.')
        : implemented ? t('Mise en œuvre enregistrée. La revue d’efficacité reste à réaliser.', 'Implementation recorded. Effectiveness review is pending.')
        : assigned ? t('Responsable affecté dans le registre Qualité.', 'Owner assigned in the Quality register.')
        : t('Action corrective créée dans le registre Qualité.', 'Corrective action created in the Quality register.')}
    </p>,
    assignment: reviewing ? <HrAuditActionEffectivenessForm key={reviewing.id} action={reviewing}
      url={`${endpoint}/actions/effectiveness?${new URLSearchParams({ id: auditId, action: reviewing.id })}`}
      t={t} onClose={() => setReviewing(null)} onSaved={closed => {
        setReviewing(null);
        setReviewResult(closed ? 'closed' : 'open');
        void queryClient.invalidateQueries({ queryKey });
        onCreated();
      }} /> : implementing ? <HrAuditActionImplementationForm key={implementing.id} action={implementing}
      url={`${endpoint}/actions/implementation?${new URLSearchParams({ id: auditId, action: implementing.id })}`}
      snapshotUrl={`${endpoint}/actions/owner?${new URLSearchParams({ id: auditId, action: implementing.id })}`}
      t={t} onClose={() => setImplementing(null)} onSaved={() => {
        setImplementing(null);
        setImplemented(true);
        void queryClient.invalidateQueries({ queryKey });
      }} /> : assigning && <HrAuditActionOwnerForm key={assigning.id} action={assigning}
      url={`${endpoint}/actions/owner?${new URLSearchParams({ id: auditId, action: assigning.id })}`}
      t={t} onClose={() => setAssigning(null)} onSaved={result => {
        queryClient.setQueryData<ActionList>(queryKey, old => old
          ? { ...old, actions: old.actions.map(action => action.id === result.actionId
            ? { ...action, owner: result.ownerName } : action) } : old);
        setAssigning(null);
        setAssigned(true);
        void queryClient.invalidateQueries({ queryKey });
      }} />,
    form: selected && <ActionForm selection={selected} url={url} auditId={auditId} t={t}
      onClose={() => setSelected(null)} onStale={onStale} onCreated={data => {
        queryClient.setQueryData(queryKey, data);
        setSelected(null);
        setCreated(true);
        onCreated();
      }} />,
  };
}
