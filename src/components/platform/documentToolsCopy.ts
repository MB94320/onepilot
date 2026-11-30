import type { LanguageCode } from "@/config/translations";
import type { PageHelpContent } from "@/components/ui/PageHelp";

export type DocumentToolsLanguage = Extract<LanguageCode, "FR" | "EN">;
export type DocumentToolsMode =
  | "documents"
  | "library"
  | "templates"
  | "processes"
  | "sharing"
  | "automations";

export const DOCUMENT_TOOLS_MODES = [
  "documents",
  "library",
  "templates",
  "processes",
  "sharing",
  "automations",
] as const satisfies readonly DocumentToolsMode[];

/** Stable URL, workspace and dataset values. These never depend on locale. */
export const DOCUMENT_TOOLS_TECHNICAL_KEYS = {
  tabs: ["pilotage", "analyses", "alerts"],
  layouts: ["table", "cards"],
  scope: ["ged_q", "ged_module", "ged_phase", "ged_format"],
  workspace: ["ged_view", "ged_layout", "ged_document"],
  documentColumns: ["code", "title", "module", "phase", "category", "format", "version", "owner", "status", "download"],
  assistantColumns: ["code", "name", "domain", "autonomy", "trigger", "status", "owner", "successRate"],
} as const;

type ModeHelpContext = Pick<
  PageHelpContent,
  "objective" | "audience" | "whenToUse" | "expectedDecision" | "practicalExample"
>;

export type DocumentToolsCopy = Readonly<{
  language: DocumentToolsLanguage;
  modes: Readonly<Record<DocumentToolsMode, Readonly<{
    title: string;
    subtitle: string;
    help: PageHelpContent;
  }>>>;
  navigation: Readonly<{
    documentSelector: string;
    assistantSelector: string;
    tabs: Readonly<Record<"pilotage" | "analyses" | "alerts", string>>;
    layouts: Readonly<Record<"table" | "cards", string>>;
  }>;
  kpis: Readonly<{
    documents: Readonly<{
      referenced: string;
      files: string;
      mandatory: string;
      aiCompatible: string;
      filteredScope: string;
      fileReference: string;
      expectedControls: string;
      declaredCompatibility: string;
    }>;
    assistants: Readonly<{
      referenced: string;
      active: string;
      autonomy: string;
      filteredScope: string;
      catalogueStatus: string;
      declaredAutonomy: string;
      measured: string;
      measuredDescription: string;
    }>;
  }>;
  filters: Readonly<{
    module: string;
    allModules: string;
    phase: string;
    allPhases: string;
    format: string;
    allFormats: string;
    reset: string;
  }>;
  columns: Readonly<{
    documents: Readonly<Record<(typeof DOCUMENT_TOOLS_TECHNICAL_KEYS.documentColumns)[number], string>>;
    assistants: Readonly<Record<(typeof DOCUMENT_TOOLS_TECHNICAL_KEYS.assistantColumns)[number], string>>;
    actions: string;
  }>;
  actions: Readonly<{
    viewDocument: string;
    viewAssistant: string;
    edit: string;
    archive: string;
    restore: string;
    retry: string;
    backToRegister: string;
    backToQualityEvidence: string;
    download: string;
    close: string;
  }>;
  states: Readonly<{
    loadingRegister: string;
    unavailableRegister: string;
    loadingDescription: string;
    unavailableDescription: string;
    unavailableDocument: string;
    unavailableDocumentDescription: string;
    noResult: string;
    noResultDescription: string;
    missingTitle: string;
    missingDescription: string;
    conversationUnavailable: string;
    conversationUnavailableDescription: string;
    downloadDenied: string;
  }>;
  analysis: Readonly<{
    documentsTitle: string;
    documentsDescription: string;
    assistantsTitle: string;
    assistantsDescription: string;
    referencedSeries: string;
    documentsCoverageSeries: string;
    assistantsCoverageSeries: string;
    scopeTitle: string;
    documentsScopeDescription: string;
    assistantsScopeDescription: string;
    documentCoverage: (covered: number, total: number) => string;
    assistantCoverage: (covered: number, total: number) => string;
    mandatorySummary: (count: number) => string;
    aiCompatibilitySummary: (count: number) => string;
    autonomySummary: (count: number) => string;
  }>;
  alerts: Readonly<{
    documents: Readonly<{
      missingFiles: string;
      missingFilesDescription: string;
      mandatory: string;
      mandatoryDescription: string;
      masterReference: string;
      masterReferenceDescription: string;
    }>;
    assistants: Readonly<{
      inactive: string;
      inactiveDescription: string;
      errors: string;
      errorsDescription: string;
      supervision: string;
      supervisionDescription: string;
    }>;
  }>;
  drawer: Readonly<{
    module: string;
    phase: string;
    autonomy: string;
    trigger: string;
    catalogueVersion: string;
    catalogueStatus: string;
    sourceReference: string;
    internalReference: string;
    format: string;
    owner: string;
    unassigned: string;
    unknownFeminine: string;
    unknownMasculine: string;
    autonomyValues: Readonly<Record<"assisted" | "supervised" | "automatic", string>>;
    triggerValues: Readonly<Record<"manual" | "daily" | "monthly" | "event", string>>;
  }>;
}>;

