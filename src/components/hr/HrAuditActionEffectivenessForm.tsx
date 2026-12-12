'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { GoldenFormField } from '@/components/golden/GoldenForms';
import { goldenInputClassName } from '@/components/golden/GoldenPage';
import { P6BusinessForm } from '@/components/p6/P6BusinessForm';
import { P6DateInput } from '@/components/p6/P6DateInput';
import { P6CoverageNotice, P6Drawer, P6Loading } from '@/components/p6/P6Primitives';

type Translate = (fr: string, en: string) => string;
type Review = { actionId: string; updatedAt: string; status: string; canReview: boolean;
  completedOn: string; result: string; proof: string | null };

export default function HrAuditActionEffectivenessForm({ action, url, t, onClose, onSaved }: {
  action: { id: string; number: string; title: string }; url: string; t: Translate;
  onClose: () => void; onSaved: (closed: boolean) => void;
}) {
  const snapshot = useQuery({
    queryKey: ['hr-audit-effectiveness', url],
    async queryFn({ signal }) {
      const response = await fetch(url, { cache: 'no-store', signal });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.actionId !== action.id) throw new Error();
      return data as Review;
    },
    staleTime: Infinity, gcTime: 0, retry: false,
  });
  const [reviewedOn, setReviewedOn] = useState('');
  const [decision, setDecision] = useState('');
  const [comment, setComment] = useState('');
  const valid = Boolean(reviewedOn && decision);

  async function save() {
    if (!snapshot.data?.canReview || !valid) return;
    const response = await fetch(url, {
      method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewedOn, updatedAt: snapshot.data.updatedAt, decision, comment: comment.trim() }),
    });
    const data = await response.json().catch(() => null);
    if (response.status === 409) throw new Error(t('L’action ou sa décision a changé. Rouvrez la revue.',
      'The action or its decision changed. Reopen the review.'));
    if (response.status === 403) throw new Error(t('La revue nécessite un approbateur Qualité distinct de l’auteur du constat.',
      'A Quality approver other than the implementation author must review this action.'));
    if (response.status === 400) throw new Error(t('Vérifiez la décision et la date de revue par rapport au constat.',
      'Check the review decision and date against the recorded implementation.'));
    if (!response.ok || data?.actionId !== action.id || data?.effectiveness !== decision) {
      throw new Error(t('La décision n’a pas pu être enregistrée.', 'The decision could not be recorded.'));
    }
    onSaved(data.status === 'closed');
  }

  return <P6Drawer title={t('Vérifier l’efficacité', 'Review effectiveness')}
    subtitle={`${action.number} · ${action.title}`} onClose={onClose}>
    {snapshot.isPending ? <P6Loading label={t('Chargement du constat', 'Loading implementation')} />
      : snapshot.isError || !snapshot.data?.canReview
        ? <P6CoverageNotice tone="warning" title={t('Revue indisponible', 'Review unavailable')}>
          {t('La revue exige un constat de mise en œuvre et un approbateur Qualité distinct.',
            'Review requires recorded implementation and a separate Quality approver.')}
        </P6CoverageNotice>
        : <P6BusinessForm dirty={Boolean(reviewedOn || decision || comment)} valid={valid}
          onCancel={onClose} onSave={save} submitLabel={t('Enregistrer la décision', 'Record decision')}>
          <dl className="space-y-2 text-sm">
            <div><dt className="font-medium">{t('Date de mise en œuvre', 'Implementation date')}</dt><dd>{snapshot.data.completedOn}</dd></div>
            <div><dt className="font-medium">{t('Résultat constaté', 'Observed result')}</dt><dd>{snapshot.data.result}</dd></div>
            {snapshot.data.proof && <div><dt className="font-medium">{t('Référence de preuve', 'Evidence reference')}</dt><dd>{snapshot.data.proof}</dd></div>}
          </dl>
          <GoldenFormField label={t('Date de la revue', 'Review date')} required>
            <P6DateInput value={reviewedOn} onValueChange={setReviewedOn} required />
            <span className="block text-xs text-slate-500">{t('Choisissez une date entre le constat et aujourd’hui.',
              'Choose a date between implementation and today.')}</span>
          </GoldenFormField>
          <GoldenFormField label={t('Décision', 'Decision')} required>
            <select className={goldenInputClassName} value={decision} onChange={event => setDecision(event.target.value)} required>
              <option value="">{t('Choisir une décision', 'Choose a decision')}</option>
              <option value="effective">{t('Efficace · clôturer l’action', 'Effective · close the action')}</option>
              <option value="ineffective">{t('Inefficace · laisser l’action ouverte', 'Ineffective · keep the action open')}</option>
            </select>
          </GoldenFormField>
          <GoldenFormField label={t('Commentaire de revue', 'Review comment')}>
            <textarea className={goldenInputClassName + ' min-h-20 py-2'} value={comment} maxLength={2000}
              onChange={event => setComment(event.target.value)} />
            <span className="block text-xs text-slate-500">{t('Indiquez les éléments observés lors de la revue.',
              'Describe what was observed during the review.')}</span>
          </GoldenFormField>
        </P6BusinessForm>}
  </P6Drawer>;
}
