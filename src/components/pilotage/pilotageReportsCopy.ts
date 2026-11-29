import type { LanguageCode } from "@/config/translations";
import type { PilotageReportType as ReportType } from "@/lib/pilotage/registerContext";

export type PilotageReportsLanguage = Extract<LanguageCode, "FR" | "EN">;

const frequencies = ["weekly", "monthly", "quarterly", "annual", "on_demand"] as const;
const statuses = ["planned", "in_progress", "review", "approved", "published"] as const;

type Frequency = (typeof frequencies)[number];
type Status = (typeof statuses)[number];

type Copy = Readonly<{
  page: Readonly<{ title: string; subtitle: string; singular: string; preview: string; newReport: string }>;
  tutorial: Readonly<{
    description: string;
    objectives: readonly string[];
    steps: readonly Readonly<{ title: string; description: string }>[];
    analysisTitle: string;
    analysisDescription: string;
    recommendations: readonly string[];
  }>;
  form: Readonly<{
    create: string; edit: string; title: string; type: string; frequency: string; periodStart: string; periodEnd: string;
    owner: string; reliability: string; executiveSummary: string; decisions: string; recommendedActions: string; status: string; save: string;
    validation: Readonly<{ title: string; date: string; percentage: string; periodOrder: string; check: string; save: string; denied: string; unconfirmed:string; verify:string; verifying:string; close:string }>;
    reportTypes: Readonly<Record<ReportType, string>>;
    frequencies: Readonly<Record<Frequency, string>>;
    statuses: Readonly<Record<Status, string>>;
  }>;
  columns: Readonly<{ code: string; title: string; type: string; frequency: string; period: string; owner: string; reliability: string; status: string }>;
  common: Readonly<{ unavailable: string; unassigned: string }>;
  kpis: Readonly<{
    activeObjectives: string; activeObjectivesDescription: string; weightedPipeline: string; projects: string; projectsDescription: string;
    resources: string; auditScore: string; margin: string; openActions: string; criticalAlerts: string; criticalAlertsDescription: string;
    opportunitiesRead: (count: number) => string; auditUnavailable: string; auditFiles: (count: number) => string;
    staffingCoverage: (value: string) => string; marginDescription: (value: string) => string;
    actionsDescription: (late: number, withoutDeadline: number) => string; sourceUnavailable: string;
  }>;
  filters: Readonly<{ status: string; allStatuses: string; owner: string; allOwners: string; axis: string; allAxes: string; reportType:string; allReportTypes:string; reportEnd: string; objectiveDue: string }>;
  navigation: Readonly<{ label: string; pilotage: string; analyses: string; alerts: string }>;
  sources: Readonly<{ aria: string; pipeline: string; audits: string }>;
  recordSelection: Readonly<{unavailable:string;description:string;back:string}>;
  emptyRegister: Readonly<{title:string;description:string;prepare:string;unavailableTitle:string;unavailableDescription:string}>;
  draftSources: Readonly<{
    title:string;description:string;
    labels:Readonly<Record<'commerce'|'projects'|'resources'|'quality'|'finance'|'objectives',string>>;
    states:Readonly<Record<'complete'|'empty'|'partial'|'unavailable',string>>;
    count:(count:number)=>string;
  }>;
  states: Readonly<{
    readOnly: string; limitedProject: string; limitedGlobal: string; noFilteredResult: string; noProjectReport: string;
    projectScope: string; projectBack: string; projectUnavailable: string; showOrganization: string;
    loading: string; loadError: string; retry: string; archiveError: string; coverage: string;
  }>;
  register: Readonly<{
    title: string; description: string; cards: string; table: string; actions: string; owner: string; reliability: string; dueDate: string; status: string;
    view: string; edit: string; archive: string; restore: string; visualLabel: string;
  }>;
  finality: Readonly<{
    title: string; description: string; collect: string; collectValue: string; consolidate: string; consolidateValue: string;
    decide: string; decideValue: string; publish: string; publishValue: string;
  }>;
  analysis: Readonly<{
    objectivesTitle: string; objectivesDescription: string; objectivesEmpty: string; objectivesNoMeasure: string; objectivesUnavailable: string;
    financeTitle: string; financeDescription: string; financeCostRule: string; financeForecastRule: string; financeExcluded: string; financeForecastIncomplete: string; financePartial: string; financeUnavailable: string; financeEmpty: string; financeUndatedOnly: string; financeNoAmount: string; financeNotCalculable: string;
    financeVariance: (count: number) => string; financeIncomplete: (count: number) => string; financeUndated: (count: number) => string; financeGaps: string;
    series: Readonly<{ progress: string; confidence: string; production: string; costs: string; invoiced: string; collected: string; projects: string }>;
    portfolioTitle: string; portfolioDescription: string; portfolioEmpty: string; portfolioUnavailable: string; portfolioEmptyDescription: string;
    decisionTitle: string; decisionDescription: string; production: string; costs: string; etc: string; eac: string; margin: string; publishedReports: string;
    marginUnavailable: string; marginArbitration: string; marginControlled: string; projectStatuses: Readonly<Record<string,string>>;
  }>;
  alerts: Readonly<{
    title: string; description: string; unavailableTitle: string; unavailableDescription: string;
    empty: string; sourceAction: string;
    risks: Readonly<{ label: string; impact: string; action: string }>;
    deliverables: Readonly<{ label: string; impact: string; action: string }>;
    nonconformities: Readonly<{ label: string; impact: string; action: string }>;
    objectives: Readonly<{ label: string; impact: string; action: string }>;
  }>;
  detail: Readonly<{
    close:string;linkedProjects:string;financeSources:string;financeSourceAction:string;
    financeDenied:string;financeUnavailable:string;financeMissingProject:string;financeInvalidPeriod:string;financeEmpty:string;
    financeCollectionTitle:string;financeCollectionDescription:string;financeCollectionInvoiced:string;financeCollectionCollected:string;
    financeCollectionRate:string;financeCollectionCoverage:(measured:number,total:number)=>string;
    financeCollectionPartial:string;financeCollectionMixed:(currencies:readonly string[])=>string;financeCollectionNonAligned:string;
    objectiveSources:string;objectiveSourceAction:string;objectiveFinanceProofAction:string;objectiveUnavailable:string;
    objectiveInvalidPeriod:string;objectiveEmpty:string;objectiveMeasuredOn:string;backToSourceReport:string;
  }>;
}>;

