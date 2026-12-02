
import { assistantProjectId, assistantProjectReference } from './assistantProjectFacts.ts';
import { pulseChatIsFollowUp, pulseChatPortfolioRequested, pulseChatProjectReferences } from './pulseChatContext.ts';
import { summarizeFinancePeriods, type FinancePeriod } from './financePeriods.ts';
import { financeCollectionCurrencyCoverage } from '../finance/collectionCurrencyCoverage.ts';
import { formatP6Currency, formatP6Month, formatP6Number } from '../p6-ui/formatters.ts';

type Language = 'FR' | 'EN';
export type PulseBusinessInput = {
  question: string;
  previousQuestion?: string;
  language: Language;
  context: { domain?: string; project?: string; client?: string; period?: string; scope?: string };
};
type Intent = 'margin' | 'billing' | 'cash' | 'cutoff';
type Link = { href: string; label: string };
export type PulseBusinessReply = { status: 'answered' | 'insufficient' | 'unsupported'; answer: string; links: Link[] };
export type PulseFinanceRow = FinancePeriod & { id: string; project_id: string; period_start: string };
const words = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const monthPattern = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function pulseBusinessInput(body: unknown): PulseBusinessInput | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { question, language, previousQuestion, context = {}, ...extra } = body as Record<string, unknown>;
  if (Object.keys(extra).length || typeof question !== 'string' || !question.trim() || question.length > 2000 ||
    (language !== 'FR' && language !== 'EN') ||
    (previousQuestion !== undefined && (typeof previousQuestion !== 'string' || previousQuestion.length > 2000)) ||
    !context || typeof context !== 'object' || Array.isArray(context)) return null;
  const fields = Object.entries(context);
  if (fields.some(([key, value]) => !['domain','project','client','period','scope'].includes(key) ||
    typeof value !== 'string' || value.length > (key === 'project' ? 485 : 80))) return null;
  const scope = context as PulseBusinessInput['context'];
  if (scope.scope && !['page', 'project', 'projects', 'client', 'portfolio'].includes(scope.scope) ||
    (scope.period && !monthPattern.test(scope.period)) ||
    (scope.client && !assistantProjectId(scope.client)) || (scope.project && !projectReferences(scope.project))) return null;
  return { question: question.trim(), language, previousQuestion, context: scope };
}

function projectReferences(value: string) {
  const references = value.split(',').map(item => assistantProjectReference(item)?.toUpperCase());
  return references.length <= 6 && references.every((item): item is string => Boolean(item)) &&
    new Set(references).size === references.length ? references as string[] : null;
}

function financeIntent(value: string): Intent | null {
  if (/\b(pca|fae|cut.off|unbilled|deferred revenue)\b/.test(value)) return 'cutoff';
  if (/\b(marges?|margins?|rentabilite|profitability|production|couts?|costs?|ca reconnu|recognized revenue|recognised revenue)\b/.test(value)) return 'margin';
  if (/\b(tresorerie|cash|encaissements?|decaissements?)\b/.test(value)) return 'cash';
  if (/\b(factur\w*|invoic\w*)\b/.test(value)) return 'billing';
  return null;
}

const monthNames = [
  'janvier|january','fevrier|february','mars|march','avril|april','mai|may','juin|june',
  'juillet|july','aout|august','septembre|september','octobre|october','novembre|november','decembre|december',
];

function questionMonth(value: string, year: string, today: string) {
  const iso = value.match(/\b\d{4}-(?:0[1-9]|1[0-2])\b/)?.[0];
  if (iso) return iso;
  if (/\b(ce mois(?:-ci)?|this month)\b/.test(value)) return today.slice(0,7);
  if (/\b(mois prochain|next month|mois dernier|last month)\b/.test(value)) {
    const offset = /\b(mois dernier|last month)\b/.test(value) ? -1 : 1;
    return new Date(Date.UTC(Number(today.slice(0,4)), Number(today.slice(5,7)) - 1 + offset, 1)).toISOString().slice(0,7);
  }
  const month = monthNames.findIndex(name => new RegExp('\\b(?:' + name + ')\\b').test(value));
  if (month < 0) return null;
  const statedYear = value.match(/\b(?:20|21)\d{2}\b/)?.[0] ?? year;
  return statedYear + '-' + String(month + 1).padStart(2,'0');
}