type CopySeed = Omit<DocumentToolsCopy, "modes"> & Readonly<{
  modeText: Readonly<Record<DocumentToolsMode, Readonly<{
    title: string;
    subtitle: string;
    help: ModeHelpContext;
  }>>>;
  catalogueHelp: Readonly<Omit<PageHelpContent, keyof ModeHelpContext>>;
  assistantHelp: PageHelpContent;
}>;

const fr: CopySeed = {
  language: "FR",
  modeText: {
    documents: {
      title: "Documents & outils",
      subtitle: "Accédez aux modèles, procédures, processus et assistants qui sécurisent chaque étape métier.",
      help: {
        objective: "Repérer les supports documentaires qui accompagnent une étape métier.",
        audience: ["Équipes métier et responsables de module."],
        whenToUse: ["Préparer un jalon et identifier les supports obligatoires du module concerné."],
        expectedDecision: ["Identifier les supports à utiliser et les manques à signaler aux propriétaires."],
        practicalExample: "Avant une revue Projet, filtrez par module et phase, puis ouvrez les fiches sans fichier pour identifier les propriétaires à contacter.",
      },
    },
    library: {
      title: "Bibliothèque documentaire",
      subtitle: "Retrouvez les références applicables par module, phase, format, version et propriétaire.",
      help: {
        objective: "Identifier une référence applicable et retrouver sa version et son propriétaire.",
        audience: ["Collaborateurs à la recherche d’un document de référence et responsables documentaires."],
        whenToUse: ["Vérifier une référence avant de l’utiliser dans un dossier ou de la citer dans un livrable."],
        expectedDecision: ["Confirmer le périmètre d’application et la version à citer."],
        practicalExample: "Pour vérifier un plan qualité, recherchez son intitulé, ouvrez sa fiche et comparez la version du catalogue à l’historique.",
      },
    },
    templates: {
      title: "Modèles téléchargeables",
      subtitle: "Téléchargez des trames P6ONE prêtes à compléter, sans repartir d’un document vide.",
      help: {
        objective: "Retrouver une trame réutilisable parmi les références classées comme modèles.",
        audience: ["Personnes chargées de préparer un livrable, un compte rendu ou un dossier de contrôle."],
        whenToUse: ["Choisir le modèle de travail applicable avant de créer une copie à compléter."],
        expectedDecision: ["Vérifier le format et la version avant de télécharger le modèle."],
        practicalExample: "Pour préparer un compte rendu, recherchez son intitulé, filtrez le format, puis vérifiez la version avant le téléchargement.",
      },
    },
    processes: {
      title: "Processus & procédures",
      subtitle: "Comprenez les activités, responsabilités, contrôles, entrées, sorties et preuves attendues.",
      help: {
        objective: "Retrouver les références classées comme processus ou procédures qui encadrent une activité.",
        audience: ["Pilotes de processus et équipes responsables de l’exécution ou du contrôle."],
        whenToUse: ["Identifier la procédure applicable et les preuves à réunir avant un contrôle."],
        expectedDecision: ["Confirmer les étapes, responsabilités et preuves attendues."],
        practicalExample: "Avant un contrôle Qualité, filtrez le module et la phase, puis vérifiez la version de la procédure auprès de son propriétaire.",
      },
    },
    sharing: {
      title: "Partages documentaires",
      subtitle: "Préparez la diffusion contrôlée des documents et identifiez ceux encore sans fichier publié.",
      help: {
        objective: "Contrôler les références et les fichiers disponibles avant une diffusion documentaire.",
        audience: ["Propriétaires et personnes chargées de préparer la diffusion."],
        whenToUse: ["Identifier les fiches à régulariser et vérifier les droits avant de diffuser un document."],
        expectedDecision: ["Faire confirmer par le propriétaire la version, les destinataires et le circuit autorisé."],
        practicalExample: "Avant de transmettre une procédure, ouvrez Alertes, repérez les fiches sans fichier et faites confirmer la version à diffuser.",
      },
    },
    automations: {
      title: "Assistants & agents IA",
      subtitle: "Consultez le catalogue des assistants, leurs domaines et leur autonomie déclarée.",
      help: {
        objective: "Préparer une question métier et retrouver les sources accessibles dans l’organisation active.",
        audience: ["Responsables métier et utilisateurs autorisés à lire les sources de leur organisation."],
        whenToUse: ["Préparer une revue, retrouver un document ou vérifier des pièces en attente."],
        expectedDecision: ["Ouvrir la source métier et vérifier ses faits avant toute décision ou action."],
        practicalExample: "Depuis un Projet 360 accessible, ouvrez P6ONE Pulse, contrôlez les faits disponibles, puis suivez le lien vers la source.",
      },
    },
  },
  catalogueHelp: {
    whyItMatters: "Le catalogue décrit les références accessibles dans l’organisation. La fiche, l’historique et le téléchargement répondent à des vérifications distinctes.",
    howToRead: [
      "Dans Registre, recherchez un intitulé ou une référence et filtrez par module, phase ou format. Les filtres et les vues restent dans l’adresse après actualisation.",
      "Tableau compare les références par colonne. Cartes regroupe les informations par support. Ouvrez la fiche pour vérifier module, phase, version, statut et propriétaire.",
      "Agrandir facilite la lecture. Copier exige la lecture ; export et téléchargement exigent l’autorité d’export dans l’organisation active.",
    ],
    howToFill: ["Cette surface consulte le catalogue. La publication, la gestion du fichier maître et la modification utilisent leurs circuits autorisés distincts."],
    howToAnalyze: [
      "Les KPI portent sur les lignes filtrées, la présence déclarée du fichier, le caractère obligatoire et la compatibilité IA déclarée.",
      "Graphiques compare les références et la couverture par module. Alertes distingue les fichiers manquants des supports obligatoires.",
    ],
    recommendedActions: [
      "Si un fichier manque, communiquez la référence et la version au propriétaire avant usage.",
      "Si le registre est indisponible, réessayez. S’il est vide, réinitialisez les filtres puis vérifiez le périmètre.",
    ],
    commonMistakes: [
      "Conclure qu’un fichier est publiable ou téléchargeable à partir du seul statut du catalogue.",
      "Interpréter Compatible IA comme une mesure d’utilisation ou comme une réponse générée.",
    ],
  },
  assistantHelp: {
    objective: "Préparer une question métier et retrouver les sources accessibles dans l’organisation active.",
    audience: ["Responsables métier et utilisateurs autorisés à lire les sources de leur organisation."],
    whenToUse: ["Préparer une revue de projet ou de risques, relire une marge, retrouver un document ou vérifier les pièces en revue."],
    requiredInputs: ["Une organisation active, un domaine accessible et, si nécessaire, une référence métier canonique."],
    whyItMatters: "P6ONE Pulse prépare le contexte et ouvre les sources autorisées. Le registre décrit séparément le statut et l’autonomie déclarée des assistants P6ONE AI.",
    howToRead: [
      "Sélectionnez Domaine puis Question ou intention. Chaque lien respecte les modules du tenant et la page source vérifie ses propres droits.",
      "Le registre distingue les assistants référencés, leur statut déclaré, leur domaine et leur autonomie.",
    ],
    howToFill: [
      "Modifiez la question de travail dans la page. Le brouillon reste local et l’envoi attend un service d’inférence autorisé.",
      "Pour Projet, fournissez une référence canonique. Pour RH, conservez la ressource et la période explicites.",
    ],
    howToAnalyze: [
      "Une source absente ou restreinte reste indisponible ; elle n’est jamais convertie en zéro.",
      "Les résultats du registre ne prouvent ni l’exécution d’un fournisseur ni la disponibilité d’une conversation.",
    ],
    recommendedActions: ["Ouvrez la source métier, contrôlez son périmètre et relevez sa référence avant de poursuivre."],
    expectedDecision: ["Décider seulement à partir des sources effectivement accessibles et datées."],
    commonMistakes: ["Assimiler une fiche active à une exécution IA disponible.", "Interpréter un compteur indisponible comme zéro."],
    practicalExample: "Depuis Projet 360, ouvrez P6ONE Pulse, relisez la référence préremplie et contrôlez les faits dans leur source.",
  },
  navigation: {
    documentSelector: "Vue documentaire",
    assistantSelector: "Vue des assistants",
    tabs: { pilotage: "Registre", analyses: "Graphiques", alerts: "Alertes" },
    layouts: { table: "Tableau", cards: "Cartes" },
  },
  kpis: {
    documents: { referenced: "Supports référencés", files: "Fichiers maîtres référencés", mandatory: "Obligatoires", aiCompatible: "Compatibles IA", filteredScope: "Périmètre filtré", fileReference: "Référence du maître courant renseignée", expectedControls: "Contrôles ou preuves attendus", declaredCompatibility: "Compatibilité déclarée dans le catalogue" },
    assistants: { referenced: "Assistants référencés", active: "Statut actif déclaré", autonomy: "Autonomie supervisée ou automatique", filteredScope: "Périmètre filtré", catalogueStatus: "Statut du catalogue", declaredAutonomy: "Autonomie déclarée dans le registre", measured: "Assistants avec mesure", measuredDescription: "Taux valide associé à une exécution enregistrée" },
  },
  filters: { module: "Module", allModules: "Tous les modules", phase: "Phase", allPhases: "Toutes les phases", format: "Format", allFormats: "Tous les formats", reset: "Réinitialiser les filtres" },
  columns: {
    documents: { code: "Référence", title: "Document", module: "Module", phase: "Phase", category: "Catégorie", format: "Format", version: "Version", owner: "Propriétaire", status: "Statut", download: "Fichier référencé" },
    assistants: { code: "Référence", name: "Assistant", domain: "Domaine", autonomy: "Autonomie", trigger: "Déclenchement", status: "Statut", owner: "Responsable", successRate: "Taux de réussite mesuré" },
    actions: "Actions",
  },
  actions: { viewDocument: "Voir le document", viewAssistant: "Voir l’assistant", edit: "Modifier", archive: "Archiver", restore: "Réactiver", retry: "Réessayer", backToRegister: "Revenir au registre", backToQualityEvidence: "Retour à la preuve Qualité", download: "Télécharger", close: "Fermer" },
  states: { loadingRegister: "Chargement du registre", unavailableRegister: "Registre indisponible", loadingDescription: "Les indicateurs seront calculés après la lecture du catalogue.", unavailableDescription: "Le catalogue ne peut pas être lu dans ce périmètre.", unavailableDocument: "Document indisponible dans cette vue", unavailableDocumentDescription: "La référence demandée ne figure pas dans les fiches accessibles de cette vue.", noResult: "Aucun résultat", noResultDescription: "Aucun support ne correspond au périmètre sélectionné.", missingTitle: "Document sans titre", missingDescription: "Description à compléter.", conversationUnavailable: "Conversation indisponible", conversationUnavailableDescription: "Le registre décrit les assistants et leurs usages. La transmission des demandes et la génération attendent le service IA autorisé.", downloadDenied: "Le téléchargement nécessite une autorisation d’export." },
  analysis: {
    documentsTitle: "Documents par module", documentsDescription: "Références filtrées et fiches renseignant un fichier maître courant, par module. Les unités sont des fiches du catalogue.", assistantsTitle: "Assistants par domaine", assistantsDescription: "Références filtrées et statut actif déclaré par domaine. Les unités sont des fiches du registre.", referencedSeries: "Référencés", documentsCoverageSeries: "Maîtres référencés", assistantsCoverageSeries: "Statut actif déclaré", scopeTitle: "Lecture du périmètre filtré", documentsScopeDescription: "Couverture du catalogue et contrôles documentaires.", assistantsScopeDescription: "Statut et autonomie déclarés dans le registre.", documentCoverage: (covered, total) => `${covered} fiche(s) avec un fichier maître référencé sur ${total}.`, assistantCoverage: (covered, total) => `${covered} assistant(s) déclaré(s) actif(s) sur ${total}.`, mandatorySummary: count => `Vérifiez la version et la publication des ${count} support(s) obligatoire(s).`, aiCompatibilitySummary: count => `${count} support(s) déclarent une compatibilité IA.`, autonomySummary: count => `${count} assistant(s) déclarent une autonomie supervisée ou automatique. L’exécution reste contrôlée séparément.`
  },
  alerts: {
    documents: { missingFiles: "Fichiers manquants", missingFilesDescription: "Vérifiez la fiche et son historique avant de demander le fichier au propriétaire.", mandatory: "Supports obligatoires", mandatoryDescription: "Vérifiez la version, l’approbation et l’usage des supports obligatoires.", masterReference: "Référence maître", masterReferenceDescription: "Utilisez une référence maître par usage avec propriétaire, version, source et prochaine revue." },
    assistants: { inactive: "Assistants hors statut actif", inactiveDescription: "Le statut reflète la fiche du registre. Ouvrez-la pour lire l’état déclaré.", errors: "Erreurs déclarées", errorsDescription: "Examinez les fiches en erreur et vérifiez les conditions d’exécution avec le responsable.", supervision: "Vérifier le circuit de supervision", supervisionDescription: "Pour un assistant supervisé, identifiez la personne qui valide la sortie et les sources accessibles." },
  },
  drawer: { module: "Module", phase: "Phase", autonomy: "Autonomie", trigger: "Déclenchement", catalogueVersion: "Version du catalogue", catalogueStatus: "Statut du catalogue", sourceReference: "Référence source", internalReference: "Référence interne P6ONE", format: "Format", owner: "Propriétaire", unassigned: "Non affecté", unknownFeminine: "Non renseignée", unknownMasculine: "Non renseigné", autonomyValues: { assisted: "Assisté", supervised: "Supervisé", automatic: "Automatique" }, triggerValues: { manual: "Manuel", daily: "Quotidien", monthly: "Mensuel", event: "Sur événement" } },
};

