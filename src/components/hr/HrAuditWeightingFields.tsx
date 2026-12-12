'use client';

import { useId } from 'react';
import { P6Accordion } from '@/components/p6/P6Primitives';
import { goldenDatasetSelectClassName } from '@/components/golden/GoldenPage';
import { hrAuditQuestions, hrAuditThemes } from '@/lib/hr/hrAuditReference';
import { hrAuditQuestionEnglish } from '@/lib/hr/hrAuditReferenceEnglish';
import { hrAuditWeights, type HrAuditWeight, type HrAuditWeighting } from '@/lib/hr/hrAuditWeighting';

type Translate = (fr: string, en: string) => string;

export default function HrAuditWeightingFields({ value, onChange, t }: {
  value: HrAuditWeighting; onChange: (value: HrAuditWeighting) => void; t: Translate;
}) {
  const hint = useId();
  return <P6Accordion title={t('Pondération des contrôles', 'Control weights')}>
    <p id={hint} className="mb-2 text-sm text-slate-600 dark:text-slate-300">
      {t('Poids 1 par défaut, 2 ou 3 pour les contrôles à renforcer. Les valeurs sont figées dans cet audit à sa création.',
        'Weight 1 is the default. Choose 2 or 3 for higher-priority controls. The values are frozen when this audit is created.')}
    </p>
    <div className="space-y-2">
      {hrAuditThemes.map(theme => <P6Accordion key={theme.id} title={t(theme.label.fr, theme.label.en)}>
        <ul className="space-y-2">
          {hrAuditQuestions.filter(question => question.themeId === theme.id).map(question => <li key={question.id}>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>{question.id} · {t(question.question, hrAuditQuestionEnglish[question.id][0])}</span>
              <select className={goldenDatasetSelectClassName + ' w-16 shrink-0'}
                aria-describedby={hint} aria-label={t('Pondération', 'Weight') + ' ' + question.id}
                value={value[question.id] ?? 1} onChange={event => {
                  const weight = Number(event.target.value) as HrAuditWeight;
                  const next = { ...value };
                  if (weight === 1) delete next[question.id];
                  else next[question.id] = weight;
                  onChange(next);
                }}>
                {hrAuditWeights.map(weight => <option key={weight} value={weight}>{weight}</option>)}
              </select>
            </label>
          </li>)}
        </ul>
      </P6Accordion>)}
    </div>
  </P6Accordion>;
}
