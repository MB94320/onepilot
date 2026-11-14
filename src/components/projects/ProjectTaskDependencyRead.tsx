import {P6Button, P6SectionCard} from '@/components/p6/P6Primitives';
import {formatP6Number} from '@/lib/p6-ui/formatters';
import type {ProjectTaskDependencyData} from './projectTaskDependencyScope';

const copy = {
  en: {
    title: 'Task dependencies',
    predecessor: 'Predecessors',
    successor: 'Successors',
    empty: 'No visible links in this direction.',
    back: 'Back to the previous task',
    open: 'Open linked task',
    lag: 'Lag in days',
    unknown: 'Not provided',
    critical: 'Marked critical',
    types: {FS:'Finish to start', SS:'Start to start', FF:'Finish to finish', SF:'Start to finish'},
  },
  fr: {
    title: 'Dépendances de la tâche',
    predecessor: 'Prédécesseurs',
    successor: 'Successeurs',
    empty: 'Aucun lien visible dans ce sens.',
    back: 'Revenir à la tâche précédente',
    open: 'Ouvrir la tâche liée',
    lag: 'Décalage en jours',
    unknown: 'Non renseigné',
    critical: 'Marqué critique',
    types: {FS:'Fin vers début', SS:'Début vers début', FF:'Fin vers fin', SF:'Début vers fin'},
  },
} as const;

export function ProjectTaskDependencyRead({data, locale, onOpenTask, onReturnTask}: {
  data: ProjectTaskDependencyData;
  locale: 'en' | 'fr';
  onOpenTask: (id: string) => void;
  onReturnTask: (id: string) => void;
}) {
  const labels = copy[locale];
  const returnTask = data.returnTask;
  return <P6SectionCard title={labels.title}>
    {returnTask && <P6Button className="mb-3 max-w-full whitespace-normal text-left" onClick={() => onReturnTask(returnTask.taskId)}>
      {[labels.back, returnTask.taskLabel].filter(Boolean).join(' · ')}
    </P6Button>}
    <div className="grid gap-3 sm:grid-cols-2">
      {([['predecessor', data.predecessors], ['successor', data.successors]] as const).map(([direction, links]) =>
        <div key={direction} className="min-w-0 space-y-2">
          <h4 className="text-sm font-semibold">{labels[direction]}</h4>
          {!links.length && <p className="text-sm">{labels.empty}</p>}
          {links.length > 0 && <ul className="space-y-2">
            {links.map(link => {
              const type = link.type && Object.hasOwn(labels.types, link.type)
                ? labels.types[link.type as keyof typeof labels.types] : labels.unknown;
              const lag = link.lagDays === null ? labels.unknown : formatP6Number(link.lagDays, {locale, precision:0});
              return <li key={link.id} className="space-y-1 rounded-md border p-2">
                <P6Button variant="ghost" className="max-w-full whitespace-normal text-left" onClick={() => onOpenTask(link.taskId)}>
                  {link.taskLabel || labels.open}
                </P6Button>
                <p className="text-sm">{type} · {labels.lag} {lag}{link.critical && <> · {labels.critical}</>}</p>
              </li>;
            })}
          </ul>}
        </div>,
      )}
    </div>
  </P6SectionCard>;
}