const en: CopySeed = {
  language: "EN",
  modeText: {
    documents: { title: "Documents & tools", subtitle: "Access templates, procedures, processes and assistants that support each business step.", help: { objective: "Identify the documents supporting a business step.", audience: ["Business teams and module owners."], whenToUse: ["Prepare a milestone and identify required documents for the relevant module."], expectedDecision: ["Identify which documents to use and which gaps to report to their owners."], practicalExample: "Before a Project review, filter by module and phase, then open records without a file to identify their owners." } },
    library: { title: "Document library", subtitle: "Find applicable references by module, phase, format, version and owner.", help: { objective: "Identify an applicable reference, its version and its owner.", audience: ["People looking for a reference document and document owners."], whenToUse: ["Validate a reference before using it in a record or citing it in a deliverable."], expectedDecision: ["Confirm the scope of use and the version to cite."], practicalExample: "To validate a quality plan, search for its title, open the record and compare the catalogue version with version history." } },
    templates: { title: "Downloadable templates", subtitle: "Download ready-to-complete P6ONE templates instead of starting from an empty document.", help: { objective: "Find a reusable record classified as a template.", audience: ["People preparing a deliverable, meeting report or control record."], whenToUse: ["Select the applicable working template before creating a copy."], expectedDecision: ["Check format and version before downloading the template."], practicalExample: "To prepare a meeting report, search for its title, filter by format and check the version before download." } },
    processes: { title: "Processes & procedures", subtitle: "Understand activities, responsibilities, controls, inputs, outputs and expected evidence.", help: { objective: "Find process and procedure references governing an activity.", audience: ["Process owners and teams responsible for execution or control."], whenToUse: ["Identify the applicable procedure and evidence required before a control."], expectedDecision: ["Confirm the expected steps, responsibilities and evidence."], practicalExample: "Before a Quality control, filter by module and phase, then confirm the procedure version with its owner." } },
    sharing: { title: "Document sharing", subtitle: "Prepare controlled distribution and identify documents that still have no published file.", help: { objective: "Check available references and files before distributing a document.", audience: ["Document owners and people preparing distribution."], whenToUse: ["Identify records to correct and verify rights before distribution."], expectedDecision: ["Have the owner confirm the version, recipients and authorized distribution workflow."], practicalExample: "Before sending a procedure, open Alerts, identify records without files and confirm the version to distribute." } },
    automations: { title: "AI assistants & agents", subtitle: "Review the assistant catalogue, business domains and declared autonomy.", help: { objective: "Prepare a business question and find accessible sources in the active organization.", audience: ["Business owners and users authorized to read their organization’s sources."], whenToUse: ["Prepare a review, find a document or inspect items awaiting review."], expectedDecision: ["Open the business source and verify its facts before any decision or action."], practicalExample: "From an accessible Project 360, open P6ONE Pulse, inspect available facts and follow the source link." } },
  },
  catalogueHelp: {
    whyItMatters: "The catalogue describes references accessible in the organization. The record, version history and download answer separate control questions.",
    howToRead: ["In Register, search by title or reference and filter by module, phase or format. Filters and views remain in the URL after refresh.", "Table compares references by column. Cards group information by record. Open a record to check module, phase, version, status and owner.", "Expand improves readability. Copy requires READ; export and download require EXPORT authority in the active organization."],
    howToFill: ["This surface reads the catalogue. Publication, master-file management and editing use separate authorized workflows."],
    howToAnalyze: ["KPIs cover filtered records, declared file presence, mandatory status and declared AI compatibility.", "Charts compare references and coverage by module. Alerts distinguish missing files from mandatory documents."],
    recommendedActions: ["If a file is missing, send its reference and version to the owner before use.", "If the register is unavailable, retry. If it is empty, reset filters and check the scope."],
    commonMistakes: ["Assuming a file can be published or downloaded from catalogue status alone.", "Treating AI compatible as measured usage or a generated response."],
  },
  assistantHelp: {
    objective: "Prepare a business question and find accessible sources in the active organization.",
    audience: ["Business owners and users authorized to read their organization’s sources."],
    whenToUse: ["Prepare a project or risk review, inspect a margin, find a document or check items in review."],
    requiredInputs: ["An active organization, an accessible domain and, when needed, a canonical business reference."],
    whyItMatters: "P6ONE Pulse prepares context and opens authorized sources. The register separately describes the status and declared autonomy of P6ONE AI assistants.",
    howToRead: ["Select Domain then Question or intent. Each link respects tenant modules and each source page checks its own permissions.", "The register distinguishes referenced assistants, declared status, domain and autonomy."],
    howToFill: ["Edit the working question locally. Sending remains unavailable until an authorized inference service is connected.", "For Project, provide a canonical reference. For HR, keep the resource and period explicit."],
    howToAnalyze: ["A missing or restricted source remains unavailable and is never converted to zero.", "Register entries do not prove provider execution or conversation availability."],
    recommendedActions: ["Open the business source, check its scope and note its reference before continuing."],
    expectedDecision: ["Decide only from sources that are accessible and dated."],
    commonMistakes: ["Treating an active record as proof that AI execution is available.", "Treating an unavailable count as zero."],
    practicalExample: "From Project 360, open P6ONE Pulse, review the prefilled reference and validate facts in their source.",
  },
  navigation: { documentSelector: "Document view", assistantSelector: "Assistant view", tabs: { pilotage: "Register", analyses: "Charts", alerts: "Alerts" }, layouts: { table: "Table", cards: "Cards" } },
  kpis: {
    documents: { referenced: "Referenced documents", files: "Referenced master files", mandatory: "Mandatory", aiCompatible: "AI compatible", filteredScope: "Filtered scope", fileReference: "Current master reference provided", expectedControls: "Expected controls or evidence", declaredCompatibility: "Compatibility declared in the catalogue" },
    assistants: { referenced: "Referenced assistants", active: "Declared active", autonomy: "Supervised or automatic autonomy", filteredScope: "Filtered scope", catalogueStatus: "Catalogue status", declaredAutonomy: "Autonomy declared in the register", measured: "Assistants with measurements", measuredDescription: "Valid rate backed by a recorded run" },
  },
  filters: { module: "Module", allModules: "All modules", phase: "Phase", allPhases: "All phases", format: "Format", allFormats: "All formats", reset: "Reset filters" },
  columns: {
    documents: { code: "Reference", title: "Document", module: "Module", phase: "Phase", category: "Category", format: "Format", version: "Version", owner: "Owner", status: "Status", download: "Referenced file" },
    assistants: { code: "Reference", name: "Assistant", domain: "Domain", autonomy: "Autonomy", trigger: "Trigger", status: "Status", owner: "Owner", successRate: "Measured success rate" },
    actions: "Actions",
  },
  actions: { viewDocument: "View document", viewAssistant: "View assistant", edit: "Edit", archive: "Archive", restore: "Restore", retry: "Retry", backToRegister: "Back to register", backToQualityEvidence: "Back to Quality evidence", download: "Download", close: "Close" },
  states: { loadingRegister: "Loading register", unavailableRegister: "Register unavailable", loadingDescription: "Indicators will be calculated after the catalogue is read.", unavailableDescription: "The catalogue cannot be read in this scope.", unavailableDocument: "Document unavailable in this view", unavailableDocumentDescription: "The requested reference is not present in accessible records for this view.", noResult: "No results", noResultDescription: "No record matches the selected scope.", missingTitle: "Untitled document", missingDescription: "Description to be completed.", conversationUnavailable: "Conversation unavailable", conversationUnavailableDescription: "The register describes assistants and their uses. Request transmission and generation await the authorized AI service.", downloadDenied: "Download requires EXPORT authority." },
  analysis: {
    documentsTitle: "Documents by module", documentsDescription: "Filtered references and records with a current master file, by module. Units are catalogue records.", assistantsTitle: "Assistants by domain", assistantsDescription: "Filtered references and declared active status by domain. Units are register records.", referencedSeries: "Referenced", documentsCoverageSeries: "Referenced masters", assistantsCoverageSeries: "Declared active", scopeTitle: "Filtered-scope reading", documentsScopeDescription: "Catalogue coverage and document controls.", assistantsScopeDescription: "Declared status and autonomy in the register.", documentCoverage: (covered, total) => `${covered} record(s) with a referenced master file out of ${total}.`, assistantCoverage: (covered, total) => `${covered} assistant(s) declared active out of ${total}.`, mandatorySummary: count => `Check the version and publication of ${count} mandatory document(s).`, aiCompatibilitySummary: count => `${count} document(s) declare AI compatibility.`, autonomySummary: count => `${count} assistant(s) declare supervised or automatic autonomy. Execution is controlled separately.`
  },
  alerts: {
    documents: { missingFiles: "Missing files", missingFilesDescription: "Check the record and version history before asking the owner for the file.", mandatory: "Mandatory documents", mandatoryDescription: "Check version, approval and use of mandatory documents.", masterReference: "Master reference", masterReferenceDescription: "Use one master reference per purpose, with owner, version, source and next review." },
    assistants: { inactive: "Assistants not active", inactiveDescription: "Status reflects the register record. Open it to read the declared state.", errors: "Declared errors", errorsDescription: "Review error records and execution conditions with the domain owner.", supervision: "Check the supervision workflow", supervisionDescription: "For a supervised assistant, identify who validates output and which sources are accessible." },
  },
  drawer: { module: "Module", phase: "Phase", autonomy: "Autonomy", trigger: "Trigger", catalogueVersion: "Catalogue version", catalogueStatus: "Catalogue status", sourceReference: "Source reference", internalReference: "Internal P6ONE reference", format: "Format", owner: "Owner", unassigned: "Unassigned", unknownFeminine: "Not provided", unknownMasculine: "Not provided", autonomyValues: { assisted: "Assisted", supervised: "Supervised", automatic: "Automatic" }, triggerValues: { manual: "Manual", daily: "Daily", monthly: "Monthly", event: "On event" } },
};

