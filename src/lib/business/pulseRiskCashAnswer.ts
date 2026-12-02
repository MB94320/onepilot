import { summarizeFinancePeriods, type FinancePeriod } from './financePeriods.ts';
import { financeCollectionCurrencyCode } from '../finance/collectionCurrencyCoverage.ts';
import { pulseRiskReply } from './pulseOperationalAnswer.ts';
import type { ExecutiveRisk } from '../pilotage/executiveSignals.ts';
import type { PulseBusinessReply } from './pulseFinanceAnswer.ts';
import { formatP6Currency, formatP6Month } from '../p6-ui/formatters.ts';

type Source<T> = readonly T[] | 'restricted' | 'unavailable';
type CashPeriod = FinancePeriod & { period_start: string; period_end: string };

export function pulseRiskCashReply({ language, organization, tenantSlug, project, period, risks, cash }: {
  language: 'FR' | 'EN';
  organization: string;
  tenantSlug: string;
  project: { id: string; code: string; currency: string | null };
  period: string;
  risks: Source<ExecutiveRisk>;
  cash: Source<CashPeriod>;
}): PulseBusinessReply {
  const en = language === 'EN';
  const locale = en ? 'en' : 'fr';
  const tenantPath = '/' + encodeURIComponent(tenantSlug);
  const links: PulseBusinessReply['links'] = [];
  const lines = [organization + ' · ' + project.code + ' · ' + formatP6Month(period + '-01', { locale })];
  let measured = false;

  if (risks === 'restricted') lines.push(en ? 'Risk register: access denied.' : 'Registre des risques : accès refusé.');
  else if (risks === 'unavailable') lines.push(en ? 'Risk register: source unavailable.' : 'Registre des risques : source indisponible.');
  else {
    const risk = pulseRiskReply({ language, organization, tenantPath, rows: risks, period, projectIds: [project.id] });
    lines.push(en ? 'Currently open threats with a review date in this month.' : 'Menaces actuellement ouvertes dont la date de revue est dans ce mois.');
    lines.push(...risk.answer.split('\n').slice(1));
    links.push(...risk.links);
    measured = risk.status === 'answered';
  }

  if (cash === 'restricted') lines.push(en ? 'Cash flow: access denied.' : 'Trésorerie : accès refusé.');
  else if (cash === 'unavailable') lines.push(en ? 'Cash flow: source unavailable.' : 'Trésorerie : source indisponible.');
  else {
    links.push({ href: tenantPath + '/finance/tresorerie?' + new URLSearchParams({finance_project: project.id, finance_month: period}),
      label: en ? 'Source cash periods' : 'Périodes de trésorerie sources' });
    const date = new Date(period + '-01T00:00:00Z');
    date.setUTCMonth(date.getUTCMonth() + 1, 0);
    const exact = cash.length === 1 && cash[0].period_start === period + '-01'
      && cash[0].period_end === date.toISOString().slice(0, 10);
    const currency = financeCollectionCurrencyCode(project.currency);
    if (!cash.length) lines.push(en ? 'No readable financial period for this month.' : 'Aucune période financière lisible pour ce mois.');
    else if (!exact || !currency) lines.push(en
      ? 'Cash flow cannot be compared: one exact financial month and a known currency are required.'
      : 'Trésorerie non comparable : le calcul exige un seul mois financier exact et une devise connue.');
    else {
      const { totals, net } = summarizeFinancePeriods(cash);
      const amounts = [totals.collected, totals.outflow, net];
      const labels = en ? ['Recorded receipts', 'Recorded outflows', 'Recorded net cash flow']
        : ['Encaissements enregistrés', 'Décaissements enregistrés', 'Flux net enregistré'];
      for (const [index, label] of labels.entries()) {
        lines.push(label + ' : ' + formatP6Currency(amounts[index], { locale, currency, precision: 2,
          fallback: en ? 'not provided' : 'non renseigné' }));
      }
      measured ||= net !== null;
    }
  }

  lines.push(en
    ? 'Risk review dates and the financial period are shown side by side. These sources do not attribute any cash movement to a risk.'
    : 'Les dates de revue des risques et la période financière sont présentées côte à côte. Ces sources ne permettent pas d’attribuer un flux de trésorerie à un risque.');
  return { status: measured ? 'answered' : 'insufficient', answer: lines.join('\n'), links };
}
