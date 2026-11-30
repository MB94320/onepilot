import type {PageHelpContent} from '@/components/ui/PageHelp';

const frPage = {
  title: 'Vue financière',
  subtitle: 'Suivez la production, la marge, la facturation et les encaissements sur le périmètre sélectionné.',
};
const enPage = {
  title: 'Financial overview',
  subtitle: 'Track production, margin, invoicing and collections for the selected scope.',
};

const frHelp: PageHelpContent = {
  objective: frPage.subtitle,
  audience: ['Équipes Finance et responsables habilités à lire les données du projet.'],
  whenToUse: ['Examinez les indicateurs et les écarts du périmètre courant avant une revue financière.'],
  requiredInputs: ['Une organisation active et des périodes financières lisibles.'],
  whyItMatters: 'Les cartes, les tableaux, les exports et les graphiques suivent le périmètre filtré.',
  howToRead: [
    'Dépliez le périmètre pour filtrer par projet, année ou statut. Ouvrez une ligne du tableau ou une carte pour afficher son détail.',
    'La marge correspond à la production diminuée du coût total réel. Les achats et notes de frais peuvent déjà figurer dans ce total.',
    'Ouvrez Graphiques pour les tendances. Dans Valorisation et marges, choisissez Coûts de temps si vos droits le permettent.',
  ],
  howToAnalyze: ['Les graphiques regroupent les montants datés. Les montants renseignés sans date exploitable peuvent contribuer aux totaux.'],
  recommendedActions: ['Dans Alertes, contrôlez le périmètre et consultez les lignes sources avant de corriger un écart.'],
  commonMistakes: ['Remplacer un montant inconnu par zéro ou compter une dépense deux fois.'],
  practicalExample: 'Depuis Projet 360, ouvrez Finance, puis rapprochez le coût total de sa ventilation sur le même exercice.',
};

const enHelp: PageHelpContent = {
  objective: enPage.subtitle,
  audience: ['Finance teams and managers who may read the project data.'],
  whenToUse: ['Review the indicators and discrepancies in the current scope before a financial review.'],
  requiredInputs: ['An active organisation and accessible financial periods.'],
  whyItMatters: 'Cards, tables, exports and charts follow the selected filters.',
  howToRead: [
    'Expand the scope filters to select a project, year or status. Open a table row or card to see the details.',
    'Margin is production less actual total cost. Purchases and expenses may already be included in that total.',
    'Open Charts for trends. In Valuation and margins, choose Time costs if you have access.',
  ],
  howToAnalyze: ['Charts group dated amounts. Recorded amounts without a usable date can still contribute to totals.'],
  recommendedActions: ['In Alerts, check the scope and review the source rows before correcting a discrepancy.'],
  commonMistakes: ['Treating an unknown amount as zero or counting an expense twice.'],
  practicalExample: 'From Project 360, open Finance and reconcile the total cost against its breakdown for the same financial year.',
};

export const financeOverviewCopy = {
  FR: {
    page: frPage, help: frHelp,
    cutOff: { title: 'Rattachement des produits · PCA et FAE', fae: 'FAE · Factures à établir', pca: 'PCA · Produits constatés d’avance', recognised: 'CA reconnu · Production', invoiced: 'CA facturé', trend: 'CA reconnu et CA facturé par mois', differences: 'FAE et PCA indicatifs par mois', faeDescription: 'Production reconnue restant à facturer.', pcaDescription: 'Facturation au-delà de la production reconnue.', scope: 'Écarts indicatifs par projet et par mois. Une facture d’un autre mois peut couvrir la même prestation. Rapprochez les pièces avant de retenir un solde de clôture.' },
    workspace: {label: 'Espace Finance', pilotage: 'Pilotage', analyses: 'Analyses', alerts: 'Alertes'},
    openAnalysis: 'Voir les coûts de temps', closeAnalysis: 'Masquer les coûts de temps',
    view: 'Voir la période', edit: 'Modifier la période', archive: 'Archiver la période', restore: 'Réactiver la période',
    loadError: 'Impossible de charger la Finance', retry: 'Relire les périodes financières',
    chartTitle: 'Production, coûts et marge', trendTitle: 'Production prévue et réelle',
    chartDescription: 'Montants en EUR, regroupés par période financière dans le périmètre filtré.',
    performanceDescription: (currency: string) => `Production et coûts réels en ${currency} sur l’axe de gauche. Taux de marge en pourcentage sur l’axe de droite.`,
    alerts: {
      title: 'Alertes et recommandations financières',
      description: 'Points de contrôle pour le périmètre sélectionné.',
      receivables: 'Créances', billing: 'Facturation', margin: 'Marge',
      receivablesDetail: (amount: string) => `Solde à encaisser : ${amount}. Affectez un responsable et une prochaine relance à chaque facture échue.`,
      billingDetail: (unbilled: string, deferred: string) => `Production non facturée : ${unbilled}. Facturation d’avance : ${deferred}. Vérifiez les jalons contractuels.`,
      marginDetail: (margin: string) => `Marge consolidée : ${margin}. Contrôlez le reste à faire, les achats et les temps non valorisés.`,
    },
  },
  EN: {
    page: enPage, help: enHelp,
    cutOff: { title: 'Revenue cut-off · PCA and FAE', fae: 'FAE · Unbilled revenue', pca: 'PCA · Deferred revenue', recognised: 'Recognised revenue · Production', invoiced: 'Invoiced revenue', trend: 'Monthly recognised and invoiced revenue', differences: 'Indicative monthly FAE and PCA', faeDescription: 'Recognised production that has yet to be invoiced.', pcaDescription: 'Amounts invoiced in excess of recognised production.', scope: 'Indicative differences by project and month. An invoice from another month may cover the same work. Reconcile the supporting documents before determining a closing balance.' },
    workspace: {label: 'Finance workspace', pilotage: 'Overview', analyses: 'Analysis', alerts: 'Alerts'},
    openAnalysis: 'View time costs', closeAnalysis: 'Hide time costs',
    view: 'View period', edit: 'Edit period', archive: 'Archive period', restore: 'Restore period',
    loadError: 'Finance could not be loaded', retry: 'Reload financial periods',
    chartTitle: 'Production, costs and margin', trendTitle: 'Forecast and actual production',
    chartDescription: 'Amounts in EUR, grouped by financial period for the selected scope.',
    performanceDescription: (currency: string) => `Production and actual costs in ${currency} on the left axis. Margin rate as a percentage on the right axis.`,
    alerts: {
      title: 'Financial alerts and recommendations',
      description: 'Checks for the selected scope.',
      receivables: 'Receivables', billing: 'Invoicing', margin: 'Margin',
      receivablesDetail: (amount: string) => `Outstanding balance: ${amount}. Assign an owner and a follow-up to each overdue invoice.`,
      billingDetail: (unbilled: string, deferred: string) => `Unbilled production: ${unbilled}. Deferred revenue: ${deferred}. Check the contractual milestones.`,
      marginDetail: (margin: string) => `Consolidated margin: ${margin}. Check the work remaining, purchases and unvalued time.`,
    },
  },
} as const;