const seeds: Readonly<Record<DocumentToolsLanguage, CopySeed>> = { FR: fr, EN: en };

export function resolveDocumentToolsLanguage(language: LanguageCode): DocumentToolsLanguage {
  return language === "EN" ? "EN" : "FR";
}

export function formatAssistantSuccessRate(value: unknown, language: LanguageCode) {
  const resolvedLanguage = resolveDocumentToolsLanguage(language);
  if (value === null || value === undefined || value === "") return resolvedLanguage === "EN" ? "Not measured" : "Non mesuré";
  const measured = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(measured) || measured < 0 || measured > 100) return resolvedLanguage === "EN" ? "Not measured" : "Non mesuré";
  const formatted = new Intl.NumberFormat(resolvedLanguage === "EN" ? "en-US" : "fr-FR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(measured);
  return `${formatted} %`;
}

/** The database defaults the rate to zero, so a rate is evidence only after a recorded run. */
export function measuredAssistantSuccessRate(value:unknown,lastRunAt:unknown) {
  if(typeof lastRunAt!=='string'||!lastRunAt.trim()||!Number.isFinite(Date.parse(lastRunAt)))return null;
  const rate=typeof value==='number'||(typeof value==='string'&&value.trim())?Number(value):NaN;
  return Number.isFinite(rate)&&rate>=0&&rate<=100?rate:null;
}

