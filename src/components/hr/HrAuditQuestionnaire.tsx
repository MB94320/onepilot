'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GoldenFormField } from '@/components/golden/GoldenForms';
import { goldenDatasetSelectClassName, goldenInputClassName } from '@/components/golden/GoldenPage';
import { P6BusinessForm } from '@/components/p6/P6BusinessForm';
import {
  P6Accordion, P6Button, P6CoverageNotice, P6Loading, P6PropertyGrid, P6SemanticBadge,
} from '@/components/p6/P6Primitives';
import { hrAuditQuestionEnglish } from '@/lib/hr/hrAuditReferenceEnglish';
import { formatP6Number } from '@/lib/p6-ui/formatters';
import { type AuditAnswer } from '@/lib/projects/auditAssessment';
import HrAuditReportActions from './HrAuditReportActions';
import { useHrAuditReview } from './useHrAuditReview';
import { useHrAuditCorrectiveActions } from './useHrAuditCorrectiveActions';

type Translate = (fr: string, en: string) => string;
type Level = AuditAnswer | '';
type ResponseValues = { answer: Level; comment: string; evidence: string; finding: string };
type Draft = ResponseValues & { questionId: string; revision: number };
type Saved = { questionId: string; revision: number; answer: AuditAnswer; comment: string | null;
  evidence: string | null; finding: string | null; status: string };
type ResponseData = {
  auditId: string;
  canWrite: boolean;
  responses: Saved[];
  assessment: {
    applicable: number;
    answered: number;
    nonApplicableCount: number;
    provisionalScore: number | null;
    openActions: number;
  };
};
type AuditQuestion = { id: string; code: string; theme_id: string; question_text: string;
  conformity_criteria: string; evidence_examples: string };
export type HrAuditQuestionnaireRecord = {
  id: string;
  date: string;
  scope: string | null;
  template: {
    id: string;
    version: number;
    themes: { id: string; name: string; name_en: string }[];
    questions: AuditQuestion[];
  };
};

class ResponseRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const labels: Record<Level, readonly [string, string]> = {
  '': ['Non évalué', 'Not assessed'],
  yes: ['Conforme', 'Compliant'],
  partial: ['Partiellement conforme', 'Partly compliant'],
  no: ['Non conforme', 'Noncompliant'],
  na: ['Non applicable', 'Not applicable'],
};

function savedDraft(questionId: string, saved?: Saved): Draft {
  return {
    questionId, revision: saved?.revision ?? 0, answer: saved?.answer ?? '',
    comment: saved?.comment ?? '', evidence: saved?.evidence ?? '', finding: saved?.finding ?? '',
  };
}

function requestError(response: Response, body: { code?: string }, t: Translate) {
  switch (body.code) {
    case 'denied': return t('Vérifiez votre session MFA et vos droits de lecture, de modification ou de réévaluation.',
      'Check your MFA session and your permission to view, edit or reassess the response.');
    case 'stale': return t('Une réponse a changé depuis votre ouverture. Comparez vos modifications avec la dernière version.',
      'A response has changed since you opened it. Compare your changes with the latest version.');
    case 'reevaluation': return t('Renseignez une référence de preuve pour réévaluer cette réponse.',
      'Enter an evidence reference to reassess this response.');
    case 'treatment': return t('Terminez les actions liées et vérifiez leur efficacité avant de réévaluer.',
      'Complete the related actions and verify effectiveness before reassessing.');
    case 'invalid': return t('Vérifiez les réponses et justifiez chaque exclusion.', 'Check the responses and justify every exclusion.');
    default: return response.status === 404 ? t('Audit introuvable.', 'Audit not found.')
      : t('Les réponses de cet audit sont indisponibles.', 'This audit’s responses are unavailable.');
  }
}

async function auditResponses(url: string, t: Translate, request?: RequestInit): Promise<ResponseData> {
  const response = await fetch(url, { cache: 'no-store', ...request });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new ResponseRequestError(requestError(response, result ?? {}, t), response.status);
  return result as ResponseData;
}

