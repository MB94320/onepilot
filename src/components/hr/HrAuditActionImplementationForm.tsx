'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { GoldenFormField } from '@/components/golden/GoldenForms';
import { goldenInputClassName } from '@/components/golden/GoldenPage';
import { P6BusinessForm } from '@/components/p6/P6BusinessForm';
import { P6DateInput } from '@/components/p6/P6DateInput';
import { P6Button, P6CoverageNotice, P6Drawer, P6Loading } from '@/components/p6/P6Primitives';
import { qualityActionWorkflowFailures } from '@/lib/projects/qualityWorkflowValidation';

type Translate = (fr: string, en: string) => string;

export default function HrAuditActionImplementationForm({ action, url, snapshotUrl, t, onClose, onSaved }: {
  action: { id: string; number: string; title: string }; url: string; snapshotUrl: string; t: Translate;
  onClose: () => void; onSaved: () => void;
}) {
  const snapshot = useQuery({
    queryKey: ['hr-audit-implementation-snapshot', snapshotUrl],
    async queryFn({ signal }) {
      const response = await fetch(snapshotUrl, { cache: 'no-store', signal });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.actionId !== action.id || !data?.ownerId || !data?.updatedAt) throw new Error();
      return data as { updatedAt: string; ownerName: string };
    },
    staleTime: Infinity, gcTime: 0, retry: false,
  });
  const [completedOn, setCompletedOn] = useState('');
  const [result, setResult] = useState('');
  const [proof, setProof] = useState('');
  const valid = Boolean(completedOn && result.trim() && !qualityActionWorkflowFailures({
    status: 'done', source_entity_type: 'audit_response', action_category: 'corrective', proof_reference: proof,
  }).length);

  async function save() {
    if (!snapshot.data || !valid) return;
    const response = await fetch(url, {
      cache: 'no-store', method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completedOn, updatedAt: snapshot.data.updatedAt, result: result.trim(), proof: proof.trim() }),
    });
    const data = await response.json().catch(() => null);
    if (response.status === 409) throw new Error(t('L’action a changé. Fermez puis rouvrez le formulaire.',
      'The action changed. Close and reopen the form.'));
    if (response.status === 403) throw new Error(t('Votre session ne peut pas constater cette action.',
      'Your session cannot record this action.'));
    if (response.status === 400) throw new Error(t('Vérifiez la date, le résultat et la référence de preuve.',
      'Check the date, result and evidence reference.'));
    if (!response.ok || data?.actionId !== action.id || data?.status !== 'done') {
      throw new Error(t('Le constat n’a pas pu être enregistré.', 'Implementation could not be recorded.'));
    }
    onSaved();
  }

  return <P6Drawer title={t('Constater la mise en œuvre', 'Record implementation')}
    subtitle={`${action.number} · ${action.title}`} onClose={onClose}>
    {snapshot.isPending ? <P6Loading label={t('Chargement de l’action', 'Loading the action')} />
      : snapshot.isError ? <P6CoverageNotice title={t('Action indisponible', 'Action unavailable')} tone="warning"
        action={<P6Button onClick={() => void snapshot.refetch()}>{t('Réessayer', 'Retry')}</P6Button>}>
        {t('Vérifiez que l’action est ouverte et qu’un responsable est affecté.', 'Check that the action is open and has an assignee.')}
      </P6CoverageNotice>
      : <P6BusinessForm dirty={Boolean(completedOn || result || proof)} valid={valid} onCancel={onClose} onSave={save}
        submitLabel={t('Enregistrer le constat', 'Record implementation')}>
        <GoldenFormField label={t('Date de mise en œuvre', 'Implementation date')} required>
          <P6DateInput value={completedOn} onValueChange={setCompletedOn} required />
          <span className="block text-xs text-slate-500">{t('Indiquez le jour où l’action a été réalisée.',
            'Enter the date the action was implemented.')}</span>
        </GoldenFormField>
        <GoldenFormField label={t('Résultat constaté', 'Observed result')} required>
          <textarea className={goldenInputClassName + ' min-h-20 py-2'} maxLength={2000}
            value={result} onChange={event => setResult(event.target.value)} required />
          <span className="block text-xs text-slate-500">{t('Décrivez le résultat mesurable à vérifier lors de la revue.',
            'Describe the measurable result the reviewer should verify.')}</span>
        </GoldenFormField>
        <GoldenFormField label={t('Référence de preuve', 'Evidence reference')} required>
          <input className={goldenInputClassName} maxLength={250} value={proof}
            onChange={event => setProof(event.target.value)} required />
          <span className="block text-xs text-slate-500">{t('Saisissez la référence du justificatif existant utilisé pour établir ce constat.',
            'Enter the reference of the existing evidence supporting this result.')}</span>
        </GoldenFormField>
      </P6BusinessForm>}
  </P6Drawer>;
}
