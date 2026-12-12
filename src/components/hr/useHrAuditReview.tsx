'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { P6Button, P6CoverageNotice, P6Modal, P6PropertyGrid } from '@/components/p6/P6Primitives';

type Translate = (fr: string, en: string) => string;
type ReviewReason = 'independence' | 'evidence' | 'finding' | 'applicability' | 'workflow';
type EligibleQuestion = { questionId: string; revision: number; reason: ReviewReason | null };
type ReviewScope = { auditId: string; canReview: boolean; questions: EligibleQuestion[] };
type ReviewSelection = {
  questionId: string; revision: number; title: string; answer: string;
  evidence: string | null; finding: string | null; comment: string | null;
};

function blockedReason(reason: ReviewReason, t: Translate) {
  switch (reason) {
    case 'independence': return t('Une autre personne doit valider cette réponse.', 'Another person must validate this response.');
    case 'evidence': return t('Renseignez une référence de preuve avant la validation.', 'Provide an evidence reference before validation.');
    case 'finding': return t('Renseignez le constat avant la validation.', 'Add the finding before validation.');
    case 'applicability': return t('Justifiez l’exclusion avant la validation.', 'Justify the exclusion before validation.');
    default: return t('Terminez la réévaluation avant la validation.', 'Complete reassessment before validation.');
  }
}

function reviewError(code: string | undefined, t: Translate) {
  switch (code) {
    case 'independence': return t('Une autre personne doit valider cette réponse.', 'Another person must validate this response.');
    case 'denied': return t('La validation indépendante n’est pas autorisée dans votre session.',
      'Independent validation is not authorized in your session.');
    case 'stale': return t('Cette réponse a changé. Fermez la revue et ouvrez sa dernière version.',
      'This response changed. Close the review and open the latest revision.');
    case 'prerequisite': return t('Vérifiez les preuves, le constat et les actions éventuelles avant de réessayer.',
      'Check the evidence, finding and any related actions before retrying.');
    default: return t('La revue est temporairement indisponible.', 'The review is temporarily unavailable.');
  }
}

export function useHrAuditReview<T extends { auditId: string }>({
  endpoint, auditId, enabled, english, onReviewed, onStale,
}: {
  endpoint: string; auditId: string; enabled: boolean; english: boolean;
  onReviewed: (state: T) => void; onStale: () => void;
}) {
  const t: Translate = (fr, en) => english ? en : fr;
  const queryClient = useQueryClient();
  const url = `${endpoint}/review?${new URLSearchParams({ id: auditId })}`;
  const key = ['hr-audit-review-scope', endpoint, auditId];
  const [selected, setSelected] = useState<ReviewSelection | null>(null);
  const scope = useQuery({
    queryKey: key,
    enabled,
    async queryFn({ signal }) {
      const result = await fetch(url, { signal, cache: 'no-store' });
      if (!result.ok) throw new Error(t('Vérification de la revue indisponible.', 'Review check unavailable.'));
      const data = await result.json() as ReviewScope;
      if (data.auditId !== auditId) throw new Error(reviewError(undefined, t));
      return data;
    },
    gcTime: 0,
    retry: false,
  });
  const review = useMutation({
    async mutationFn(selection: ReviewSelection) {
      const result = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionId: selection.questionId, revision: selection.revision }),
        cache: 'no-store',
      });
      const data = await result.json().catch(() => null);
      if (result.status === 409) {
        onStale();
        void queryClient.invalidateQueries({ queryKey: key });
      }
      if (!result.ok || data?.auditId !== auditId) throw new Error(reviewError(data?.code, t));
      return data as T;
    },
    onSuccess(data) {
      setSelected(null);
      onReviewed(data);
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const candidates = new Map(scope.data?.canReview
    ? scope.data.questions.map(item => [item.questionId, item]) : []);

  function control(selection: ReviewSelection, pendingChanges: boolean) {
    const candidate = candidates.get(selection.questionId);
    if (!candidate || candidate.revision !== selection.revision || scope.isError) return null;
    if (candidate.reason) return <p className="text-xs text-slate-500 dark:text-slate-400">{blockedReason(candidate.reason, t)}</p>;
    if (pendingChanges) return null;
    return <P6Button onClick={() => { review.reset(); setSelected(selection); }}>
      {t('Valider la réponse', 'Validate response')}
    </P6Button>;
  }

  return {
    control,
    refresh: () => void queryClient.invalidateQueries({ queryKey: key }),
    error: scope.isError && <P6CoverageNotice tone="warning"
      title={t('Vérification de la revue indisponible', 'Review check unavailable')}
      action={<P6Button onClick={() => void scope.refetch()}>{t('Réessayer', 'Retry')}</P6Button>}>
      {t('Les réponses restent consultables selon vos droits.', 'Responses remain readable according to your permissions.')}
    </P6CoverageNotice>,
    success: review.isSuccess && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">
      {t('Réponse validée.', 'Response validated.')}
    </p>,
    dialog: selected && <P6Modal open title={t('Valider cette réponse', 'Validate this response')}
      onClose={() => setSelected(null)} onConfirm={() => review.mutate(selected)}
      confirmLabel={t('Valider la réponse', 'Validate response')} loading={review.isPending}>
      <p className="text-sm font-semibold">{selected.title}</p>
      <P6PropertyGrid columns={2} items={[
        { label: t('Révision relue', 'Reviewed revision'), value: selected.revision },
        { label: t('Réponse', 'Response'), value: selected.answer },
        { label: t('Référence de preuve', 'Evidence reference'), value: selected.evidence },
        { label: t('Constat', 'Finding'), value: selected.finding },
        { label: t('Commentaire ou justification', 'Comment or justification'), value: selected.comment },
      ]} />
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {t('Votre décision est journalisée pour cette réponse et cette révision.',
          'Your decision is recorded for this response and revision.')}
      </p>
      {review.error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{review.error.message}</p>}
    </P6Modal>,
  };
}