function ResponseFields({ value, t, onChange }: { value: Draft; t: Translate; onChange: (patch: Partial<ResponseValues>) => void }) {
  const requiredJustification = value.answer === 'na';
  return <div className="space-y-2">
    <GoldenFormField label={t('Réponse', 'Response')}>
      <select className={goldenDatasetSelectClassName} value={value.answer}
        onChange={event => onChange({ answer: event.target.value as Level })}>
        <option value="" disabled={value.revision > 0}>{t(...labels[''])}</option>
        <option value="yes">{t(...labels.yes)}</option>
        <option value="partial">{t(...labels.partial)}</option>
        <option value="no">{t(...labels.no)}</option>
        <option value="na">{t(...labels.na)}</option>
      </select>
    </GoldenFormField>
    {value.answer && <div className="grid gap-3 md:grid-cols-2">
      <GoldenFormField label={t('Référence de preuve', 'Evidence reference')}>
        <input className={goldenInputClassName} maxLength={500} value={value.evidence}
          onChange={event => onChange({ evidence: event.target.value })} />
        <span className="block text-xs text-slate-500">{t('Facultatif. Indiquez une référence existante, sans joindre de données personnelles.',
          'Optional. Enter an existing reference and avoid including personal data.')}</span>
      </GoldenFormField>
      <GoldenFormField label={t('Constat', 'Finding')}>
        <input className={goldenInputClassName} maxLength={2000} value={value.finding}
          onChange={event => onChange({ finding: event.target.value })} />
        <span className="block text-xs text-slate-500">{t('Facultatif. Décrivez le résultat observé de façon factuelle.',
          'Optional. Describe the observed result factually.')}</span>
      </GoldenFormField>
      <GoldenFormField className="md:col-span-2" required={requiredJustification}
        label={requiredJustification ? t('Justification de l’exclusion', 'Exclusion justification') : t('Commentaire', 'Comment')}>
        <textarea className={goldenInputClassName + ' min-h-16 py-2'} rows={2} maxLength={2000}
          value={value.comment} onChange={event => onChange({ comment: event.target.value })} />
        <span className="block text-xs text-slate-500">{requiredJustification
          ? t('Obligatoire. Expliquez pourquoi ce contrôle ne s’applique pas au périmètre.',
            'Required. Explain why this control does not apply to the scope.')
          : t('Facultatif. Précisez le contexte du constat.', 'Optional. Describe the context of the finding.')}</span>
      </GoldenFormField>
    </div>}
  </div>;
}

