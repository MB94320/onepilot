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
  featureUnavailable: 'Fonctionnalité indisponible', featureUnavailableDetail: 'Cette fonctionnalité ne figure pas dans le périmètre de comparaison sélectionné.',
  categoryUnavailable: 'Catégorie indisponible', categoryUnavailableDetail: 'Réinitialisez la catégorie pour consulter les fonctionnalités du catalogue chargé.',
  resetCategory: 'Réinitialiser la catégorie',
  planScope: 'Offres comparées', planCount:(visible:string,total:string)=>`${visible} / ${total} offres`,
  allocationFilter: 'État d’attribution', allAllocations: 'Tous les états',
  allocationStates: {included:'Inclus',excluded:'Non inclus',planned:'Prévu',contract:'Sur contrat',unknown:'À vérifier'},
  scopeHelp: 'Choisissez les offres à afficher. Le filtre d’attribution retient une fonctionnalité si au moins une offre affichée correspond.',
  scopeUnavailable: 'Périmètre de comparaison indisponible',
  scopeUnavailableDetail: 'Une version sélectionnée ou un état ne correspond plus au catalogue chargé. Réinitialisez ces filtres pour reprendre la comparaison.',
  resetScope: 'Réinitialiser les offres et l’attribution',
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
  featureUnavailable: 'Feature unavailable', featureUnavailableDetail: 'This feature is missing from the selected comparison scope.',
  categoryUnavailable: 'Category unavailable', categoryUnavailableDetail: 'Reset the category to review features in the loaded catalogue.',
  resetCategory: 'Reset category',
  planScope: 'Plans compared', planCount:(visible,total)=>`${visible} / ${total} plans`,
  allocationFilter: 'Allocation status', allAllocations: 'All statuses',
  allocationStates: {included:'Included',excluded:'Not included',planned:'Planned',contract:'Subject to contract',unknown:'To verify'},
  scopeHelp: 'Choose the plans to display. An allocation filter keeps a feature when at least one displayed plan matches.',
  scopeUnavailable: 'Comparison scope unavailable',
  scopeUnavailableDetail: 'A selected version or status does not match the loaded catalogue. Reset these filters to continue comparing plans.',
  resetScope: 'Reset plans and allocation',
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