const fr: Copy = {
  page: { title: "Rapports & tableaux de bord", subtitle: "Préparez, validez et historisez les revues de management avec leur fiabilité et leurs décisions.", singular: "rapport", preview: "Préversion", newReport: "Nouveau rapport" },
  tutorial: {
    description: "Préparer les revues hebdomadaires, mensuelles, trimestrielles ou à la demande avec un périmètre, une fiabilité, une synthèse, des décisions et des actions.\nChaque rapport constitue un instantané traçable et partageable.",
    objectives: ["Partager une source de vérité multi-métiers.", "Détecter les dérives et documenter les décisions.", "Éviter les doubles saisies entre modules."],
    steps: [{ title: "Cadrer", description: "Définir périmètre, responsable, période, cible et fiabilité." }, { title: "Analyser", description: "Comparer trajectoire, tendance, risques, qualité et finance." }, { title: "Décider", description: "Formaliser arbitrages, actions, échéances et preuves." }],
    analysisTitle: "Lecture attendue",
    analysisDescription: "La recherche et les filtres réduisent le registre et son export. Les KPI de synthèse couvrent l’organisation. Un accès depuis Projet 360 affiche uniquement les rapports rattachés au projet.",
    recommendations: ["Traiter les alertes critiques avant les moyennes consolidées.", "Justifier tout rapport peu fiable.", "Réviser les droits de partage avant diffusion externe."],
  },
  form: {
    create: "Créer le rapport", edit: "Modifier le rapport", title: "Titre", type: "Type", frequency: "Fréquence", periodStart: "Début de période", periodEnd: "Fin de période", owner: "Responsable", reliability: "Fiabilité (%)", executiveSummary: "Synthèse exécutive", decisions: "Décisions", recommendedActions: "Actions recommandées", status: "Statut", save: "Enregistrer",
    validation: { title: "Renseignez le titre.", date: "Saisissez une date valide.", percentage: "Saisissez un pourcentage entre 0 et 100.", periodOrder: "La fin de période doit suivre son début.", check: "Vérifiez les champs du formulaire.", save: "Enregistrement non confirmé. Relisez le registre avant de réessayer.", denied: "L’autorisation de modifier cet élément n’a pas pu être confirmée.", unconfirmed:"Le résultat reste incertain. Ne renvoyez pas le rapport : vérifiez sa fiche exacte ou fermez le brouillon pour relire le registre.", verify:"Vérifier le rapport", verifying:"Vérification…", close:"Fermer et relire le registre" },
    reportTypes: { executive: "Exécutif", portfolio: "Portefeuille", commercial: "Commercial", quality: "Qualité", finance: "Finance", hr: "Ressources humaines" },
    frequencies: { weekly: "Hebdomadaire", monthly: "Mensuelle", quarterly: "Trimestrielle", annual: "Annuelle", on_demand: "À la demande" },
    statuses: { planned: "Planifié", in_progress: "En cours", review: "En revue", approved: "Validé", published: "Publié" },
  },
  columns: { code: "N° rapport", title: "Rapport", type: "Type", frequency: "Fréquence", period: "Période", owner: "Responsable", reliability: "Fiabilité", status: "Statut" },
  common: { unavailable: "Non disponible", unassigned: "Non affecté" },
  kpis: {
    activeObjectives: "Objectifs actifs", activeObjectivesDescription: "Objectifs nécessitant encore un suivi ou un arbitrage.", weightedPipeline: "Pipeline pondéré (EUR)", projects: "Projets actifs", projectsDescription: "Portefeuille en exécution issu du module Projets.", resources: "Ressources actives", auditScore: "Score d’audit", margin: "Marge consolidée", openActions: "Actions ouvertes", criticalAlerts: "Alertes critiques", criticalAlertsDescription: "Risques, livrables et NC nécessitant une décision.",
    opportunitiesRead: count => `${count} opportunité(s) lue(s) · EUR uniquement.`, auditUnavailable: "Décompte des dossiers indisponible ou incomplet.", auditFiles: count => `${count} dossier(s) · score comparable non disponible dans cette projection.`, staffingCoverage: value => `Couverture des besoins projets · ${value}. Heures affectées / heures demandées des projets comparables.`, marginDescription: value => `${value} de production consolidée.`, actionsDescription: (late, withoutDeadline) => `${late} en retard · ${withoutDeadline} sans échéance`, sourceUnavailable: "Source indisponible ou lecture limitée.",
  },
  filters: { status: "Statut Pilotage", allStatuses: "Tous les statuts", owner: "Responsable Pilotage", allOwners: "Tous les responsables", axis: "Axe Pilotage", allAxes: "Tous les axes", reportType:"Type de rapport", allReportTypes:"Tous les types de rapport", reportEnd: "Fin de période au plus tard", objectiveDue: "Échéance au plus tard" },
  navigation: { label: "Espace Pilotage", pilotage: "Pilotage", analyses: "Analyses", alerts: "Alertes" },
  sources: { aria: "Sources des indicateurs", pipeline: "Source du pipeline · Commerce", audits: "Source des audits · Qualité" },
  recordSelection:{unavailable:"Rapport indisponible",description:"Ce rapport ne peut pas être ouvert dans le périmètre actuel.",back:"Retour au registre des rapports"},
  emptyRegister:{title:"Aucun rapport enregistré",description:"La lecture du registre Rapports est complète et aucune ligne n’est enregistrée dans ce périmètre.",prepare:"Préparer le premier rapport",unavailableTitle:"Registre Rapports non confirmable",unavailableDescription:"La lecture du registre est indisponible ou incomplète. Rechargez avant de créer un rapport afin d’éviter un doublon."},
  draftSources:{title:"Provenance du brouillon",description:"Ces compteurs décrivent les sources accessibles maintenant. Le brouillon ne copie pas leurs données et ne remplace pas leurs droits.",labels:{commerce:"Commerce",projects:"Projets",resources:"Ressources",quality:"Qualité",finance:"Finance",objectives:"Objectifs"},states:{complete:"lecture complète",empty:"aucune ligne",partial:"lecture plafonnée",unavailable:"source indisponible"},count:count=>`${count} ligne(s)`},
  states: { readOnly: "Les actions Pilotage sont en lecture seule car la vérification des droits est indisponible.", limitedProject: "La lecture de ce périmètre Projet est indisponible ou incomplète.", limitedGlobal: "Certaines sources sont indisponibles ou incomplètes. Les indicateurs concernés restent indisponibles si la couverture est insuffisante.", noFilteredResult: "Aucun résultat pour ces filtres", noProjectReport: "Aucun rapport rattaché à ce projet", projectScope: "Périmètre Projet", projectBack: "Retour au projet 360", projectUnavailable: "Projet demandé indisponible dans ce périmètre.", showOrganization: "Afficher le registre de l’organisation", loading: "Chargement du Pilotage…", loadError: "Impossible de charger le Pilotage", retry: "Réessayer", archiveError: "L’archivage n’a pas pu être confirmé. Relisez le registre.", coverage: "Couverture du Pilotage" },
  register: { title: "Pilotage des rapports & tableaux de bord", description: "Même source, même périmètre et mêmes règles de lecture dans les cartes et le tableau.", cards: "Cartes", table: "Tableau", actions: "Actions", owner: "Responsable", reliability: "Fiabilité", dueDate: "Échéance", status: "Statut", view: "Voir le rapport", edit: "Modifier le rapport", archive: "Archiver le rapport", restore: "Réactiver le rapport", visualLabel: "le tableau Rapports & tableaux de bord" },
  finality: { title: "Finalité métier des rapports", description: "Un rapport est un instantané daté et traçable destiné à une revue de décision, pas une nouvelle source de saisie.", collect: "Collecter", collectValue: "Données Commerce, Projets, RH, Qualité et Finance", consolidate: "Consolider", consolidateValue: "Périmètre, période et fiabilité", decide: "Décider", decideValue: "Arbitrages et actions responsables", publish: "Publier", publishValue: "Version validée et partageable" },
  analysis: {
    objectivesTitle: "Progression et confiance des objectifs", objectivesDescription: "Source : objectifs et mesures Pilotage accessibles ; dernière mesure datée de chaque mois.", objectivesEmpty: "Comparaison non calculable", objectivesNoMeasure: "Aucune mesure d’objectif exploitable.", objectivesUnavailable: "La lecture des objectifs ou de leurs mesures est indisponible ou incomplète.",
    financeTitle: "Coûts, production, facturation et encaissement", financeDescription: "Source : périodes financières des projets accessibles.", financeCostRule: "Le coût total canonique est rapproché de sa ventilation achats + notes de frais, sans double comptage.", financeForecastRule: "ETC et EAC portefeuille utilisent uniquement la dernière période datée de chaque projet.", financeExcluded: "Prévision du portefeuille indisponible : au moins une période financière est sans date valide ou sans projet identifiable.", financeForecastIncomplete: "Au moins un projet ne dispose pas de toutes les mesures nécessaires à sa prévision.", financePartial: "La lecture de la source Finance est incomplète.", financeUnavailable: "La source Finance est indisponible.", financeEmpty: "Aucune période financière accessible.", financeUndatedOnly: "Aucune période financière avec une date exploitable.", financeNoAmount: "Aucun montant mensuel renseigné pour ces mesures.", financeNotCalculable: "Trajectoire financière non calculable", financeVariance: count => `${count} période(s) avec écart entre coût total et ventilation.`, financeIncomplete: count => `${count} période(s) sans coût total enregistré.`, financeUndated: count => `Périodes hors graphique pour date absente ou invalide : ${count}.`, financeGaps: "Les montants non renseignés apparaissent comme des valeurs manquantes.",
    series: { progress: "Progression", confidence: "Confiance", production: "Production", costs: "Coût total", invoiced: "Facturé", collected: "Encaissé", projects: "Projets" },
    portfolioTitle: "Portefeuille par statut", portfolioDescription: "Source : projets accessibles ; répartition selon leur statut canonique.", portfolioEmpty: "Aucun projet accessible", portfolioUnavailable: "Portefeuille non consolidable", portfolioEmptyDescription: "Le registre des projets ne contient aucune ligne dans ce périmètre.",
    decisionTitle: "Lecture décisionnelle", decisionDescription: "Interprétation du périmètre consolidé et de ses sources accessibles.", production: "Production cumulée", costs: "Coût total cumulé", etc: "ETC portefeuille", eac: "EAC portefeuille", margin: "Marge consolidée", publishedReports: "Rapports publiés", marginUnavailable: "Marge indisponible : vérifiez la couverture de la source, la production et le coût total.", marginArbitration: "La marge consolidée appelle un arbitrage : rapprocher le coût total de sa ventilation, du reste à faire et de la facturation.", marginControlled: "La marge consolidée est maîtrisée ; conserver la discipline de prévision et traiter les écarts projet avant qu’ils ne dégradent la terminaison.", projectStatuses: { active: "En cours", open: "Ouvert", in_progress: "En cours", blocked: "Bloqué", completed: "Clôturé", closed: "Clôturé", planned: "Planifié", cancelled: "Annulé", archived: "Archivé" },
  },
  alerts: {
    title: "Alertes de pilotage", description: "Sources : risques, livrables, non-conformités et objectifs accessibles.", unavailableTitle: "Synthèse des alertes non calculable", unavailableDescription: "Au moins une source est indisponible ou incomplète. Consultez les registres métier pour instruire les alertes connues.",
    empty: "Aucun élément ne requiert d’action dans les sources contrôlées.", sourceAction: "Consulter le registre",
    risks: { label: "Risques inacceptables", impact: "Exposition forte sur les objectifs, la marge ou les délais.", action: "Arbitrer le plan de réduction, le responsable et l’échéance." }, deliverables: { label: "Livrables en retard", impact: "Risque contractuel, satisfaction client et décalage de facturation.", action: "Replanifier avec accord, traiter la cause et sécuriser l’acceptation." }, nonconformities: { label: "NC échues", impact: "Écarts non maîtrisés et risque de récurrence.", action: "Finaliser 8D, preuves et contrôle d’efficacité." }, objectives: { label: "Objectifs bloqués", impact: "Trajectoire stratégique compromise sans décision.", action: "Décider d’un levier, d’un responsable et d’une nouvelle prévision." },
  },
  detail: {
    close:"Fermer",linkedProjects:"Projets rattachés",financeSources:"Périodes Finance rattachées",
    financeSourceAction:"Ouvrir Valorisation et marges",financeDenied:"Le module Finance n’est pas disponible dans votre périmètre.",
    financeUnavailable:"La lecture complète des périodes Finance n’a pas pu être confirmée.",
    financeMissingProject:"Ce rapport déclare Finance comme source, mais aucun projet rattaché et autorisé ne permet d’identifier ses périodes.",
    financeInvalidPeriod:"La période de ce rapport n’est pas exploitable pour rapprocher les périodes Finance.",
    financeEmpty:"Aucune période Finance accessible ne recouvre la période de ce rapport.",
    financeCollectionTitle:"Rapprochement facturation et encaissement",
    financeCollectionDescription:"Comparaison des montants canoniques des périodes Finance entièrement comprises dans la période du rapport, sans conversion de devise.",
    financeCollectionInvoiced:"Facturé",financeCollectionCollected:"Encaissé",financeCollectionRate:"Taux d’encaissement",
    financeCollectionCoverage:(measured,total)=>`${measured} période(s) mesurée(s) sur ${total}.`,
    financeCollectionPartial:"Comparaison indisponible : au moins une période, une devise ou un montant facturé/encaissé n’est pas mesurable.",
    financeCollectionMixed:currencies=>`Comparaison indisponible : plusieurs devises sont présentes (${currencies.join(", ")}) et aucun taux de conversion canonique n’est appliqué.`,
    financeCollectionNonAligned:"Comparaison indisponible : au moins une période Finance ne se trouve pas entièrement dans la période du rapport ; aucun prorata n’est inventé.",
    objectiveSources:"Objectifs mesurés sur la période",objectiveSourceAction:"Ouvrir l’objectif",objectiveFinanceProofAction:"Ouvrir la preuve Finance datée",
    objectiveUnavailable:"La projection autorisée des objectifs et de leurs mesures n’a pas pu être lue sans plafonnement. Les données hors de vos droits ne sont pas évaluées.",
    objectiveInvalidPeriod:"La période de ce rapport n’est pas exploitable pour rapprocher les mesures d’objectifs.",
    objectiveEmpty:"Aucune mesure d’objectif attribuable ne se trouve dans la période de ce rapport.",
    objectiveMeasuredOn:"Mesuré le",backToSourceReport:"Retour au rapport source",
  },
};

