'use client';

import {useState} from 'react';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {financeCollectionReminderDrafts, type FinanceCollectionReminderKind, type FinanceCollectionReminderSource} from '@/lib/finance/collectionReminder';

const copy = {
  FR: {title: 'Prévisualiser une relance', template: 'Modèle de relance', subject: 'Objet', message: 'Message'},
  EN: {title: 'Preview a payment reminder', template: 'Reminder template', subject: 'Subject', message: 'Message'},
} as const;

export function FinanceCollectionReminderPreview({source, language}: {source: FinanceCollectionReminderSource; language: 'FR' | 'EN'}) {
  const [kind, setKind] = useState<FinanceCollectionReminderKind>('payment-reminder');
  const drafts = financeCollectionReminderDrafts(source, language);
  const labels = copy[language];
  const draft = drafts.find(item => item.kind === kind);
  if (!draft) return null;

  return <details className="mx-5 mt-5 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-700">
    <summary className="cursor-pointer font-semibold text-slate-950 dark:text-white">{labels.title}</summary>
    <div className="mt-3 space-y-3">
      <label className="grid max-w-sm gap-1 font-medium">
        {labels.template}
        <select className={goldenInputClassName} value={kind} onChange={event => {
          const selected = drafts.find(item => item.kind === event.currentTarget.value);
          if (selected) setKind(selected.kind);
        }}>
          {drafts.map(item => <option key={item.kind} value={item.kind}>{item.title}</option>)}
        </select>
      </label>
      <dl className="space-y-2 break-words">
        <div><dt className="font-semibold">{labels.subject}</dt><dd>{draft.subject}</dd></div>
        <div><dt className="font-semibold">{labels.message}</dt><dd className="whitespace-pre-wrap">{draft.message}</dd></div>
      </dl>
    </div>
  </details>;
}
