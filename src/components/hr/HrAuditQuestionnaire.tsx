'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { P6BusinessForm } from '@/components/p6/P6BusinessForm';
import {
  P6Button, P6CoverageNotice, P6Loading, P6PropertyGrid,
} from '@/components/p6/P6Primitives';
import { formatP6Number } from '@/lib/p6-ui/formatters';
import HrAuditMatrix, { type HrAuditMatrixTemplate, type MatrixSaved, type MatrixValues } from './HrAuditMatrix';
import HrAuditReportActions from './HrAuditReportActions';
import { useHrAuditReview } from './useHrAuditReview';
import { useHrAuditCorrectiveActions } from './useHrAuditCorrectiveActions';

type Translate = (fr: string, en: string) => string;
type Draft = MatrixValues & { questionId: string; revision: number };
type ResponseData = {
  auditId: string;
  canWrite: boolean;
  responses: MatrixSaved[];
  assessment: {
    applicable: number;
    answered: number;
    nonApplicableCount: number;
    provisionalScore: number | null;
    score?: number | null;
    criticalQuestions?: number;
    openActions: number;
    overdueActions?: number;
    effectiveActions?: number;
  };
};
export type HrAuditQuestionnaireRecord = { id: string; date: string; scope: string | null; template: HrAuditMatrixTemplate };

class ResponseRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const labels = {
  yes: ['OUI', 'YES'], partial: ['PARTIEL', 'PARTIAL'], no: ['NON', 'NO'], na: ['N/A', 'N/A'],
} as const;

function savedDraft(questionId: string, saved?: MatrixSaved): Draft {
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

  function edit(questionId: string, patch: Partial<MatrixValues>) {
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

  const questionnaire = <HrAuditMatrix template={record.template} responses={responses} english={english}
    related={corrective.forQuestion}
    row={id => {
      const prior = responses.get(id);
      const value = drafts[id] ?? savedDraft(id, prior);
      return {
        value, revision: value.revision, readOnly: !data?.canWrite || prior?.status === 'validated',
        conflict: conflicts.has(id), onChange: patch => edit(id, patch), discard: () => discard(id),
      };
    }}
    renderReview={(id, label) => {
      const prior = responses.get(id);
      return prior && review.control({
        questionId: id, revision: prior.revision, title: label, answer: t(labels[prior.answer][0], labels[prior.answer][1]),
        evidence: prior.evidence, finding: prior.finding, comment: prior.comment,
      }, Boolean(drafts[id]));
    }}
    renderCorrective={id => {
      const prior = responses.get(id);
      const question = record.template.questions.find(item => item.id === id);
      return prior && question && corrective.control(
        { questionId: id, revision: prior.revision, code: question.code },
        ['no','partial'].includes(prior.answer) && Boolean(prior.finding?.trim()), Boolean(drafts[id]),
      );
    }} />;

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
      { label: t('Score global', 'Overall score'), value: assessment.score == null
        ? t('Évaluation incomplète', 'Assessment incomplete') : formatScore(assessment.score) },
      { label: t('Écarts critiques', 'Critical gaps'), value: assessment.criticalQuestions ?? '—' },
      { label: t('Actions Qualité ouvertes', 'Open Quality actions'), value: assessment.openActions },
      { label: t('Actions en retard', 'Overdue actions'), value: assessment.overdueActions ?? '—' },
      { label: t('Actions efficaces', 'Effective actions'), value: assessment.effectiveActions ?? '—' },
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