export function pulseFinanceScope(input: PulseBusinessInput, today = new Date().toISOString().slice(0,10)) {
  const question = words(input.question);
  const previous = words(input.previousQuestion ?? '');
  const explicitIntent = financeIntent(question);
  const follows = pulseChatIsFollowUp(input.question);
  const intent = explicitIntent ?? (follows ? financeIntent(previous) : null);
  if (!intent || input.context.domain && input.context.domain !== 'finance' && !explicitIntent && !follows) return null;
  return { intent, ...pulseBusinessScope(input, today) };
}

export function pulseBusinessScope(input: PulseBusinessInput, today = new Date().toISOString().slice(0,10)) {
  const question = words(input.question);
  const previous = words(input.previousQuestion ?? '');
  const follows = pulseChatIsFollowUp(input.question);
  const mentioned = pulseChatProjectReferences(input.question).join(',');
  const explicitContext = input.context.scope === 'project' || input.context.scope === 'projects' || input.context.scope === 'client';
  const portfolio = pulseChatPortfolioRequested(input.question)
    || (follows && !mentioned && !explicitContext && pulseChatPortfolioRequested(input.previousQuestion ?? ''));
  const inherited = follows && !explicitContext ? pulseChatProjectReferences(input.previousQuestion ?? '').join(',') : undefined;
  const projectInput = mentioned || (portfolio || input.context.scope === 'portfolio' ? '' : input.context.project || inherited);
  const refs = projectInput ? projectReferences(projectInput) : [];
  const client = portfolio || input.context.scope === 'portfolio' ? null : input.context.client ?? null;
  const year = input.context.period?.slice(0,4) ?? previous.match(/\b(?:20|21)\d{2}\b/)?.[0] ?? today.slice(0,4);
  const period = questionMonth(question, year, today) ?? (input.context.period || (follows ? questionMonth(previous, year, today) : null));
  return { refs, client, period };
}

