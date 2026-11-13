export const financeCollectionsCopy = {
 FR: {
  page:{title:'Recouvrement',subtitle:'Créances échues, litiges, promesses et prochaines relances.',singular:'créance'},
  actions:{returnProject:'Revenir au projet',newPeriod:'Nouvelle période',view:'Voir la créance',edit:'Modifier la créance',archive:'Archiver la créance',restore:'Réactiver la créance'},
  filters:{project:'Projet Finance',allProjects:'Tous les projets',year:'Année Finance',allYears:'Toutes les années',status:'Statut Finance',allStatuses:'Tous les statuts'},
  workspace:{label:'Espace Finance',pilotage:'Pilotage',analyses:'Analyses',alerts:'Alertes'},
  register:{title:'Recouvrement — détail opérationnel',description:'Cartes et tableau partagent le même périmètre ; tous les outils sont sur la ligne du titre.',viewLabel:'Vue du registre Finance',cards:'Cartes',table:'Tableau',empty:'Aucune donnée dans ce périmètre.',period:'Période',amount:'À encaisser',actions:'Actions'},
  columns:{project:'Projet',invoice:'Facture',outstanding:'À encaisser',due:'Échéance',status:'Statut',owner:'Responsable',reminder:'Prochaine relance'},
  values:{invoicePending:'À émettre',unavailable:'Non disponible'},
  states:{loading:'Chargement du Recouvrement…',loadError:'Impossible de charger le Recouvrement',projectUnavailable:'Projet indisponible',projectUnavailableDescription:'Le projet demandé ne figure pas dans le périmètre Finance accessible.',showRegister:'Afficher le registre de l’organisation'},
  kpis:{outstanding:'À encaisser',outstandingDescription:'Solde des périodes filtrées.',overdue:'Créances échues',overdueDescription:'Soldes recouvrables dont la date d’échéance est passée.',undated:'Sans échéance',undatedDescription:'Soldes recouvrables sans échéance exploitable.',collected:'Encaissé',collectedDescription:'Règlements associés aux périodes.'},
  statuses:{not_due:'Non échue',due:'Échue',reminded:'Relancée',promise_received:'Promesse reçue',disputed:'Litige',collected:'Encaissée',written_off:'Irrécouvrable'} as Record<string,string>,
 },
 EN: {
  page:{title:'Collections',subtitle:'Overdue receivables, disputes, payment promises and upcoming reminders.',singular:'receivable'},
  actions:{returnProject:'Back to project',newPeriod:'New period',view:'View receivable',edit:'Edit receivable',archive:'Archive receivable',restore:'Restore receivable'},
  filters:{project:'Finance project',allProjects:'All projects',year:'Finance year',allYears:'All years',status:'Finance status',allStatuses:'All statuses'},
  workspace:{label:'Finance workspace',pilotage:'Overview',analyses:'Analysis',alerts:'Alerts'},
  register:{title:'Collections — operational detail',description:'Cards and table share the same scope; all tools are available in the title row.',viewLabel:'Finance register view',cards:'Cards',table:'Table',empty:'No data in this scope.',period:'Period',amount:'Outstanding',actions:'Actions'},
  columns:{project:'Project',invoice:'Invoice',outstanding:'Outstanding',due:'Due date',status:'Status',owner:'Owner',reminder:'Next reminder'},
  values:{invoicePending:'To be issued',unavailable:'Unavailable'},
  states:{loading:'Loading Collections…',loadError:'Unable to load Collections',projectUnavailable:'Project unavailable',projectUnavailableDescription:'The requested project is not available in the accessible Finance scope.',showRegister:'Show organization register'},
  kpis:{outstanding:'Outstanding',outstandingDescription:'Balance for the filtered periods.',overdue:'Overdue receivables',overdueDescription:'Collectible balances whose due date has passed.',undated:'No due date',undatedDescription:'Collectible balances without a usable due date.',collected:'Collected',collectedDescription:'Payments associated with the periods.'},
  statuses:{not_due:'Not due',due:'Due',reminded:'Reminded',promise_received:'Promise received',disputed:'Disputed',collected:'Collected',written_off:'Written off'} as Record<string,string>,
 },
} as const;

export function getFinanceCollectionsCopy(language:'FR'|'EN') {
 return financeCollectionsCopy[language];
}