const en: Copy = {
  page: { title: "Reports & dashboards", subtitle: "Prepare, validate and retain management reviews with their reliability and decisions.", singular: "report", preview: "Preview", newReport: "New report" },
  tutorial: {
    description: "Prepare weekly, monthly, quarterly or on-demand reviews with a scope, reliability, summary, decisions and actions.\nEach report is a traceable, shareable snapshot.",
    objectives: ["Share one cross-functional source of truth.", "Detect drift and document decisions.", "Avoid duplicate data entry across modules."],
    steps: [{ title: "Scope", description: "Define scope, owner, period, target and reliability." }, { title: "Analyze", description: "Compare trajectory, trends, risks, quality and finance." }, { title: "Decide", description: "Record decisions, actions, due dates and evidence." }],
    analysisTitle: "How to read",
    analysisDescription: "Search and filters narrow the register and its export. Summary KPIs cover the organization. Access from Project 360 shows only reports linked to that project.",
    recommendations: ["Address critical alerts before consolidated averages.", "Explain every low-reliability report.", "Review sharing permissions before external distribution."],
  },
  form: {
    create: "Create report", edit: "Edit report", title: "Title", type: "Type", frequency: "Frequency", periodStart: "Period start", periodEnd: "Period end", owner: "Owner", reliability: "Reliability (%)", executiveSummary: "Executive summary", decisions: "Decisions", recommendedActions: "Recommended actions", status: "Status", save: "Save",
    validation: { title: "Enter a title.", date: "Enter a valid date.", percentage: "Enter a percentage from 0 to 100.", periodOrder: "The period end must be after its start.", check: "Check the form fields.", save: "The save could not be confirmed. Check the register before retrying.", denied: "Permission to change this record could not be confirmed.", unconfirmed:"The outcome is uncertain. Do not submit the report again: verify its exact record or close the draft to review the register.", verify:"Verify report", verifying:"Verifying…", close:"Close and review register" },
    reportTypes: { executive: "Executive", portfolio: "Portfolio", commercial: "Commercial", quality: "Quality", finance: "Finance", hr: "Human resources" },
    frequencies: { weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly", annual: "Annual", on_demand: "On demand" },
    statuses: { planned: "Planned", in_progress: "In progress", review: "In review", approved: "Approved", published: "Published" },
  },
  columns: { code: "Report no.", title: "Report", type: "Type", frequency: "Frequency", period: "Period", owner: "Owner", reliability: "Reliability", status: "Status" },
  common: { unavailable: "Unavailable", unassigned: "Unassigned" },
  kpis: {
    activeObjectives: "Active objectives", activeObjectivesDescription: "Objectives that still require monitoring or a decision.", weightedPipeline: "Weighted pipeline (EUR)", projects: "Active projects", projectsDescription: "Active portfolio from the Projects module.", resources: "Active resources", auditScore: "Audit score", margin: "Consolidated margin", openActions: "Open actions", criticalAlerts: "Critical alerts", criticalAlertsDescription: "Risks, deliverables and nonconformities requiring a decision.",
    opportunitiesRead: count => `${count} opportunity record(s) read · EUR only.`, auditUnavailable: "File count is unavailable or incomplete.", auditFiles: count => `${count} file(s) · no comparable score is available in this projection.`, staffingCoverage: value => `Project demand coverage · ${value}. Assigned hours / requested hours for comparable projects.`, marginDescription: value => `${value} of consolidated production.`, actionsDescription: (late, withoutDeadline) => `${late} overdue · ${withoutDeadline} without a due date`, sourceUnavailable: "Source unavailable or read is limited.",
  },
  filters: { status: "Pilotage status", allStatuses: "All statuses", owner: "Pilotage owner", allOwners: "All owners", axis: "Pilotage axis", allAxes: "All axes", reportType:"Report type", allReportTypes:"All report types", reportEnd: "Period ending by", objectiveDue: "Due by" },
  navigation: { label: "Pilotage workspace", pilotage: "Pilotage", analyses: "Charts", alerts: "Alerts" },
  sources: { aria: "Indicator sources", pipeline: "Pipeline source · Commerce", audits: "Audit source · Quality" },
  recordSelection:{unavailable:"Report unavailable",description:"This report cannot be opened in the current scope.",back:"Back to the reports register"},
  emptyRegister:{title:"No report recorded",description:"The Reports register read is complete and no row is recorded in this scope.",prepare:"Prepare the first report",unavailableTitle:"Reports register not confirmed",unavailableDescription:"The register read is unavailable or incomplete. Reload before creating a report to avoid a duplicate."},
  draftSources:{title:"Draft provenance",description:"These counts describe the sources currently accessible. The draft does not copy their data or replace their permissions.",labels:{commerce:"Commerce",projects:"Projects",resources:"Resources",quality:"Quality",finance:"Finance",objectives:"Objectives"},states:{complete:"complete read",empty:"no rows",partial:"capped read",unavailable:"source unavailable"},count:count=>`${count} row(s)`},
  states: { readOnly: "Pilotage actions are read-only because authorization could not be verified.", limitedProject: "This project scope is unavailable or incomplete.", limitedGlobal: "Some sources are unavailable or incomplete. Affected indicators remain unavailable when coverage is insufficient.", noFilteredResult: "No results match these filters", noProjectReport: "No report is linked to this project", projectScope: "Project scope", projectBack: "Back to Project 360", projectUnavailable: "The requested project is unavailable in this scope.", showOrganization: "Show the organisation register", loading: "Loading executive management…", loadError: "Executive management could not be loaded", retry: "Try again", archiveError: "Archiving could not be confirmed. Check the register.", coverage: "Management reporting coverage" },
  register: { title: "Reports & dashboards register", description: "Cards and table use the same source, scope and reading rules.", cards: "Cards", table: "Table", actions: "Actions", owner: "Owner", reliability: "Reliability", dueDate: "Due date", status: "Status", view: "View report", edit: "Edit report", archive: "Archive report", restore: "Restore report", visualLabel: "the Reports & dashboards table" },
  finality: { title: "Business purpose of reports", description: "A report is a dated, traceable snapshot for a decision review, not a new data-entry source.", collect: "Collect", collectValue: "Commerce, Projects, HR, Quality and Finance data", consolidate: "Consolidate", consolidateValue: "Scope, period and reliability", decide: "Decide", decideValue: "Decisions and accountable actions", publish: "Publish", publishValue: "Validated, shareable version" },
  analysis: {
    objectivesTitle: "Objective progress and confidence", objectivesDescription: "Source: accessible Pilotage objectives and measurements; latest dated measurement in each month.", objectivesEmpty: "Comparison unavailable", objectivesNoMeasure: "No usable objective measurement is available.", objectivesUnavailable: "Objectives or their measurements are unavailable or incomplete.",
    financeTitle: "Costs, production, billing and collection", financeDescription: "Source: accessible project financial periods.", financeCostRule: "Canonical total cost is reconciled with its purchases and expenses breakdown, without double counting.", financeForecastRule: "Portfolio ETC and EAC use only each project's latest dated period.", financeExcluded: "Portfolio forecast unavailable: at least one financial period has no valid date or identifiable project.", financeForecastIncomplete: "At least one project lacks the measures required for its forecast.", financePartial: "The Finance source read is incomplete.", financeUnavailable: "The Finance source is unavailable.", financeEmpty: "No financial period is accessible.", financeUndatedOnly: "No financial period has a usable date.", financeNoAmount: "No monthly amount is recorded for these measures.", financeNotCalculable: "Financial trajectory unavailable", financeVariance: count => `${count} period(s) differ between total cost and its breakdown.`, financeIncomplete: count => `${count} period(s) have no recorded total cost.`, financeUndated: count => `${count} period(s) are excluded from the chart because their date is missing or invalid.`, financeGaps: "Unrecorded amounts are shown as missing values.",
    series: { progress: "Progress", confidence: "Confidence", production: "Production", costs: "Total cost", invoiced: "Billed", collected: "Collected", projects: "Projects" },
    portfolioTitle: "Portfolio by status", portfolioDescription: "Source: accessible projects; breakdown by canonical status.", portfolioEmpty: "No accessible project", portfolioUnavailable: "Portfolio unavailable", portfolioEmptyDescription: "The project register has no row in this scope.",
    decisionTitle: "Decision view", decisionDescription: "Interpretation of the consolidated scope and its accessible sources.", production: "Cumulative production", costs: "Cumulative total cost", etc: "Portfolio ETC", eac: "Portfolio EAC", margin: "Consolidated margin", publishedReports: "Published reports", marginUnavailable: "Margin unavailable: check source coverage, production and total cost.", marginArbitration: "Consolidated margin requires a decision: reconcile total cost, its breakdown, remaining work and billing.", marginControlled: "Consolidated margin is under control; maintain forecast discipline and address project variance before it affects completion.", projectStatuses: { active: "In progress", open: "Open", in_progress: "In progress", blocked: "Blocked", completed: "Closed", closed: "Closed", planned: "Planned", cancelled: "Cancelled", archived: "Archived" },
  },
  alerts: {
    title: "Pilotage alerts", description: "Sources: accessible risks, deliverables, nonconformities and objectives.", unavailableTitle: "Alert summary unavailable", unavailableDescription: "At least one source is unavailable or incomplete. Review business registers to investigate known alerts.",
    empty: "No items require action in the sources reviewed.", sourceAction: "Open register",
    risks: { label: "Unacceptable risks", impact: "High exposure affecting objectives, margin or deadlines.", action: "Decide the mitigation plan, owner and due date." }, deliverables: { label: "Overdue deliverables", impact: "Contractual risk, customer satisfaction and delayed billing.", action: "Replan with approval, address the cause and secure acceptance." }, nonconformities: { label: "Overdue nonconformities", impact: "Uncontrolled variance and recurrence risk.", action: "Complete 8D, evidence and effectiveness checks." }, objectives: { label: "Blocked objectives", impact: "The strategic trajectory is at risk without a decision.", action: "Decide a lever, owner and revised forecast." },
  },
  detail: {
    close:"Close",linkedProjects:"Linked projects",financeSources:"Linked Finance periods",
    financeSourceAction:"Open Valuation and margins",financeDenied:"The Finance module is not available in your scope.",
    financeUnavailable:"A complete read of Finance periods could not be confirmed.",
    financeMissingProject:"This report declares Finance as a source, but no linked and authorised project identifies its periods.",
    financeInvalidPeriod:"This report period cannot be used to reconcile Finance periods.",
    financeEmpty:"No accessible Finance period overlaps this report period.",
    financeCollectionTitle:"Billing and collection reconciliation",
    financeCollectionDescription:"Comparison of canonical amounts from Finance periods fully contained in the report period, without currency conversion.",
    financeCollectionInvoiced:"Billed",financeCollectionCollected:"Collected",financeCollectionRate:"Collection rate",
    financeCollectionCoverage:(measured,total)=>`${measured} measured period(s) out of ${total}.`,
    financeCollectionPartial:"Comparison unavailable: at least one period, currency, billed amount or collected amount is not measurable.",
    financeCollectionMixed:currencies=>`Comparison unavailable: multiple currencies are present (${currencies.join(", ")}) and no canonical exchange rate is applied.`,
    financeCollectionNonAligned:"Comparison unavailable: at least one Finance period is not fully contained in the report period; no proration is inferred.",
    objectiveSources:"Objectives measured in the period",objectiveSourceAction:"Open objective",objectiveFinanceProofAction:"Open dated Finance evidence",
    objectiveUnavailable:"The authorised objectives and measurements projection could not be read without a cap. Data outside your permissions is not assessed.",
    objectiveInvalidPeriod:"This report period cannot be used to reconcile objective measurements.",
    objectiveEmpty:"No attributable objective measurement falls within this report period.",
    objectiveMeasuredOn:"Measured on",backToSourceReport:"Back to source report",
  },
};

const copies: Readonly<Record<PilotageReportsLanguage, Copy>> = { FR: fr, EN: en };

export function getPilotageReportsCopy(language: LanguageCode): Copy {
  return copies[language === "EN" ? "EN" : "FR"];
}

export function pilotageReportTypeLabel(value: unknown, language: LanguageCode) {
  const key = String(value ?? "") as ReportType;
  return getPilotageReportsCopy(language).form.reportTypes[key] ?? String(value || getPilotageReportsCopy(language).form.reportTypes.executive);
}

export function pilotageReportFrequencyLabel(value: unknown, language: LanguageCode) {
  const key = String(value ?? "") as Frequency;
  return getPilotageReportsCopy(language).form.frequencies[key] ?? String(value || "—");
}

export function pilotageReportStatusLabel(value: unknown, language: LanguageCode) {
  const key = String(value ?? "") as Status;
  return getPilotageReportsCopy(language).form.statuses[key] ?? String(value || "—");
}

export function formatPilotageReportDate(value: unknown, language: LanguageCode) {
  if (!value) return "—";
  const parsed = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? "—" : new Intl.DateTimeFormat(language === "EN" ? "en-US" : "fr-FR").format(parsed);
}

export function formatPilotageReportPercent(value: unknown, language: LanguageCode) {
  if (value === null || value === undefined || value === "") return getPilotageReportsCopy(language).common.unavailable;
  const measured = Number(value);
  if (!Number.isFinite(measured)) return getPilotageReportsCopy(language).common.unavailable;
  return `${new Intl.NumberFormat(language === "EN" ? "en-US" : "fr-FR", { maximumFractionDigits: 1 }).format(measured)} %`;
}

export function formatPilotageReportMonth(value: unknown, language: LanguageCode) {
  if (!value) return "—";
  const parsed = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? "—" : new Intl.DateTimeFormat(language === "EN" ? "en-US" : "fr-FR", { month: "short", year: "2-digit" }).format(parsed);
}

export function pilotageReportFormError(message: unknown, language: LanguageCode, objective?: {dateOrder: string; measure: string}) {
  const copy = getPilotageReportsCopy(language).form.validation;
  const normalized = String(message ?? "");
  const known: Readonly<Record<string, string>> = {
    "Renseignez le titre.": copy.title,
    "Saisissez une date valide.": copy.date,
    "Saisissez un pourcentage entre 0 et 100.": copy.percentage,
    "La fin de période doit suivre son début.": copy.periodOrder,
    "Vérifiez les champs du formulaire.": copy.check,
    "L’échéance doit suivre le début de l’objectif.": objective?.dateOrder ?? copy.date,
    "Renseignez une valeur numérique pour chaque mesure.": objective?.measure ?? copy.check,
    PILOTAGE_WRITE_DENIED: copy.denied,
    PILOTAGE_REPORT_UNCONFIRMED: copy.unconfirmed,
    NUMBERING_LIMIT_REACHED: language === 'EN' ? 'All 999 references of this type for this year have been used.' : 'Les 999 références de ce type pour cette année ont été consommées.',
    "Modification non confirmée. Relisez le registre avant de réessayer.": copy.save,
  };
  return Object.hasOwn(known, normalized) ? known[normalized] : copy.save;
}