export default function HrAuditQuestionnaire({ record, endpoint, orgId, english, onClose, onSaved }: {
  record: HrAuditQuestionnaireRecord; endpoint: string; orgId: string; english: boolean; onClose: () => void; onSaved: () => void;
}) {
  const t: Translate = (fr, en) => english ? en : fr;
  const queryClient = useQueryClient();
  const url = `${endpoint}/responses?${new URLSearchParams({ id: record.id })}`;
  const queryKey = ['hr-audit-responses', endpoint, record.id];
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => auditResponses(url, t, { signal }),
    gcTime: 0, retry: false, refetchOnWindowFocus: false,
  });
  const data = query.isError ? undefined : query.data;
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [savedNotice, setSavedNotice] = useState(false);
  const responses = new Map(data?.responses.map(response => [response.questionId, response]));
  const edits = Object.values(drafts);
  const review = useHrAuditReview<ResponseData>({
    endpoint, auditId: record.id, enabled: Boolean(data), english,
    onReviewed: result => { queryClient.setQueryData(queryKey, result); onSaved(); },
    onStale: () => void query.refetch(),
  });
  const corrective = useHrAuditCorrectiveActions({
    endpoint, orgId, auditId: record.id, enabled: Boolean(data), english,
    onStale: () => void query.refetch(),
    onCreated: () => { void query.refetch(); onSaved(); },
  });
  const assessment = data?.assessment;
  const locale = english ? 'en' : 'fr';
  const assessed = assessment ? assessment.answered - assessment.nonApplicableCount : 0;
  const formatScore = (value: number) => `${formatP6Number(value, { locale, precision: 1 })} %`;

  function discard(questionId: string) {
    setDrafts(previous => {
      const updated = { ...previous };
      delete updated[questionId];
      return updated;
    });
  }

  const conflicts = new Set(edits.filter(draft => {
    const latest = responses.get(draft.questionId);
    return draft.revision !== (latest?.revision ?? 0) || latest?.status === 'validated';
  }).map(draft => draft.questionId));

  async function save() {
    try {
      const result = await auditResponses(url, t, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(edits),
      });
      queryClient.setQueryData(queryKey, result);
      setDrafts({});
      setSavedNotice(true);
      review.refresh();
      onSaved();
    } catch (error) {
      if (error instanceof ResponseRequestError && error.status === 409) await query.refetch();
      throw error;
    }
  }

  function edit(questionId: string, patch: Partial<ResponseValues>) {
    setSavedNotice(false);
    setDrafts(previous => {
      const current = savedDraft(questionId, responses.get(questionId));
      const next = { ...(previous[questionId] ?? current), ...patch };
      if (patch.answer === '' && current.revision === 0
        || next.revision === current.revision && next.answer === current.answer && next.comment === current.comment
          && next.finding === current.finding && next.evidence === current.evidence) {
        const updated = { ...previous };
        delete updated[questionId];
        return updated;
      }
      return { ...previous, [questionId]: next };
    });
  }

  const questionnaire = record.template.themes.map(theme =>
    <P6Accordion key={theme.id} title={english ? theme.name_en : theme.name}>
      <ol className="divide-y divide-slate-200 dark:divide-slate-700">
        {record.template.questions.filter(question => question.theme_id === theme.id).map(question => {
          const translation = english && record.template.id === 'P6ONE_HR_AUDIT' && record.template.version === 1
            ? hrAuditQuestionEnglish[question.code as keyof typeof hrAuditQuestionEnglish] : undefined;
          const [label, criteria, evidence] = translation ?? [
            question.question_text, question.conformity_criteria, question.evidence_examples,
          ];
          const prior = responses.get(question.id);
          const value = drafts[question.id] ?? savedDraft(question.id, prior);
          const conflict = conflicts.has(question.id);
          const readOnly = !data?.canWrite || prior?.status === 'validated';
          return <li key={question.id} className="space-y-2 py-3 text-sm first:pt-0 last:pb-0">
            <h3 className="font-semibold"><span className="me-2 text-xs text-slate-500">{question.code}</span>{label}</h3>
            <dl className="space-y-2">
              <div><dt className="font-medium">{t('Attendus de conformité', 'Conformity criteria')}</dt><dd>{criteria}</dd></div>
              <div><dt className="font-medium">{t('Exemples de preuves', 'Evidence examples')}</dt><dd>{evidence}</dd></div>
            </dl>
            {conflict && <P6CoverageNotice tone="warning" title={t('Réponse modifiée depuis l’ouverture', 'Response changed since opening')}
              action={<P6Button onClick={() => discard(question.id)}>{t('Reprendre la réponse enregistrée', 'Use the saved response')}</P6Button>}>
              {t('Réponse enregistrée', 'Saved response')} · {t(...labels[prior?.answer ?? ''])}
            </P6CoverageNotice>}
            {prior?.status === 'validated' && <P6SemanticBadge
              label={t('Revue validée', 'Review validated')} semanticValue="validated" tone="success" />}
            {!readOnly ? <ResponseFields value={value} t={t} onChange={patch => edit(question.id, patch)} />
              : data && <>
                <P6SemanticBadge label={t(...labels[prior?.answer ?? ''])} tone="neutral" />
                {prior && <P6PropertyGrid columns={2} items={[
                  { label: t('Référence de preuve', 'Evidence reference'), value: prior.evidence },
                  { label: t('Constat', 'Finding'), value: prior.finding },
                  { label: prior.answer === 'na' ? t('Justification', 'Justification') : t('Commentaire', 'Comment'), value: prior.comment },
                ]} />}
              </>}
            {prior && review.control({
              questionId: prior.questionId, revision: prior.revision, title: label, answer: t(...labels[prior.answer]),
              evidence: prior.evidence, finding: prior.finding, comment: prior.comment,
            }, Boolean(drafts[question.id]))}
            {prior && corrective.control(
              { questionId: prior.questionId, revision: prior.revision, code: question.code },
              ['no','partial'].includes(prior.answer) && Boolean(prior.finding?.trim()),
              Boolean(drafts[question.id]),
            )}
          </li>;
        })}
      </ol>
    </P6Accordion>);

  return <div className="space-y-3">
    <P6PropertyGrid columns={2} items={[
      { label: t('Date prévue', 'Planned date'), value: record.date },
      { label: t('Périmètre', 'Scope'), value: record.scope },
    ]} />
    {assessment && <P6PropertyGrid columns={2} items={[
      { label: t('Conformité des réponses évaluées', 'Conformity of assessed responses'),
        value: assessment.provisionalScore === null ? t('Non évalué', 'Not assessed') : formatScore(assessment.provisionalScore) },
      { label: t('Couverture des questions applicables', 'Coverage of applicable questions'),
        value: assessment.applicable ? `${assessed} / ${assessment.applicable}` : t('Non applicable', 'Not applicable') },
      { label: t('Actions Qualité ouvertes', 'Open Quality actions'), value: assessment.openActions },
    ]} />}
    {corrective.error}
    {corrective.success}
    {corrective.form}
    {corrective.assignment}
    {review.success}
    {review.error}
    {review.dialog}
    {data && <HrAuditReportActions endpoint={endpoint} auditId={record.id} english={english} />}
    {query.isPending && <P6Loading label={t('Chargement des réponses', 'Loading responses')} />}
    {query.isError && <P6CoverageNotice title={t('Réponses indisponibles', 'Responses unavailable')} tone="warning"
      action={<P6Button onClick={() => void query.refetch()}>{t('Réessayer', 'Retry')}</P6Button>}>
      {query.error.message}
    </P6CoverageNotice>}
    {data && !data.canWrite && <P6CoverageNotice title={t('Consultation des réponses', 'Read-only responses')}>
      {t('La modification dépend de vos droits Qualité et de l’étape de cet audit.',
        'Editing depends on your Quality permissions and the audit stage.')}
    </P6CoverageNotice>}
    {savedNotice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">
      {t('Réponses enregistrées.', 'Responses saved.')}
    </p>}
    {data?.canWrite ? <P6BusinessForm dirty={edits.length > 0}
      valid={!conflicts.size && edits.every(edit => Boolean(edit.answer) && (edit.answer !== 'na' || Boolean(edit.comment.trim())))}
      disabledReason={conflicts.size ? t('Reprenez les réponses qui ont changé avant d’enregistrer.',
        'Refresh the changed responses before saving.') : undefined}
      onSave={save} onCancel={onClose} submitLabel={t('Enregistrer les réponses', 'Save responses')}>
      {questionnaire}
    </P6BusinessForm> : questionnaire}
  </div>;
}
