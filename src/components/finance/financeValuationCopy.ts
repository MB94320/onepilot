const fields={
 baseline_budget:'Reference budget',production_amount:'Period production',actual_cost:'Total actual period cost',purchase_amount:'Purchases',expense_amount:'Expense claims',
 forecast_production_amount:'Forecast production',forecast_cost_amount:'Forecast period costs',forecast_to_complete:'ETC · cost to complete',invoiced_amount:'Invoiced',collected_amount:'Collected',forecast_invoice_amount:'Forecast invoicing',
} as const;

export const financeValuationCopy={
 FR:{
  page:{title:'Valorisation & marges',subtitle:'Production et coûts par période ; marge, PCA et production non facturée calculés.',singular:'valorisation'},
  help:{objective:'Contrôler la valeur produite, le coût complet, la marge et les prévisions par projet et période.',audience:['Chef de projet','Contrôle de gestion','Direction financière'],whenToUse:['Lors des revues financières, de la reprévision et du contrôle des écarts.'],whyItMatters:'Une marge consolidée n’est fiable que si les mesures, la période et la devise sont attestées.',howToRead:['Les montants restent dans la devise attestée du projet. Aucun total multidevise n’est calculé sans taux approuvé.','Une valeur absente reste non renseignée ; zéro signifie une mesure enregistrée.'],howToFill:['Avec le droit d’écriture, créez ou ouvrez une période, puis renseignez uniquement les mesures réellement établies.','Le projet et le mois d’une ligne existante restent fixes.'],recommendedActions:['Filtrez par projet et exercice avant d’analyser la marge.','Ouvrez Projet 360 pour vérifier la période et ses sources.'],commonMistakes:['Additionner des devises sans taux approuvé.','Confondre une valeur absente avec une mesure égale à zéro.'],practicalExample:'Comparez production, coût complet, marge, ETC et EAC d’un projet sur un exercice.'},
  create:'Nouvelle valorisation',actions:{view:'Voir la valorisation',edit:'Modifier la valorisation',archive:'Archiver la valorisation',restore:'Réactiver la valorisation',returnProject:'Revenir au projet'},
  register:{title:'Valorisation & marges — détail opérationnel',description:'Cartes et tableau partagent le même périmètre et conservent la devise attestée de chaque projet.',viewLabel:'Vue du registre de valorisation',cards:'Cartes',table:'Tableau',empty:'Aucune valorisation dans ce périmètre.',period:'Période',production:'Production',actions:'Actions'},
  columns:{project:'Projet',period:'Période',production:'Production',costs:'Coût total',margin:'Marge',marginRate:'Marge %',etc:'ETC · reste à dépenser',eac:'EAC · coût à terminaison',status:'Statut'},
  status:{unavailable:'Marge non calculable',critical:'Critique',watch:'À surveiller',controlled:'Maîtrisé'},
  metrics:{production:'Production',productionDescription:'Valeur produite sur le périmètre filtré.',margin:'Marge',marginDescription:'Production moins coûts.',unbilled:'À facturer',unbilledDescription:'Production non facturée.',outstanding:'À encaisser',outstandingDescription:'Factures non encaissées.'},
  charts:{amounts:'Production, coûts et marge',trend:'Production prévue et réelle',forecastProduction:'Production prévue',actualProduction:'Production réelle',coverage:'Couverture des graphiques financiers',notComputable:'Graphique non calculable'},
  alerts:{title:'Alertes et recommandations financières',description:'Lecture guidée des principaux leviers d’amélioration.'},
  signal:{
    source:'Périodes financières du registre filtré',open:'Voir les périodes',back:'Retour aux alertes',
    measured:(affected:number,total:number)=>affected+' période(s) signalée(s) sur '+total+'.',
    partial:(unavailable:number)=>unavailable+' période(s) non évaluables sur cette mesure.',
    empty:'Aucune période financière dans ce périmètre.',
    items:{
      'valuation-receivables':{title:'Créances ouvertes',cause:'Solde restant à encaisser strictement positif.',recommendation:'Vérifiez les échéances et préparez les relances depuis Recouvrement.'},
      'valuation-billing':{title:'Production à rapprocher de la facturation',cause:'Production non facturée ou produit constaté d’avance strictement positif.',recommendation:'Rapprochez la production des factures et jalons contractuels.'},
      'valuation-margin':{title:'Marges critiques',cause:'Marge négative ou taux de marge inférieur à 10 %.',recommendation:'Vérifiez le coût complet et le reste à faire des périodes concernées.'},
    },
  },
  filters:{project:'Projet Finance',allProjects:'Tous les projets',year:'Année Finance',allYears:'Toutes les années',status:'Statut Finance',allStatuses:'Tous les statuts'},
  workspace:{label:'Espace Valorisation',pilotage:'Pilotage',analyses:'Analyses',alerts:'Alertes'},
  states:{projectUnavailable:'Projet indisponible',projectUnavailableDescription:'Le projet demandé ne figure pas dans le périmètre Finance accessible.',showRegister:'Afficher le registre de l’organisation'},
  form:{createTitle:'Créer une valorisation',editTitle:'Modifier la valorisation',createDescription:'Choisissez un projet et un mois pour créer la période.',editDescription:'Projet et mois de la ligne existante. Modifiez ses données financières ci-dessous.',required:'Le projet et la période sont obligatoires.',save:'Enregistrer',project:'Projet',select:'Sélectionner',period:'Période',paymentTerms:'Conditions de paiement',cash:'Comptant',days:'jours',fields:{baseline_budget:'Budget de référence',production_amount:'Production de la période',actual_cost:'Coût total réel de la période',purchase_amount:'Achats',expense_amount:'Notes de frais',forecast_production_amount:'Production prévue',forecast_cost_amount:'Coûts prévus sur la période',forecast_to_complete:'ETC · reste à dépenser',invoiced_amount:'Facturé',collected_amount:'Encaissé',forecast_invoice_amount:'Facturation prévue'},actualCostHint:'Incluez les achats et les frais déjà comptabilisés dans ce total.',etcHint:'L’EAC est calculé : coût total réel + ETC.',invoiceNumber:'N° facture',invoiceDate:'Date facture',invoiceDueDate:'Échéance facture',collectionStatus:'Statut recouvrement',nextReminder:'Prochaine relance',owner:'Responsable recouvrement',comment:'Commentaire / litige'},
  errors:{required:'Le projet et le mois sont obligatoires.',etc:'Le reste à dépenser (ETC) est obligatoire et ne peut pas être négatif, y compris lorsqu’il vaut zéro.',immutable:'Le projet et la période d’une ligne existante sont fixes. Rouvrez la ligne pour continuer.',duplicate:'Une période existe déjà pour ce projet et ce mois. Ouvrez-la depuis le registre.',invalidMeasure:'Renseignez un montant valide pour chaque mesure financière modifiée. Saisissez zéro uniquement si cette valeur est mesurée.',revoked:'Vous n’avez plus le droit d’enregistrer cette période.',conflict:'La période a changé ou n’est plus accessible. Rouvrez-la depuis le registre.',failed:'Les données de la période sont invalides.',unconfirmed:'L’enregistrement n’a pas pu être confirmé. Rechargez le registre avant de réessayer.'},
  values:{unavailable:'Non disponible',notComputable:'Non calculable'},openProjectPeriod:'Ouvrir cette période dans Projet 360',
 },
 EN:{
  page:{title:'Valuation & margins',subtitle:'Production and costs by period, with calculated margin, deferred revenue and unbilled production.',singular:'valuation'},
  help:{objective:'Control produced value, full cost, margin and forecasts by project and period.',audience:['Project manager','Financial controller','Finance leadership'],whenToUse:['During financial reviews, reforecasting and variance control.'],whyItMatters:'A consolidated margin is reliable only when measurements, period and currency are attested.',howToRead:['Amounts remain in the project’s attested currency. No multi-currency total is calculated without approved rates.','A missing value remains unreported; zero means a recorded measurement.'],howToFill:['With WRITE permission, create or open a period, then enter only measurements that have actually been established.','The project and month of an existing row remain fixed.'],recommendedActions:['Filter by project and financial year before analysing margin.','Open Project 360 to verify the period and its sources.'],commonMistakes:['Adding currencies without an approved exchange rate.','Treating a missing value as a measured zero.'],practicalExample:'Compare a project’s production, full cost, margin, ETC and EAC over a financial year.'},
  create:'New valuation',actions:{view:'View valuation',edit:'Edit valuation',archive:'Archive valuation',restore:'Restore valuation',returnProject:'Back to project'},
  register:{title:'Valuation & margins — operational detail',description:'Cards and table share the same scope and retain each project’s attested currency.',viewLabel:'Valuation register view',cards:'Cards',table:'Table',empty:'No valuation in this scope.',period:'Period',production:'Production',actions:'Actions'},
  columns:{project:'Project',period:'Period',production:'Production',costs:'Total cost',margin:'Margin',marginRate:'Margin %',etc:'ETC · cost to complete',eac:'EAC · estimate at completion',status:'Status'},
  status:{unavailable:'Margin unavailable',critical:'Critical',watch:'Watch',controlled:'Controlled'},
  metrics:{production:'Production',productionDescription:'Produced value in the filtered scope.',margin:'Margin',marginDescription:'Production less costs.',unbilled:'To invoice',unbilledDescription:'Unbilled production.',outstanding:'To collect',outstandingDescription:'Uncollected invoices.'},
  charts:{amounts:'Production, costs and margin',trend:'Forecast and actual production',forecastProduction:'Forecast production',actualProduction:'Actual production',coverage:'Financial chart coverage',notComputable:'Chart unavailable'},
  alerts:{title:'Financial alerts and recommendations',description:'Guided review of the main improvement levers.'},
  signal:{
    source:'Financial periods in the filtered register',open:'View periods',back:'Back to alerts',
    measured:(affected:number,total:number)=>affected+' of '+total+' periods flagged.',
    partial:(unavailable:number)=>unavailable+' periods could not be assessed for this measure.',
    empty:'No financial periods in this scope.',
    items:{
      'valuation-receivables':{title:'Open receivables',cause:'Outstanding balance strictly above zero.',recommendation:'Review due dates and prepare reminders in Collections.'},
      'valuation-billing':{title:'Production to reconcile with invoicing',cause:'Unbilled production or deferred revenue strictly above zero.',recommendation:'Reconcile production with invoices and contractual milestones.'},
      'valuation-margin':{title:'Critical margins',cause:'Negative margin or a margin rate below 10%.',recommendation:'Review full cost and cost to complete for the affected periods.'},
    },
  },
  filters:{project:'Finance project',allProjects:'All projects',year:'Financial year',allYears:'All years',status:'Finance status',allStatuses:'All statuses'},
  workspace:{label:'Valuation workspace',pilotage:'Overview',analyses:'Analysis',alerts:'Alerts'},
  states:{projectUnavailable:'Project unavailable',projectUnavailableDescription:'The requested project is outside the accessible Finance scope.',showRegister:'Show the organization register'},
  form:{createTitle:'Create valuation',editTitle:'Edit valuation',createDescription:'Select a project and month to create the period.',editDescription:'Project and month of the existing row. Edit its financial data below.',required:'Project and period are required.',save:'Save',project:'Project',select:'Select',period:'Period',paymentTerms:'Payment terms',cash:'Due immediately',days:'days',fields,actualCostHint:'Include purchases and recorded expenses in this total.',etcHint:'EAC is calculated as total actual cost plus ETC.',invoiceNumber:'Invoice number',invoiceDate:'Invoice date',invoiceDueDate:'Invoice due date',collectionStatus:'Collection status',nextReminder:'Next reminder',owner:'Collection owner',comment:'Comment / dispute'},
  errors:{required:'Project and month are required.',etc:'ETC is required and cannot be negative, including when it is zero.',immutable:'The project and period of an existing row are fixed. Reopen the row to continue.',duplicate:'A period already exists for this project and month. Open it from the register.',invalidMeasure:'Enter a valid amount for each changed financial measure. Use zero only when it is measured.',revoked:'You no longer have permission to save this period.',conflict:'The period changed or is no longer accessible. Reopen it from the register.',failed:'The period data is invalid.',unconfirmed:'The save could not be confirmed. Reload the register before trying again.'},
  values:{unavailable:'Unavailable',notComputable:'Not computable'},openProjectPeriod:'Open this period in Project 360',
 },
} as const;

export type FinanceValuationCopy=typeof financeValuationCopy.FR|typeof financeValuationCopy.EN;