export function pulseFinanceReply({
  language, organization, tenantPath, rows, projectCurrencies, intent, selectedMonth, client, projectIds,
  visibleProjectCount,
}: {
  language: Language; organization: string; tenantPath: string; rows: readonly PulseFinanceRow[];
  projectCurrencies: ReadonlyMap<string, string | null>; intent: Intent; selectedMonth: string | null; client: string | null;
  projectIds: readonly string[]; visibleProjectCount: number;
}): PulseBusinessReply {
  const english = language === 'EN';
  const locale = english ? 'en' : 'fr';
  const dates = rows.map(row => row.period_start.slice(0,7)).filter(date => monthPattern.test(date)).sort();
  const measure = (month: string) => formatP6Month(month + '-01', { locale });
  const dateLabel = selectedMonth ? measure(selectedMonth) : dates.length
    ? dates[0] === dates.at(-1) ? measure(dates[0]) : measure(dates[0]) + ' – ' + measure(dates.at(-1)!)
    : english ? 'visible periods' : 'périodes visibles';
  const scope = new URLSearchParams();
  if (selectedMonth) scope.set('finance_month', selectedMonth);
  if (client) scope.set('finance_client', client);
  if (projectIds.length === 1) scope.set('finance_project', projectIds[0]);
  const section = intent === 'cash' ? '/tresorerie' : intent === 'billing' ? '/facturation' : '';
  const links: Link[] = [{ href: tenantPath + '/finance' + section + (scope.size ? '?' + scope.toString() : ''),
    label: english ? 'Source financial periods' : 'Périodes financières sources' }];
  const prefix = organization + ' · ' + dateLabel + '\n';
  if (!rows.length) return { status: 'insufficient', answer: prefix + (english
    ? 'No financial periods are readable for this selection.' : 'Aucune période financière n’est lisible pour cette sélection.'), links };
  if (dates.length !== rows.length) return { status: 'insufficient', answer: prefix + (english
    ? 'Some financial periods have an invalid date. A consolidated period cannot be attested.'
    : 'Certaines périodes financières ne sont pas datées correctement. Le périmètre consolidé ne peut pas être attesté.'), links };
  const coverage = financeCollectionCurrencyCoverage(rows.map(row => projectCurrencies.get(row.project_id)));
  if (coverage.state !== 'single' || !coverage.currency) return { status: 'insufficient', answer: prefix + (english
    ? 'The visible periods contain mixed or unknown currencies. An aggregate would require an approved currency conversion.'
    : 'Les périodes visibles ont des devises différentes ou inconnues. La consolidation exige une conversion de devises validée.'), links };
  const uniquePeriod = new Set(rows.map(row => row.project_id + ':' + row.period_start.slice(0,7)));
  if (uniquePeriod.size !== rows.length) return { status: 'insufficient', answer: prefix + (english
    ? 'More than one record covers the same project and month. Check the financial register before consolidating.'
    : 'Plusieurs lignes couvrent le même projet et le même mois. Vérifiez le registre avant de consolider.'), links };
  const { totals, net } = summarizeFinancePeriods(rows);
  const money = (value: number | null) => formatP6Currency(value, { currency: coverage.currency!, locale, precision: 2,
    fallback: english ? 'not provided' : 'non renseigné' });
  const margin = totals.production !== null && totals.costs !== null ? totals.production - totals.costs : null;
  const rate = margin !== null && totals.production !== null && totals.production > 0 ? 100 * margin / totals.production : null;
  const showRate = rate === null ? (english ? 'not calculable' : 'non calculable')
    : formatP6Number(rate, { locale, precision: 1 }) + ' %';
  const covered = new Set(rows.map(row => row.project_id)).size;
  const counts = english ? covered + ' of ' + visibleProjectCount + ' authorised projects have readable periods (' + rows.length + ' records).'
    : covered + ' projet(s) couvert(s) sur ' + visibleProjectCount + ' autorisé(s), pour ' + rows.length + ' ligne(s) de période.';
  const result = intent === 'margin'
    ? (english ? ['Recognised revenue', 'Consolidated costs', 'Margin', 'Margin rate'] : ['CA reconnu', 'Coûts consolidés', 'Marge', 'Taux de marge'])
      .map((label,index) => label + ' : ' + [money(totals.production),money(totals.costs),money(margin),showRate][index]).join('\n')
    : intent === 'billing'
    ? (english ? ['Invoiced','Collected','Outstanding'] : ['Facturé','Encaissé','À encaisser']).map((label,index) =>
      label + ' : ' + [money(totals.invoiced),money(totals.collected),money(totals.outstanding)][index]).join('\n')
    : intent === 'cash'
    ? (english ? ['Collected','Cash outflows','Net cash flow'] : ['Encaissé','Décaissements','Flux net']).map((label,index) =>
      label + ' : ' + [money(totals.collected),money(totals.outflow),money(net)][index]).join('\n')
    : (english ? ['Indicative FAE','Indicative PCA'] : ['FAE indicatives','PCA indicatifs']).map((label,index) =>
      label + ' : ' + [money(totals.unbilled),money(totals.pca)][index]).join('\n');
  const limitation = intent === 'cutoff' ? (english
    ? 'Monthly differences require invoice and contract reconciliation before closing.'
    : 'Les écarts mensuels exigent un rapprochement avec les factures et contrats avant clôture.')
    : english ? 'Figures cover the recorded, readable financial periods. The margin rate uses consolidated amounts.'
    : 'Les montants couvrent les périodes financières enregistrées et lisibles. Le taux de marge utilise les montants consolidés.';
  const sufficient = intent === 'margin' ? margin !== null : intent === 'billing' ? totals.invoiced !== null :
    intent === 'cash' ? net !== null : totals.pca !== null && totals.unbilled !== null;
  return { status: sufficient ? 'answered' : 'insufficient', answer: prefix + result + '\n' + counts + ' ' + limitation, links };
}
