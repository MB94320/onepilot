'use client';

import { useP6SelectorLanguage } from '@/components/p6/p6SelectorLanguage';
import { formatP6Month } from '@/lib/p6-ui/formatters';
import { projectAbsenceView, type ProjectAbsenceSignal } from '@/lib/projects/projectAbsenceSignal';

export function ScopedProjectAbsenceSignal({ month, months, result }: {
  month: string | null;
  months: readonly string[];
  result: ProjectAbsenceSignal;
}) {
  const english = useP6SelectorLanguage() === 'EN';
  const labels = english ? {
    title: 'Absence impact on the project',
    month: 'Closed month (UTC)',
    submit: 'View month',
    observed: 'Absences reduced the project team’s capacity during this period.',
    withheld: 'No collective signal can be displayed for this period.',
    denied: 'You do not have permission to view absence impact for this project.',
    unavailable: 'The absence consultation is unavailable.',
    invalid: 'Select one of the last twelve closed months.',
  } : {
    title: 'Impact des absences sur le projet',
    month: 'Mois clôturé (UTC)',
    submit: 'Consulter le mois',
    observed: 'Les absences ont réduit la capacité de l’équipe projet sur cette période.',
    withheld: 'Aucun signal collectif ne peut être affiché pour cette période.',
    denied: 'Vous ne disposez pas du droit de consulter l’impact des absences sur ce projet.',
    unavailable: 'La consultation des absences est indisponible.',
    invalid: 'Sélectionnez un des douze derniers mois clôturés.',
  };
  const message = result.kind === 'available' ? (result.status === 'observed' ? labels.observed : labels.withheld)
    : result.kind === 'denied' ? labels.denied : result.kind === 'invalid-period' ? labels.invalid : labels.unavailable;
  return (
    <main className="space-y-4 px-4 py-4 sm:px-5 lg:px-6">
      <h1 className="text-xl font-semibold">{labels.title}</h1>
      {(result.kind === 'available' || result.kind === 'invalid-period') && (
        <form method="get" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="view" value={projectAbsenceView}/>
          <label className="grid gap-1 text-[13px]">
            {labels.month}
            <select name="month" defaultValue={month ?? months[0]} className="rounded border bg-background px-2 py-1.5">
              {months.map(value => (
                <option key={value} value={value}>{formatP6Month(value + '-01', { locale: english ? 'en' : 'fr' })}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="rounded border px-3 py-1.5 text-[13px] font-medium">{labels.submit}</button>
        </form>
      )}
      <p className="rounded-md border p-4 text-[13px]" role="status">{message}</p>
    </main>
  );
}