export function formatAssistantMeasuredSuccessRate(value: unknown, lastRunAt: unknown, language: LanguageCode) {
  return formatAssistantSuccessRate(measuredAssistantSuccessRate(value,lastRunAt),language);
}

function buildModes(seed: CopySeed): DocumentToolsCopy["modes"] {
  return Object.fromEntries(DOCUMENT_TOOLS_MODES.map(mode => {
    const current = seed.modeText[mode];
    const help = mode === "automations"
      ? seed.assistantHelp
      : { ...seed.catalogueHelp, ...current.help };
    return [mode, { title: current.title, subtitle: current.subtitle, help }];
  })) as DocumentToolsCopy["modes"];
}

export function getDocumentVersionRecoveryCopy(language:LanguageCode){
 return language==='EN'?{
  orphan:'Version link has no accessible record',orphanDescription:'Open a record in the catalogue before selecting its version history.',
  clearAddress:'Clear version link',history:'Back to version history',selected:'Selected version details',
  master:'Switch to the master file',downloadMaster:'Download the current master file',masterTitle:'Master file and version history',masterDetail:'The governed download targets the catalogue’s current master reference, not the file of the selected historical version.',
  noMasterDetail:'No current master file is referenced. Only version metadata is available in this view.',
 }:{
  orphan:'Lien de version sans fiche accessible',orphanDescription:'Ouvrez une fiche dans le catalogue avant de sélectionner une version de son historique.',
  clearAddress:'Retirer le lien de version',history:'Retour à l’historique des versions',selected:'Détail de la version sélectionnée',
  master:'Passer au fichier maître',downloadMaster:'Télécharger le fichier maître courant',masterTitle:'Fichier maître et historique des versions',masterDetail:'Le téléchargement gouverné cible la référence maître courante du catalogue, pas le fichier de la version historique sélectionnée.',
  noMasterDetail:'Aucun fichier maître courant n’est référencé. Seules les métadonnées des versions sont consultables dans cette vue.',
 };
}

export function getDocumentToolsCopy(language: LanguageCode): DocumentToolsCopy {
  const seed = seeds[resolveDocumentToolsLanguage(language)];
  return {
    language: seed.language,
    modes: buildModes(seed),
    navigation: seed.navigation,
    kpis: seed.kpis,
    filters: seed.filters,
    columns: seed.columns,
    actions: seed.actions,
    states: seed.states,
    analysis: seed.analysis,
    alerts: seed.alerts,
    drawer: seed.drawer,
  };
}

export function getDocumentToolsModeCopy(language: LanguageCode, mode: DocumentToolsMode) {
  return getDocumentToolsCopy(language).modes[mode];
}
