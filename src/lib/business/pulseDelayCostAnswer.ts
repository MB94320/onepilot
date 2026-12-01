import { dateDay } from './calendar.ts';
import { deliveryEffectiveDate } from './deliveryDate.ts';
import { financePeriodActualCost } from './financePeriods.ts';
import type { PulseBusinessReply } from './pulseFinanceAnswer.ts';
import { formatP6Currency, formatP6Date, formatP6Month, formatP6Number } from '../p6-ui/formatters.ts';
import { performanceOverduePlanning } from '../projects/projectPerformanceSources.ts';

type Source<T> = readonly T[] | 'restricted' | 'unavailable';
type PlanningRow = { status: string; planned_date: string; forecast_date?: string | null;
  replanned_date?: string | null; actual_date?: string | null; actual_delivery_date?: string | null;
  accepted_date?: string | null };
type CostRow = { period_start: string; period_end: string; actual_cost: unknown };

function planningCoverage(rows: readonly PlanningRow[], period: string, today: string, kind: 'milestone' | 'deliverable') {
  const relevant = rows.flatMap(row => {
    if (['cancelled', 'canceled', 'annulé', 'annule'].includes(row.status.trim().toLowerCase())) return [];
    const due = kind === 'deliverable' ? deliveryEffectiveDate(row) : row.forecast_date ?? row.planned_date;
    if (!due?.startsWith(period + '-')) return [];
    return [{ row, due }];
  });
  const overdue = performanceOverduePlanning(relevant.map(({row}) => row), today, kind);
  const completedLate = relevant.filter(({row,due}) => {
    const actual = kind === 'milestone' ? row.actual_date : row.actual_delivery_date;
    if (!actual) return false;
    try {
      return dateDay(due) < dateDay(actual) && dateDay(actual) <= dateDay(today);
    } catch { return false; }
  }).length;
  return { total: relevant.length, overdue, completedLate };
}

export function pulseDelayCostReply({ language, organization, tenantSlug, project, period, today, milestones, deliveries, costs }: {
  language: 'FR' | 'EN'; organization: string; tenantSlug: string;
  project: { id: string; code: string; currency: string | null }; period: string; today: string;
  milestones: Source<PlanningRow>; deliveries: Source<PlanningRow>; costs: Source<CostRow>;
}): PulseBusinessReply {
  const locale = language === 'EN' ? 'en' : 'fr';
  const en = locale === 'en';
  const number = (value: number) => formatP6Number(value, { locale });
  const linkRoot = '/' + encodeURIComponent(tenantSlug);
  const projectPath = linkRoot + '/projects/' + encodeURIComponent(project.id);
  const links: PulseBusinessReply['links'] = [];
  let measuredSources = 0;
  let planningAvailable = false;
  function timing(source: Source<PlanningRow>, kind: 'milestone' | 'deliverable', label: string) {
    if (source === 'restricted') return label + (en ? ': access denied.' : ' : accès refusé.');
    if (source === 'unavailable') return label + (en ? ': source unavailable.' : ' : source indisponible.');
    planningAvailable = true;
    const { total, overdue, completedLate } = planningCoverage(source, period, today, kind);
    if (!total) return label + (en ? ': no deadlines visible in this month.' : ' : aucune échéance visible sur ce mois.');
    measuredSources++;
    return label + (en
      ? ': ' + number(total) + ' scheduled, ' + number(overdue) + ' still overdue, ' + number(completedLate) + ' completed late.'
      : ' : ' + number(total) + ' prévus, ' + number(overdue) + ' toujours en retard, ' + number(completedLate) + ' réalisés en retard.');
  }
  const lines = [
    organization + ' · ' + project.code + ' · ' + formatP6Month(period + '-01', { locale }),
    timing(milestones, 'milestone', en ? 'Milestones' : 'Jalons'),
    timing(deliveries, 'deliverable', en ? 'Deliverables' : 'Livrables'),
  ];
  if (planningAvailable) {
    links.push({ href: projectPath + '?view=planning', label: en ? 'Project planning' : 'Planning du projet' });
    lines.push(en
      ? 'Deadline month uses current forecast or rescheduled dates when available. Status checked on ' + formatP6Date(today, { locale }) + '.'
      : 'Le mois d’échéance utilise les dates prévisionnelles ou replanifiées lorsqu’elles existent. État observé au ' + formatP6Date(today, { locale }) + '.');
  }

  if (costs === 'restricted') lines.push(en ? 'Actual cost: access denied.' : 'Coût réel : accès refusé.');
  else if (costs === 'unavailable') lines.push(en ? 'Actual cost: source unavailable.' : 'Coût réel : source indisponible.');
  else {
    links.push({ href: linkRoot + '/finance/marges?' + new URLSearchParams({finance_project: project.id, finance_month: period}),
      label: en ? 'Financial periods: actual cost' : 'Périodes financières : coût réel' });
    const date = new Date(period + '-01T00:00:00Z');
    date.setUTCMonth(date.getUTCMonth() + 1, 0);
    const exactMonth = costs.length === 1 && costs[0].period_start === period + '-01'
      && costs[0].period_end === date.toISOString().slice(0, 10);
    const actual = exactMonth ? financePeriodActualCost(costs[0]) : null;
    const currency = project.currency?.trim();
    if (actual !== null && currency && /^[A-Z]{3}$/.test(currency)) {
      measuredSources++;
      const amount = formatP6Currency(actual, { currency, locale });
      lines.push(en ? 'Recorded actual cost for the financial period: ' + amount + '.' : 'Coût réel enregistré pour la période financière : ' + amount + '.');
    } else {
      lines.push(!costs.length ? (en ? 'No financial period was found.' : 'Aucune période financière trouvée.')
        : (en ? 'Actual cost not confirmed: an exact financial month and a recorded amount and currency are required.'
          : 'Coût réel non confirmé : un mois financier exact, un montant enregistré et une devise sont requis.'));
    }
  }
  lines.push(en
    ? 'The financial period is shown alongside the deadlines. It does not measure delay-attributable cost or certify closing.'
    : 'La période financière est présentée en regard des échéances. Elle ne mesure pas un coût imputable aux retards et ne certifie pas la clôture.');
  return { status: measuredSources ? 'answered' : 'insufficient', answer: lines.join('\n'), links };
}
