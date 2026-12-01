import type { PulseBusinessInput, PulseBusinessReply } from './pulseFinanceAnswer.ts';
import { financeClosureReview, type FinanceClosureSourceRow } from '../finance/closureReview.ts';
import { formatP6Currency, formatP6Date, formatP6Month } from '../p6-ui/formatters.ts';

export function pulseClosureReply(input: {
  language: PulseBusinessInput['language'];
  organization: string;
  tenantPath: string;
  project: { id: string; code: string };
  period: string;
  rows: readonly FinanceClosureSourceRow[];
  invoiceContext: readonly FinanceClosureSourceRow[] | 'restricted' | 'unavailable' | 'not-needed';
}): PulseBusinessReply {
  const { language, organization, tenantPath, project, period, rows, invoiceContext } = input;
  const english = language === 'EN';
  const locale = english ? 'en' : 'fr';
  const months = formatP6Month(period + '-01', { locale });
  const title = organization + ' · ' + project.code + ' · ' + months;
  const params = new URLSearchParams({ finance_section: 'cutoff', finance_project: project.id, finance_month: period });
  if (rows.length === 1) params.set('finance_record', rows[0].id);
  const links = [{
    href: tenantPath + '/finance/marges?' + params,
    label: english ? 'Cut-off review source' : 'Source de revue du cut-off',
  }];
  if (rows.length !== 1) {
    const explanation = rows.length > 1
      ? english ? 'More than one readable row covers this project and month. Check the register before reconciling.'
        : 'Plusieurs lignes lisibles couvrent ce projet et ce mois. Vérifiez le registre avant rapprochement.'
      : english ? 'No financial period is readable for this selection.' : 'Aucune période financière lisible dans cette sélection.';
    return { status: 'insufficient', answer: [title, explanation].join('\n'), links };
  }

  const [review] = financeClosureReview(rows, typeof invoiceContext === 'string' ? [] : invoiceContext);
  const money = (amount: number | null) => review.currency
    ? formatP6Currency(amount, { currency: review.currency, locale, precision: 2, fallback: '—' }) : '—';
  const state = {
    missing: english ? 'Sources are incomplete. Check the period, currency and the missing amounts.' : 'Les sources sont incomplètes. Vérifiez la période, la devise et les montants manquants.',
    review: english ? 'Evidence required for the reported cut-off amounts.' : 'Montants de cut-off à justifier.',
    indicative: english ? 'The register reports zero PCA and FAE for this period. Reconciliation remains necessary.' : 'Le registre indique un PCA et une FAE à zéro sur cette période. Le rapprochement reste nécessaire.',
  }[review.status];
  const lines = [
    title,
    state,
    [english ? 'Recognised revenue' : 'CA reconnu', money(review.production)].join(' · '),
    [english ? 'Invoiced revenue' : 'CA facturé', money(review.invoiced)].join(' · '),
    [english ? 'FAE (unbilled revenue)' : 'FAE (factures à établir)', money(review.fae)].join(' · '),
    [english ? 'PCA (deferred revenue)' : 'PCA (produits constatés d’avance)', money(review.pca)].join(' · '),
  ];
  if (invoiceContext === 'restricted') lines.push(english ? 'Access to invoice reconciliation leads is restricted.' : 'L’accès aux pistes de rapprochement des factures est restreint.');
  else if (invoiceContext === 'unavailable') lines.push(english ? 'The source for invoice reconciliation leads is unavailable.' : 'La source des pistes de rapprochement des factures est indisponible.');
  else if (typeof invoiceContext !== 'string') {
    lines.push(review.candidates.length
      ? english ? 'Invoices from other months to check against the FAE:' : 'Factures d’autres mois à rapprocher de la FAE :'
      : english ? 'No invoice lead from another month is identifiable in the readable records.' : 'Aucune piste de facture d’un autre mois identifiée dans les lignes lisibles.');
    for (const candidate of review.candidates.slice(0, 3)) {
      lines.push([candidate.reference, formatP6Date(candidate.date, { locale }), money(candidate.amount)].join(' · '));
    }
    if (review.candidates.length > 3) lines.push(english ? 'See the cut-off source for additional leads.' : 'Consultez la revue du cut-off pour les autres pistes.');
  }
  lines.push(english
    ? 'Closing requires the exact order or contract line, service period, supporting documents and invoice or credit-note allocations. The figures and leads are indicative.'
    : 'La clôture exige la ligne exacte de commande ou de contrat, la période de prestation, les justificatifs et l’affectation des factures ou avoirs. Les montants et les pistes restent indicatifs.');
  return { status: review.status === 'missing' ? 'insufficient' : 'answered', answer: lines.join('\n'), links };
}
