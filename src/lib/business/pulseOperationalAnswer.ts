import { assistantProjectReference } from './assistantProjectFacts.ts';
import { executiveRiskHref, executiveRiskWithEvidence, type ExecutiveRisk } from '../pilotage/executiveSignals.ts';
import { formatP6Date, formatP6Month, formatP6Number } from '../p6-ui/formatters.ts';
import { staffingCapacityPeriod, type StaffingCapacityTotals } from '../projects/staffingCapacityTotals.ts';
import { riskCriticalityEntry } from './taxonomies.ts';
import type { PulseBusinessInput, PulseBusinessReply } from './pulseFinanceAnswer.ts';

export function pulseCapacityDateRange(question: string) {
  const dates = question.match(/\b\d{4}-\d{2}-\d{2}\b/g);
  if (!dates) return null;
  if (dates.length !== 2 || !staffingCapacityPeriod(dates[0], dates[1])) return false;
  return { from: dates[0], to: dates[1] };
}

export function pulseProjectReferenceMatches(project: { id: string; code: string }, reference: string) {
  const safe = assistantProjectReference(reference)?.toUpperCase();
  return safe === project.id.toUpperCase() || safe === project.code.toUpperCase();
}

export function pulseRiskReply(input: {
  language: PulseBusinessInput['language']; organization: string; tenantPath: string;
  rows: readonly ExecutiveRisk[]; period: string | null; projectIds: readonly string[];
}): PulseBusinessReply {
  const { language, organization, tenantPath, rows, period, projectIds } = input;
  const english = language === 'EN';
  const filter = new URLSearchParams({ view: 'pilotage' });
  if (projectIds.length === 1) filter.set('projectId', projectIds[0]);
  const links = [{ href: tenantPath + '/qualite/risques?' + filter, label: english ? 'Risk register' : 'Registre des risques' }];
  const ranked = executiveRiskWithEvidence(rows, 1).evidence;
  const critical = executiveRiskWithEvidence(rows).evidence.confirmedCount;
  const time = period
    ? (english ? 'review dates in ' : 'dates de revue en ') + formatP6Month(period + '-01', { locale: english ? 'en' : 'fr' })
    : english ? 'current risk register' : 'registre actuel';
  const title = organization + ' · ' + time;
  const scope = english
    ? 'Scope limited to readable threats and projects. It does not establish full portfolio coverage.'
    : 'Ce bilan couvre les menaces et les projets lisibles par votre session. La couverture du portefeuille entier reste à confirmer.';
  if (!ranked.confirmedCount) {
    const empty = english
      ? 'No readable open threat has a confirmed score in this selection. Check the risk review dates, scope and unassessed entries.'
      : 'Aucune menace ouverte lisible ne dispose d’un score confirmé dans cette sélection. Vérifiez les dates de revue, le périmètre et les risques non évalués.';
    return { status: 'insufficient', answer: [title, empty, scope].join('\n'), links };
  }
  const projects = new Set(rows.map(row => row.project_id)).size;
  const counts = english
    ? `${ranked.confirmedCount} evaluated open threat(s) in the readable records from ${projects} project(s), including ${critical} reaching the critical threshold (8/16).`
    : `${ranked.confirmedCount} menace(s) ouverte(s) évaluée(s) parmi les lignes lisibles de ${projects} projet(s), dont ${critical} atteignant le seuil critique (8/16).`;
  const leaders = ranked.risks.slice(0, 3).map(risk => {
    const href = executiveRiskHref(tenantPath.slice(1), risk);
    if (href) links.push({ href, label: risk.code });
    const canonicalLabel = riskCriticalityEntry(risk.score).label;
    const label = english ? ({ Inacceptable: 'Unacceptable', Critique: 'Critical', Significatif: 'Significant', Négligeable: 'Minor' } as Record<string, string>)[canonicalLabel] ?? canonicalLabel : canonicalLabel;
    return `${risk.code} · ${risk.title} · ${risk.score}/16 (${label})`;
  });
  const unqualified = ranked.unqualifiedCount
    ? english
      ? `${ranked.unqualifiedCount} readable record(s) could not be ranked. Review their status or assessment.`
      : `${ranked.unqualifiedCount} ligne(s) lisible(s) restent hors classement. Vérifiez leur statut ou leur évaluation.`
    : null;
  return { status: 'answered', answer: [title, counts, ...leaders, unqualified, scope].filter(Boolean).join('\n'), links };
}

export function pulseCapacityReply(input: {
  language: PulseBusinessInput['language']; organization: string; tenantPath: string;
  project: { id: string; code: string }; metrics: StaffingCapacityTotals;
}): PulseBusinessReply {
  const { language, organization, tenantPath, project, metrics } = input;
  const english = language === 'EN';
  const locale = english ? 'en' : 'fr';
  const date = (value: string) => formatP6Date(value, { locale });
  const time = date(metrics.periodStart) + ' – ' + date(metrics.periodEnd);
  const scope = english
    ? 'Scope: staffing projection for this project over the selected dates. Organisation-wide capacity needs a consolidated view with each shared resource counted once.'
    : 'Périmètre : projection de staffing pour ce projet aux dates indiquées. La capacité de l’organisation exige une vue consolidée qui compte chaque ressource partagée une seule fois.';
  const params = new URLSearchParams({ capacity_from: metrics.periodStart, capacity_to: metrics.periodEnd });
  const links = [{href: tenantPath + '/projects/' + encodeURIComponent(project.id) + '/ressources?' + params, label: english ? 'Project staffing source' : 'Source Staffing du projet'}];
  const missing = english ? 'not available' : 'non disponible';
  const hours = (value: number | null) => value === null ? missing : formatP6Number(value, { locale, precision: 2 }) + ' h';
  const summary = metrics.status === 'empty'
    ? [english ? 'The staffing source returned no eligible assignments for these dates.' : 'La source de staffing ne retourne aucune affectation éligible sur ces dates.']
    : [
      (english ? 'Available after assignments' : 'Capacité disponible après affectations') + ' : ' + hours(metrics.availableHours),
      (english ? 'Net capacity' : 'Capacité nette') + ' : ' + hours(metrics.netHours),
      (english ? 'Assigned hours' : 'Heures affectées') + ' : ' + hours(metrics.assignedHours),
      (english ? 'Uncovered demand' : 'Besoin non couvert') + ' : ' + hours(metrics.undercoverageHours),
      metrics.status === 'partial' ? english ? 'Staffing inputs are partial for this period.' : 'Les données de staffing sont partielles sur cette période.' : null,
    ];
  return { status: metrics.availableHours !== null && metrics.status !== 'empty' ? 'answered' : 'insufficient',
    answer: [organization + ' · ' + project.code + ' · ' + time, ...summary, scope].filter(Boolean).join('\n'), links };
}
