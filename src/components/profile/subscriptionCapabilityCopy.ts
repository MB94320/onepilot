import type {CapabilityCell, CapabilityRow} from '@/lib/subscription/capabilityComparison';

const fr = {
  title: 'Comparer les fonctionnalités', comparison: 'Comparatif des offres', feature: 'Fonctionnalité',
  category: 'Catégorie', all: 'Toutes les catégories', sheet: 'Fonctionnalités',
  search: 'Rechercher une fonctionnalité', table: 'Fonctionnalités par offre', empty: 'Aucune fonctionnalité ne correspond à votre recherche.',
  coverage: 'Couverture des offres', partial: 'Certaines attributions doivent être confirmées avec votre administrateur.',
  unavailable: 'Le détail des fonctionnalités est indisponible. Les prix et les conditions de votre contrat restent consultables.',
  sourceLanguage: 'Certains intitulés sont affichés dans la langue fournie par le catalogue.',
  detail: 'L’utilisation d’une fonctionnalité comprise dans une offre dépend de sa disponibilité et de vos droits. Les services spécifiques nécessitent un contrat.',
  allocation: 'Attribution catalogue', detailBack: 'Revenir au comparatif', descriptionSource: 'Description fournie par le catalogue',
  featureUnavailable: 'Fonctionnalité indisponible', featureUnavailableDetail: 'Cette fonctionnalité ne figure pas dans les résultats du catalogue pour la catégorie sélectionnée.',
  categoryUnavailable: 'Catégorie indisponible', categoryUnavailableDetail: 'Réinitialisez la catégorie pour consulter les fonctionnalités du catalogue chargé.',
  resetCategory: 'Réinitialiser la catégorie',
};
const en: typeof fr = {
  title: 'Compare features', comparison: 'Plan comparison', feature: 'Feature',
  category: 'Category', all: 'All categories', sheet: 'Features',
  search: 'Search features', table: 'Features by plan', empty: 'No features match your search.',
  coverage: 'Plan coverage', partial: 'Ask your administrator to confirm the affected allocations.',
  unavailable: 'Feature details are unavailable. You can still view prices and your contract terms.',
  sourceLanguage: 'Some labels appear in the language supplied by the catalogue.',
  detail: 'Using an included feature depends on its availability and your permissions. Bespoke services require a contract.',
  allocation: 'Catalogue allocation', detailBack: 'Back to the comparison', descriptionSource: 'Description supplied by the catalogue',
  featureUnavailable: 'Feature unavailable', featureUnavailableDetail: 'This feature is missing from the catalogue results for the selected category.',
  categoryUnavailable: 'Category unavailable', categoryUnavailableDetail: 'Reset the category to review features in the loaded catalogue.',
  resetCategory: 'Reset category',
};
const categories = new Map([
  ['Pilotage', 'Management reporting'], ['Commerce', 'Sales'], ['Projets', 'Projects'],
  ['Ressources humaines', 'Human resources'], ['Qualité & risques', 'Quality and risk'], ['Finance', 'Finance'],
  ['Documents', 'Documents'], ['Administration', 'Administration'], ['Collaboration', 'Collaboration'],
  ['Reporting & exports', 'Reporting and exports'], ['Sécurité & gouvernance', 'Security and governance'],
  ['Intégrations', 'Integrations'], ['Support / accompagnement', 'Support and services'], ['IA', 'AI'],
]);
const features = new Map([
  ['pilotage.essential', 'Core management reporting'], ['pilotage.executive', 'Executive dashboard'],
  ['commerce.parties', 'Organisations and contacts'], ['commerce.pipeline', 'Opportunities and quotes'], ['commerce.commitments', 'Orders and contracts'],
  ['projects.portfolio', 'Project portfolio'], ['projects.execution', 'Actions, deliverables and planning'], ['projects.risks', 'Project risks'],
  ['projects.time', 'Time and activities'], ['projects.multi', 'Multi-project management'],
  ['resources.individual', 'Personal resources and activities'], ['resources.capacity', 'Capacity and workload'], ['resources.teams', 'Teams and advanced staffing'],
  ['quality.risks', 'Core quality management'], ['quality.capa', 'Audits, nonconformities and CAPA'],
  ['finance.project', 'Budgets, costs and forecasts'], ['finance.advanced', 'Advanced Finance'],
  ['documents.ged', 'Documents and versions'], ['admin.tenant', 'Organisation administration'], ['collaboration.shared', 'Collaboration'],
  ['reporting.exports', 'Core exports'], ['reporting.advanced', 'Advanced reporting'], ['security.core', 'Security and audit'],
  ['security.advanced', 'Advanced permissions'], ['security.governance', 'Governance and workflows'],
  ['integration.contract', 'Bespoke integrations'], ['support.contract', 'Bespoke support'],
  ['ai.synthesis', 'Summaries and briefings'], ['ai.writing', 'Writing assistance'], ['ai.actions', 'Suggested actions'],
  ['ai.reporting', 'Reporting and steering committee preparation'], ['ai.documents', 'RFP and contract analysis'], ['ai.options', 'Contract options and quotas'],
]);
const cells: Record<Exclude<CapabilityCell['state'], 'unknown'>, string> = {
  included: 'Included', excluded: 'Not included', planned: 'Planned · unavailable', contract: 'Quote and contract required',
};

export const getSubscriptionCapabilityCopy = (language: string) => language === 'EN' ? en : fr;

export function subscriptionCapabilityRowLabel(row: CapabilityRow, language: string) {
  const label = language === 'EN' ? features.get(row.id) : row.label;
  const category = language === 'EN' ? categories.get(row.category) : row.category;
  return {label: label ?? row.label, category: category ?? row.category, usesSourceLanguage: label === undefined || category === undefined};
}

export function subscriptionCapabilityCellLabel(cell: CapabilityCell, language: string) {
  if (language !== 'EN') return cell.label;
  if (cell.state !== 'unknown') return cells[cell.state];
  return cell.label === 'Attribution non documentée' ? 'Undocumented allocation' : 'Included · activation to be confirmed';
}
