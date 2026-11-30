"use client";

import { useState } from "react";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import {useMutation,useQuery} from "@tanstack/react-query";
import {documentCataloguePath,documentStatusLabel,normalizeDocumentIdentifier,type DocumentReviewEntry,type DocumentVersionRead} from "@/lib/business/documentReferences";
import {documentPulseReviewSelection,documentReviewFromPulseHref} from "@/lib/business/documentContextLinks";
import {assistantSelection} from "@/lib/business/assistantTopics";
import {pulseCommerceDossierId,pulseCommerceOpportunitySelection,pulseCommerceRead,pulseCommerceReadFailure,pulseCommerceSource,readPulseCommerceDossier} from "@/lib/business/assistantCommerceSource";
import {commercialDocumentStatus} from '@/components/p6/p6CommercialDocumentsCopy';
import {readPulseQualitySource} from '@/lib/business/assistantQualitySource';
import {pulseMilestoneProjectId,pulseProjectMilestoneHref,readPulseProjectMilestoneSource} from '@/lib/business/assistantProjectMilestones';
import {readPulseCollectionSource} from '@/lib/business/assistantFinanceCollections';
import {pulseAuditPage,pulseAuditRead,pulseAuditReadFailure,pulseAuditSearchLimit,pulseAuditSource} from "@/lib/business/assistantAuditSource";
import {ambiguousPulseParameters,pulseDocumentSourceState,pulseDraftContextKey,pulseProjectAnalysisSourceMatches,pulseProjectContextLinks,pulseProjectReadFailure,pulseProjectReturnHref,pulseRequestedDocumentRead,pulseResourceReturnHref,pulseWorkspaceDefaults,type PulseProjectContextLink} from "@/lib/business/assistantPreparationContext";
import {useWorkspaceQuery} from "@/components/p6/useWorkspaceQuery";
import {mergeWorkspaceQuery,readWorkspaceQuery,type WorkspaceFields} from "@/lib/p6-ui/workspaceQuery";
import {useP6Tenant} from "@/components/p6/P6TenantContext";
import {assistantProjectReference,assistantRequestedProject,type AssistantProjectFacts} from "@/lib/business/assistantProjectFacts";
import {assistantDocumentEvidenceResult,assistantDocumentPage,assistantDocumentReviewEntries,assistantDocumentSearch,assistantDocumentSourceSelection,readAssistantDocumentEvidenceVersions} from '@/lib/business/assistantDocumentSearch';
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import type {PulseProjectAnalysis} from '@/lib/server/pulseProjectAnalysis';
import {formatP6Currency,formatP6Date,formatP6Month,formatP6Number} from "@/lib/p6-ui/formatters";
import { P6Button,P6CoverageNotice,P6PropertyGrid } from "@/components/p6/P6Primitives";
import { goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import {P6Pagination} from '@/components/p6/P6TableToolbar';
import { P6DateInput } from '@/components/p6/P6DateInput';
import { HrSectionCard } from "@/components/hr/HrReferenceUi";
import {P6PulseIcon} from '@/components/branding/P6PulseIcon';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {P6DocumentVersionHistory} from '@/components/p6/P6DocumentVersionHistory';
import {documentVersionPulseCopy,pulseDocumentReviewVersionReturnHref,pulseDocumentVersionReturnHref} from '@/lib/business/documentVersionPulseNavigation';
import {commerceGeneratedPulseCatalogueHref} from '@/lib/business/commerceGeneratedDocuments';

const milestonePreviewSize=10;
const milestoneCopy={
 FR:{title:'Jalons du projet',loading:'Lecture du registre des jalons…',auth:'Reconnectez-vous pour lire les jalons.',
  denied:'Vous n’avez pas accès aux jalons de ce projet.',unavailable:'Le registre des jalons est indisponible.',
  partial:'La lecture est partielle. Seuls les jalons confirmés de cet extrait sont affichés.',
  none:'Aucun jalon accessible pour ce projet.',planned:'Date planifiée',forecast:'Date prévisionnelle',actual:'Date réelle',
  critical:'Jalon critique',excerpt:(shown:string,total:string)=>`${shown} jalons affichés sur ${total} accessibles. Consultez le planning pour le registre complet.`},
 EN:{title:'Project milestones',loading:'Reading the milestone register…',auth:'Sign in again to read milestones.',
  denied:'You do not have access to this project’s milestones.',unavailable:'The milestone register is unavailable.',
  partial:'Coverage is partial. Only confirmed milestones in this excerpt are shown.',
  none:'There are no accessible milestones for this project.',planned:'Planned date',forecast:'Forecast date',actual:'Actual date',
  critical:'Critical milestone',excerpt:(shown:string,total:string)=>`Showing ${shown} of ${total} accessible milestones. Open the schedule for the complete register.`},
};
const commerceDossierPreviewSize=10;
const commerceDossierCopy={
 FR:{
  inspect:'Préparer la revue de cette opportunité',title:'Dossier de revue commerciale',
  guide:'Choisissez une opportunité accessible depuis le pipeline pour préparer sa revue.',
  pipeline:'Revenir au pipeline',loading:'Lecture du dossier avant-vente…',avv:'Ouvrir le dossier avant-vente',
  documents:'Devis et commandes rattachés',quote:'Devis',order:'Commande',
  excerpt:(shown:string,total:string)=>`${shown} fiches sur ${total} affichées. Ouvrez le dossier avant-vente pour voir la liste complète.`,
  empty:'Aucun devis ni commande accessible n’est rattaché à cette opportunité.',
  partial:'La liste des devis et commandes n’a pas pu être confirmée pour cette opportunité.',
 },
 EN:{
  inspect:'Prepare a review of this opportunity',title:'Sales review dossier',
  guide:'Choose an accessible opportunity from the pipeline to prepare its review.',
  pipeline:'Back to the pipeline',loading:'Reading the pre-sales dossier…',avv:'Open the pre-sales dossier',
  documents:'Linked quotes and orders',quote:'Quote',order:'Order',
  excerpt:(shown:string,total:string)=>`Showing ${shown} of ${total} records. Open the pre-sales dossier for the complete list.`,
  empty:'No accessible quote or order is linked to this opportunity.',
  partial:'The quotes and orders for this opportunity could not be confirmed.',
 },
};
const commerceSourceCopy={
 FR:{
  title:'Sources commerciales',description:'Consultez les opportunités ouvertes du périmètre Commerce autorisé et ouvrez chaque fiche dans son registre.',
  show:'Lire les sources Commerce',hide:'Replier les sources Commerce',loading:'Lecture des sources Commerce…',
  auth:'Reconnectez-vous pour lire les sources Commerce.',forbidden:'La lecture des sources Commerce n’est pas autorisée.',
  unavailable:'La source Commerce est indisponible ou ne correspond pas à l’organisation sélectionnée.',
  retry:'Relire la source',empty:'Aucune opportunité ouverte dans le périmètre lu.',
  count:'Opportunités ouvertes',partialCount:'Opportunités ouvertes dans l’extrait',
  weighted:'Pipeline ouvert pondéré en EUR',partial:'La lecture du registre est plafonnée. Le montant consolidé reste indisponible.',
  outsideEur:'Opportunités exclues du montant, hors EUR',missing:'Des montants, probabilités ou devises inconnus empêchent de calculer un montant complet.',
  monthly:'Prévisions pondérées par mois', forecastMonth:'Ouvrir le mois dans les prévisions', undated:'Opportunités EUR sans date cible', noForecast:'Aucune opportunité EUR datée dans le périmètre lu.',
  excerpt:'Dernières opportunités ouvertes dans l’extrait',target:'Date cible',calculation:'Somme des montants EUR ouverts multipliés par leur probabilité. Les autres devises ne sont pas converties.',
  selected:'Opportunité source confirmée', invalidSelection:'La référence de l’opportunité est invalide.',
  missingSelection:'L’opportunité n’apparaît plus parmi les opportunités ouvertes accessibles.', partialSelection:'L’extrait est plafonné et ne confirme pas l’opportunité demandée.',clearSelection:'Effacer l’opportunité demandée',
 },
 EN:{
  title:'Sales sources',description:'Read open opportunities in your authorized Sales scope and open each record in its register.',
  show:'Read Sales sources',hide:'Collapse Sales sources',loading:'Reading Sales sources…',
  auth:'Sign in again to read Sales sources.',forbidden:'You do not have permission to read Sales sources.',
  unavailable:'The Sales source is unavailable or does not match the selected organization.',
  retry:'Read source again',empty:'No open opportunities in the scope read.',
  count:'Open opportunities',partialCount:'Open opportunities in the excerpt',
  weighted:'Weighted open pipeline in EUR',partial:'The register read is capped. The consolidated amount remains unavailable.',
  outsideEur:'Opportunities excluded from the amount, outside EUR',missing:'Unknown amounts, probabilities or currencies prevent a complete total.',
  monthly:'Monthly weighted forecast', forecastMonth:'Open month in forecasts', undated:'EUR opportunities without a target date', noForecast:'No dated EUR opportunities in the scope read.',
  excerpt:'Latest open opportunities in the excerpt',target:'Target date',calculation:'Sum of open EUR amounts weighted by their probability. Other currencies are not converted.',
  selected:'Confirmed source opportunity', invalidSelection:'The opportunity reference is invalid.',
  missingSelection:'The opportunity is no longer in the accessible open opportunities.', partialSelection:'The excerpt is capped and does not confirm the requested opportunity.',clearSelection:'Clear the requested opportunity',
 },
} as const;
const qualityRiskCopy={
 FR:{title:'Risques et actions liés au projet',description:'Vérifiez la référence du projet pour lire un extrait de ses risques et des actions qui leur sont rattachées.',loading:'Lecture des sources Qualité…',forbidden:'Vous n’avez pas accès aux sources Qualité de ce projet.',unavailable:'Les sources Qualité du projet sont indisponibles.',auth:'Reconnectez-vous pour consulter les sources Qualité.',risks:'Risques accessibles dans l’extrait',actions:'Actions rattachées aux risques dans l’extrait',noRisks:'Aucun risque confirmé dans cet extrait.',noActions:'Aucune action rattachée confirmée dans cet extrait.'},
 EN:{title:'Project risks and related actions',description:'Confirm the project reference to read an excerpt of its risks and related actions.',loading:'Reading Quality sources…',forbidden:'You do not have access to this project’s Quality sources.',unavailable:'The project’s Quality sources are unavailable.',auth:'Sign in again to view Quality sources.',risks:'Accessible risks in the excerpt',actions:'Risk actions in the excerpt',noRisks:'No risk was confirmed in this excerpt.',noActions:'No related action was confirmed in this excerpt.'},
} as const;
const qualityPriorityCopy={
 FR:{actionsTitle:'Actions ouvertes du projet',actionsDescription:'Vérifiez la référence du projet pour lire les actions ouvertes par échéance. La date replanifiée est prioritaire.',openActions:'Actions ouvertes dans l’extrait',noOpenActions:'Aucune action ouverte confirmée dans cet extrait.',riskScore:'Score brut (probabilité × impact, sur 16)',unrated:'Non évalué',dueDate:'Échéance',noDueDate:'Échéance indisponible'},
 EN:{actionsTitle:'Open project actions',actionsDescription:'Confirm the project reference to read its open actions by due date. Any rescheduled date takes precedence.',openActions:'Open actions in the excerpt',noOpenActions:'No open action was confirmed in this excerpt.',riskScore:'Inherent score (probability × impact, out of 16)',unrated:'Not assessed',dueDate:'Due date',noDueDate:'Due date unavailable'},
} as const;
const auditSourceCopy={
 FR:{
  title:'Sources de la revue d’audit',show:'Lire les audits autorisés',hide:'Replier les sources d’audit',loading:'Lecture du registre des audits…',
  auth:'Reconnectez-vous pour lire les audits.',forbidden:'La lecture de ce registre d’audit n’est pas autorisée.',
  unavailable:'Le registre des audits est indisponible dans ce périmètre.',empty:'Aucun audit accessible dans le registre.',
  count:(shown:string,total:string)=>`${shown} audit(s) affiché(s) sur ${total} accessible(s).`,
  description:'Recherchez par référence, titre ou projet. Ouvrez la fiche d’audit pour consulter les constats, procédures et preuves.',
  search:'Rechercher dans le registre des audits',clear:'Effacer la recherche',noMatches:'Aucun audit accessible ne correspond à cette recherche.',
  invalidSearch:'La recherche est invalide. Effacez-la pour retrouver les audits accessibles.',
  filtered:(total:string,count:string)=>`${total} audit(s) accessible(s), ${count} résultat(s) pour la recherche.`,
 },
 EN:{
  title:'Audit review sources',show:'Read authorized audits',hide:'Collapse audit sources',loading:'Reading the audit register…',
  auth:'Sign in again to read audits.',forbidden:'You do not have permission to read this audit register.',
  unavailable:'The audit register is unavailable in this scope.',empty:'No accessible audit in the register.',
  count:(shown:string,total:string)=>`${shown} of ${total} accessible audit records displayed.`,
  description:'Search by reference, title or project. Open an audit record to review its findings, procedures and evidence.',
  search:'Search the audit register',clear:'Clear search',noMatches:'No accessible audit matches this search.',
  invalidSearch:'The search is invalid. Clear it to see the accessible audits.',
  filtered:(total:string,count:string)=>`${total} accessible audit records, ${count} search results.`,
 },
} as const;

const preparationCopy = {
 FR: {
  description:'Assistant conversationnel de P6ONE AI · choisissez un domaine et une intention pour retrouver les routes sources autorisées de l’organisation.',
  preparation:'Préparation de la demande',domain:'Domaine',chooseDomain:'Choisir un domaine',intent:'Question ou intention',chooseIntent:'Choisir une intention',
  contextSources:'Contexte et routes sources',organization:'Organisation',sourceCoverage:'Couverture des routes sources',complete:'Toutes attendues autorisées',partial:'Certaines autorisées',unavailable:'Aucune autorisée',coverageBasis:'Méthode de couverture',authorizationOnly:'Autorisations et contexte uniquement',
  invalidResource:'Le filtre ressource est invalide.',resourceForwarded:'Filtre ressource transmis aux pages RH. Chaque page vérifie l’accès à la ressource.',removeResource:'Retirer le filtre ressource',returnToResource:'Revenir à Ressource 360',
  documentSourceTitle:'Source documentaire gouvernée',documentSourceLoading:'Vérification du contexte documentaire autorisé…',documentSourceUnavailable:'Le contexte documentaire courant est indisponible. Aucune source GED en cache n’est utilisée.',documentSourceForbidden:'Le module GED n’est pas autorisé dans ce périmètre.',
  absencePeriod:'Période de consultation des absences',from:'Du',to:'Au',invalidAbsencePeriod:'Corrigez les dates pour ouvrir les absences de cette période.',
  documentQuery:'Document recherché',documentQueryPlaceholder:'Référence, titre ou propriétaire',invalidDocumentQuery:'La recherche documentaire doit contenir au plus 120 caractères sans caractère de contrôle.',
  searchCatalogue:'Rechercher dans le catalogue',searchDescription:'Lecture directe des métadonnées autorisées : référence, titre, propriétaire et statut.',searchingCatalogue:'Recherche dans le catalogue…',searchEmpty:'Aucune fiche accessible ne correspond à cette recherche.',searchResults:'Résultats documentaires',searchCount:(count:number)=>`${count} fiche(s) accessible(s) trouvée(s).`,documentOwner:'Propriétaire',unassigned:'Non renseigné',searchUnavailable:'La recherche dans le catalogue est indisponible.',
  useSearchSource:'Utiliser comme source',selectedSearchSource:'Source documentaire retenue',selectedSearchSourceNotice:'Seules les métadonnées autorisées de cette fiche sont retenues. Le contenu du fichier n’est ni lu ni analysé.',
  evidenceTitle:'Couverture de la preuve documentaire',evidenceLoading:'Lecture du registre de versions…',evidenceRetry:'Relire la couverture',
  evidenceUnavailable:'La couverture documentaire est indisponible.',evidenceForbidden:'La lecture de cette couverture documentaire n’est pas autorisée.',evidenceAuth:'Reconnectez-vous pour lire la couverture documentaire.',evidenceIncomplete:'La réponse de couverture documentaire est incomplète.',
  masterFile:'Fichier maître',masterReferenced:'Référence déclarée',masterMissing:'Aucune référence déclarée',masterUnknown:'État non disponible',versionRegistry:'Versions accessibles',latestVersion:'Dernière version enregistrée',noVersion:'Aucune version enregistrée',
  evidenceComplete:'Le fichier maître et au moins une version sont référencés dans les registres accessibles.',evidencePartial:'La source reste exploitable, mais sa couverture documentaire est partielle.',evidenceLimit:'Cette qualification porte sur les métadonnées et l’historique autorisés. Elle ne lit pas le fichier et ne confirme ni son contenu ni son approbation métier.',
  workQuestion:'Question de travail',draftNotice:'Le brouillon reste dans cette page jusqu’à l’envoi pour analyse.',
  readOnlyDraftNotice:'Cette vue consulte les sources autorisées. La question reste un brouillon local et aucun moteur d’analyse ne la reçoit.',
  accessibleSources:'Routes métier autorisées',noSource:'Aucune route source autorisée pour cette intention dans votre périmètre.',unusableSources:'Routes sources non utilisables par P6ONE Pulse pour cette intention :',
  moduleDenied:'module non autorisé',contextInvalid:'contexte à corriger',coverageLimit:'Cette couverture confirme les routes attendues autorisées et le contexte local. La disponibilité et la complétude sont vérifiées à la lecture. La lecture détaillée intervient dans les sections Sources ci-dessous.',incompleteGuard:'Aucune analyse ne sera présentée comme complète tant que ces routes restent indisponibles.',
  analyze:'Analyser le projet',analyzing:'Analyse du projet…',analysis:'Analyse Pulse',
  recommendations:'Recommandations',proposedActions:'Actions proposées',analysisSource:'Source consultée',
  reviewActions:'Revue humaine dans les registres',reviewActionsNotice:'Ces liens ouvrent les registres autorisés. Aucune action n’a été créée ni exécutée par P6ONE Pulse.',
  analysisUnavailable:'Analyse Pulse indisponible',checkEngine:'Vérifier à nouveau',
  engineSetup:'Le moteur Pulse est désactivé ou aucun modèle n’est configuré.',
  engineAdmission:'L’analyse attend les contrôles de droits, de quota et de coûts. Les sources autorisées restent consultables.',
  engineStatusUnknown:'La configuration du moteur local n’a pas pu être confirmée. Les sources autorisées restent consultables.',
  engineBusy:'Une analyse est déjà en cours. Réessayez dans un instant.',
  engineUnavailable:'Le moteur local ne peut pas fournir l’analyse. Réessayez ou vérifiez sa configuration.',
  projectSources:'Sources du dossier Projet',projectReference:'Référence projet',readProject:'Consulter le dossier',projectLoading:'Lecture des sources Projet…',projectUnavailable:'Les sources du dossier Projet sont indisponibles.',
  projectChanged:'La référence du dossier a changé. Consultez à nouveau le dossier avant de lancer une analyse.',
  projectContext:'Routes contextualisées autorisées',openProject:'Ouvrir Projet 360',returnToProject:'Revenir à la section d’origine',openProjectFinance:'Ouvrir la marge de ce projet',openProjectCollection:'Ouvrir le recouvrement de ce projet',openProjectQuality:'Ouvrir les actions Qualité du projet',
  projectDenied:'L’accès à ce projet n’est pas autorisé dans le périmètre actuel.',projectAuth:'Reconnectez-vous pour consulter ce projet.',projectNotFound:'Aucun projet accessible ne correspond à cette référence.',
  ambiguousContext:'Le lien contient plusieurs valeurs pour le même paramètre Pulse. Effacez le contexte avant de poursuivre.',resetContext:'Effacer le contexte Pulse',
  directoryCoverage:'La fiche du portefeuille est disponible. Le registre détaillé du projet est indisponible, donc les compteurs restent non renseignés.',
  projectPeriod:'Période du projet',projectTasks:'Tâches du dossier',projectRisks:'Risques référencés',projectActions:'Actions référencées',notAvailable:'Non disponible',qualityRequired:'Accès Qualité requis',
  directCatalogue:'Lecture directe du catalogue',hideReview:'Masquer les pièces en revue',showReview:'Consulter les pièces en revue',retry:'Réessayer',catalogueDescription:'Lecture directe du catalogue de cette organisation. Les statuts reflètent les fiches documentaires.',
  reviewSource:'Fiche de retour',reviewSourceMissing:'La fiche d’origine ne figure plus dans la file de revue accessible.',clearReviewSource:'Effacer la sélection de revue',
  searchSource:'Fiche consultée',searchSourceMissing:'La fiche d’origine n’a pas pu être confirmée dans le catalogue accessible.',searchSourceOutsideResults:'Cette fiche accessible ne correspond plus à la recherche courante.',clearSearchSource:'Retirer la fiche d’origine',
  catalogueLoading:'Lecture du catalogue…',catalogueEmpty:'Aucune fiche accessible n’est en revue ni en attente.',catalogueForbidden:'Vous n’avez pas accès au catalogue documentaire.',catalogueAuth:'Reconnectez-vous pour consulter le catalogue.',catalogueUnavailable:'La file de revue est indisponible.',catalogueIncomplete:'La réponse du catalogue est incomplète.',
  domains:{commerce:'Commerce',project:'Projet',hr:'RH',skills:'Compétences',quality:'Qualité',finance:'Finance',ged:'GED',pilotage:'Pilotage',admin:'Administration'},
  intents:{pipeline:'Analyser mon pipeline',forecast:'Analyser les prévisions','commercial-review':'Préparer une revue commerciale','project-summary':'Résumer mon projet','project-deviation':'Identifier les dérives du projet','project-milestones':'Analyser les jalons','project-report':'Préparer un compte rendu','hr-capacity':'Analyser la charge, la capacité et les surcharges','hr-absence':'Analyser les absences','skill-gaps':'Analyser les écarts de compétences','skill-matching':'Comparer les besoins et les ressources','quality-risks':'Analyser les risques','quality-audit':'Préparer une revue d’audit','quality-actions':'Identifier les actions à suivre','finance-margin':'Expliquer la marge','finance-costs':'Analyser les coûts','finance-collection':'Identifier les échéances de recouvrement','ged-find':'Trouver un document','ged-review':'Consulter les pièces en revue','executive-summary':'Préparer une synthèse exécutive','executive-priority':'Identifier les priorités','executive-recommendations':'Préparer des recommandations d’action','admin-access':'Examiner les accès du tenant'},
  sourceLabels:{} as Record<string,string>,
 },
 EN: {
  description:'Conversational assistant for P6ONE AI · choose a domain and an intent to find the organization source routes you are allowed to access.',
  preparation:'Request preparation',domain:'Domain',chooseDomain:'Choose a domain',intent:'Question or intent',chooseIntent:'Choose an intent',
  contextSources:'Context and source routes',organization:'Organization',sourceCoverage:'Source route coverage',complete:'All expected routes authorized',partial:'Some routes authorized',unavailable:'No route authorized',coverageBasis:'Coverage method',authorizationOnly:'Authorization and context only',
  invalidResource:'The resource filter is invalid.',resourceForwarded:'The resource filter is passed to HR pages. Each page verifies access to the resource.',removeResource:'Remove resource filter',returnToResource:'Return to Resource 360',
  documentSourceTitle:'Governed document source',documentSourceLoading:'Checking the authorized document context…',documentSourceUnavailable:'The current document context is unavailable. No cached GED source is used.',documentSourceForbidden:'The GED module is not authorized in this scope.',
  absencePeriod:'Leave review period',from:'From',to:'To',invalidAbsencePeriod:'Correct the dates to open leave records for this period.',
  documentQuery:'Document search',documentQueryPlaceholder:'Reference, title or owner',invalidDocumentQuery:'Document search must contain no more than 120 characters and no control character.',
  searchCatalogue:'Search catalogue',searchDescription:'Direct read of authorized metadata: reference, title, owner and status.',searchingCatalogue:'Searching catalogue…',searchEmpty:'No accessible record matches this search.',searchResults:'Document results',searchCount:(count:number)=>`${count} accessible record(s) found.`,documentOwner:'Owner',unassigned:'Not provided',searchUnavailable:'Catalogue search is unavailable.',
  useSearchSource:'Use as source',selectedSearchSource:'Selected document source',selectedSearchSourceNotice:'Only this record’s authorized metadata is retained. The file contents are neither read nor analyzed.',
  evidenceTitle:'Document evidence coverage',evidenceLoading:'Reading the version register…',evidenceRetry:'Read coverage again',
  evidenceUnavailable:'Document coverage is unavailable.',evidenceForbidden:'You do not have access to this document coverage.',evidenceAuth:'Sign in again to read document coverage.',evidenceIncomplete:'The document coverage response is incomplete.',
  masterFile:'Master file',masterReferenced:'Reference declared',masterMissing:'No reference declared',masterUnknown:'Status unavailable',versionRegistry:'Accessible versions',latestVersion:'Latest recorded version',noVersion:'No recorded version',
  evidenceComplete:'The master file and at least one version are referenced in the accessible registers.',evidencePartial:'The source remains usable, but its document coverage is partial.',evidenceLimit:'This qualification covers authorized metadata and history. It does not read the file or confirm its contents or business approval.',
  workQuestion:'Working question',draftNotice:'The draft stays on this page until you request analysis.',
  readOnlyDraftNotice:'This view reads authorized sources. Your question remains a local draft and is never sent to an analysis engine.',
  accessibleSources:'Authorized business source routes',noSource:'No source route is authorized for this intent within your scope.',unusableSources:'Source routes P6ONE Pulse cannot use for this intent:',
  moduleDenied:'module not authorized',contextInvalid:'context must be corrected',coverageLimit:'This coverage confirms expected authorized routes and local context only. Availability and completeness are checked when reading. Source details are read in the sections below.',incompleteGuard:'No analysis will be presented as complete while these routes remain unavailable.',
  analyze:'Analyze project',analyzing:'Analyzing project…',analysis:'Pulse analysis',
  recommendations:'Recommendations',proposedActions:'Proposed actions',analysisSource:'Source reviewed',
  reviewActions:'Human review in business registers',reviewActionsNotice:'These links open authorized registers. P6ONE Pulse has not created or executed any action.',
  analysisUnavailable:'Pulse analysis unavailable',checkEngine:'Check again',
  engineSetup:'The Pulse engine is disabled or no model is configured.',
  engineAdmission:'Analysis requires access, quota and cost controls. Authorized sources remain available to read.',
  engineStatusUnknown:'The local engine configuration could not be confirmed. Authorized sources remain available to read.',
  engineBusy:'An analysis is already running. Try again shortly.',
  engineUnavailable:'The local engine could not provide an analysis. Retry or check its configuration.',
  projectSources:'Project file sources',projectReference:'Project reference',readProject:'Open project file',projectLoading:'Reading Project sources…',projectUnavailable:'The Project file sources are unavailable.',
  projectChanged:'The project reference changed. Open the project file again before running an analysis.',
  projectContext:'Authorized contextual routes',openProject:'Open Project 360',returnToProject:'Return to the original section',openProjectFinance:'Open this project margin',openProjectCollection:'Open this project collections',openProjectQuality:'Open this project Quality actions',
  projectDenied:'You do not have access to this project in the current scope.',projectAuth:'Sign in again to read this project.',projectNotFound:'No accessible project matches this reference.',
  ambiguousContext:'The link contains more than one value for a Pulse parameter. Clear the context to continue.',resetContext:'Clear Pulse context',
  directoryCoverage:'The portfolio record is available. The detailed project register is unavailable, so the counters remain unreported.',
  projectPeriod:'Project period',projectTasks:'File tasks',projectRisks:'Referenced risks',projectActions:'Referenced actions',notAvailable:'Not available',qualityRequired:'Quality access required',
  directCatalogue:'Direct catalogue access',hideReview:'Hide documents under review',showReview:'View documents under review',retry:'Retry',catalogueDescription:'Direct read of this organization’s catalogue. Statuses reflect the document records.',
  reviewSource:'Returning from this record',reviewSourceMissing:'The original record is no longer in the accessible review queue.',clearReviewSource:'Clear review selection',
  searchSource:'Previously opened record',searchSourceMissing:'The original record could not be confirmed in the accessible catalogue.',searchSourceOutsideResults:'This accessible record no longer matches the current search.',clearSearchSource:'Clear original record',
  catalogueLoading:'Reading catalogue…',catalogueEmpty:'No accessible record is under review or pending.',catalogueForbidden:'You do not have access to the document catalogue.',catalogueAuth:'Sign in again to view the catalogue.',catalogueUnavailable:'The review queue is unavailable.',catalogueIncomplete:'The catalogue response is incomplete.',
  domains:{commerce:'Sales',project:'Projects',hr:'HR',skills:'Skills',quality:'Quality',finance:'Finance',ged:'Documents',pilotage:'Management',admin:'Administration'},
  intents:{pipeline:'Analyze my pipeline',forecast:'Analyze forecasts','commercial-review':'Prepare a sales review','project-summary':'Summarize my project','project-deviation':'Identify project variances','project-milestones':'Analyze milestones','project-report':'Prepare a report','hr-capacity':'Analyze workload, capacity and overloads','hr-absence':'Analyze leave','skill-gaps':'Analyze skill gaps','skill-matching':'Compare needs and resources','quality-risks':'Analyze risks','quality-audit':'Prepare an audit review','quality-actions':'Identify actions to monitor','finance-margin':'Explain margin','finance-costs':'Analyze costs','finance-collection':'Identify collection due dates','ged-find':'Find a document','ged-review':'View documents under review','executive-summary':'Prepare an executive summary','executive-priority':'Identify priorities','executive-recommendations':'Prepare action recommendations','admin-access':'Review tenant access'},
  sourceLabels:{'Cockpit commercial':'Sales cockpit','Prévisions commerciales':'Sales forecasts','Opportunités et dossiers AVV':'Opportunities and presales files','Portefeuille des projets':'Project portfolio','Planning des projets':'Project planning','Registre des risques':'Risk register','Registre des actions':'Action register','Registre des audits':'Audit register','Staffing et capacité':'Staffing and capacity','Temps et activités':'Time and activities','Absences':'Leave','Compétences et matrice':'Skills and matrix','Valorisation et marges':'Valuation and margins','Notes de frais':'Expenses','Relances et recouvrement':'Collections and reminders','Trésorerie':'Cash management','Rapports Pilotage':'Management reports','Objectifs Pilotage':'Management objectives','Bibliothèque documentaire':'Document library','Utilisateurs et accès':'Users and access','Sécurité du tenant':'Tenant security'} as Record<string,string>,
 },
} as const;

function localizedLabel(labels:Readonly<Record<string,string>>,key:string,fallback:string) {
 return labels[key]??fallback;
}

function reviewErrorLabel(error:Error,copy:{catalogueForbidden:string;catalogueAuth:string;catalogueUnavailable:string;catalogueIncomplete:string}) {
 if(error.message==='CATALOGUE_FORBIDDEN')return copy.catalogueForbidden;
 if(error.message==='CATALOGUE_AUTH')return copy.catalogueAuth;
 if(error.message==='CATALOGUE_INCOMPLETE')return copy.catalogueIncomplete;
 return copy.catalogueUnavailable;
}
function searchErrorLabel(error:Error,copy:{catalogueForbidden:string;catalogueAuth:string;catalogueIncomplete:string;searchUnavailable:string}) {
 if(error.message==='CATALOGUE_FORBIDDEN')return copy.catalogueForbidden;
 if(error.message==='CATALOGUE_AUTH')return copy.catalogueAuth;
 if(error.message==='CATALOGUE_INCOMPLETE')return copy.catalogueIncomplete;
 return copy.searchUnavailable;
}

function DocumentEvidenceCoverage({orgId,source,locale,copy}:{
 orgId:string;source:ReturnType<typeof assistantDocumentSearch>['rows'][number];locale:'fr'|'en';
 copy:typeof preparationCopy.FR|typeof preparationCopy.EN;
}){
 const query=useQuery<DocumentVersionRead[]>({
  queryKey:['document-versions',orgId,'catalogue',source.id],retry:false,staleTime:0,gcTime:0,
  queryFn:({signal})=>readAssistantDocumentEvidenceVersions(orgId,source.id,signal,fetch),
 });
 const evidence=query.isSuccess&&query.isFetchedAfterMount&&!query.isFetching&&!query.isPlaceholderData
  ?assistantDocumentEvidenceResult(source,query.data):null;
 const coverage=evidence?.state==='available'?evidence.coverage:null;
 const cachedSourceIncomplete=evidence?.state==='incomplete';
 const error=query.error?.message==='unauthorized'?copy.evidenceAuth
  :query.error?.message==='forbidden'?copy.evidenceForbidden
  :query.error?.message==='incomplete'?copy.evidenceIncomplete:copy.evidenceUnavailable;
 return query.isPending||query.isFetching?<p role="status">{copy.evidenceLoading}</p>:
  query.isError||cachedSourceIncomplete?<P6CoverageNotice title={copy.evidenceTitle} tone="warning"
   action={<P6Button onClick={()=>void query.refetch()}>{copy.evidenceRetry}</P6Button>}>{cachedSourceIncomplete?copy.evidenceIncomplete:error}</P6CoverageNotice>:
  coverage?<P6CoverageNotice title={copy.evidenceTitle} tone={coverage.state==='complete'?'info':'warning'}>
   <P6PropertyGrid columns={2} items={[
    {label:copy.masterFile,value:coverage.fileReferenced===true?copy.masterReferenced:coverage.fileReferenced===false?copy.masterMissing:copy.masterUnknown},
    {label:copy.versionRegistry,value:formatP6Number(coverage.versionCount,{locale})},
    {label:copy.latestVersion,value:coverage.latestVersion?`V${formatP6Number(coverage.latestVersion.number,{locale})} · ${documentStatusLabel(coverage.latestVersion.status,locale)}`:copy.noVersion},
   ]}/>
   <p>{coverage.state==='complete'?copy.evidenceComplete:copy.evidencePartial}</p><p>{copy.evidenceLimit}</p>
  </P6CoverageNotice>:null;
}
function projectErrorLabel(error:string|undefined,copy:typeof preparationCopy.FR|typeof preparationCopy.EN) {
 if(error==='PROJECT_AUTH')return copy.projectAuth;
 if(error==='PROJECT_DENIED')return copy.projectDenied;
 if(error==='PROJECT_NOT_FOUND')return copy.projectNotFound;
 if(error==='PROJECT_SOURCE_MISMATCH')return copy.projectChanged;
 return copy.projectUnavailable;
}

type ProjectAnalysisResult = {
 result: PulseProjectAnalysis;
 source: Pick<AssistantProjectFacts,'projectId'|'code'|'coverage'>;
};
type ProjectSourceResult = {facts:AssistantProjectFacts;engineConfigured:boolean|null;admissionUnavailable:boolean};

function projectContextLinkLabel(link:PulseProjectContextLink,copy:typeof preparationCopy.FR|typeof preparationCopy.EN){
 return link.id==='finance'?copy.openProjectFinance:link.id==='collections'?copy.openProjectCollection:link.id==='quality'?copy.openProjectQuality:copy.openProject;
}

function ProjectPulseAnalysis({orgId,question,language,copy,expectedSource,contextLinks,onCheckEngine}:{
 orgId:string; question:string; language:'FR'|'EN'; copy:typeof preparationCopy.FR|typeof preparationCopy.EN;
 expectedSource:Pick<AssistantProjectFacts,'projectId'|'code'>;contextLinks:readonly PulseProjectContextLink[];
 onCheckEngine:()=>void;
}) {
 const request=useMutation<ProjectAnalysisResult,Error>({
  gcTime:0,
  mutationFn:async()=>{
   const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/documents/assistant-project',{
    method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({projectId:expectedSource.projectId,expectedCode:expectedSource.code,question,language}),
   });
   if(response.status===401||response.status===403||response.status===404)throw Error(pulseProjectReadFailure(response.status));
   const payload=await response.json() as ProjectAnalysisResult&{error?:string};
   if(!response.ok)throw Error(payload?.error??'PULSE_ENGINE_UNAVAILABLE');
   if(!pulseProjectAnalysisSourceMatches(payload?.source,expectedSource))throw Error('PROJECT_SOURCE_MISMATCH');
   return payload;
  },
 });
 const error=request.error?.message;
 const failure=error==='PULSE_ADMISSION_UNAVAILABLE'?copy.engineAdmission:error==='PULSE_BUSY'?copy.engineBusy:error?.startsWith('PROJECT_')?projectErrorLabel(error,copy):copy.engineUnavailable;
 const output=request.data?.result;
 const source=request.data?.source;
 const sourceLink=contextLinks.find(link=>link.id==='project');
 const hasFollowUp=Boolean(output&&(output.recommendations.length>0||output.proposedActions.length>0));
 return <section className="space-y-3 border-t border-slate-200 pt-3 dark:border-slate-700" aria-label={copy.analysis}>
  {error==='PULSE_NOT_CONFIGURED'?<P6CoverageNotice title={copy.analysisUnavailable} tone="warning"
   action={<P6Button onClick={onCheckEngine}>{copy.checkEngine}</P6Button>}>{copy.engineSetup}</P6CoverageNotice>:<>
    <P6Button onClick={()=>request.mutate()} disabled={!question.trim()||request.isPending||error==='PROJECT_SOURCE_MISMATCH'}>{request.isPending?copy.analyzing:copy.analyze}</P6Button>
    {request.isError&&<p role="alert" className="text-sm">{failure}</p>}
  </>}
  {output&&source&&<div className="space-y-3 text-sm" aria-live="polite">
   <div><h4 className="font-semibold">{copy.analysis}</h4><p className="whitespace-pre-line">{output.analysis}</p></div>
   {[{title:copy.recommendations,items:output.recommendations},{title:copy.proposedActions,items:output.proposedActions}].map(({title,items})=>items.length>0&&
    <div key={title}><h4 className="font-semibold">{title}</h4><ul className="list-disc space-y-1 pl-5">{items.map((item,index)=><li key={index}>{item}</li>)}</ul></div>)}
   <p>{copy.analysisSource} · {sourceLink?<Link className="underline underline-offset-4" href={sourceLink.href}>{source.code}</Link>:source.code}</p>
   {hasFollowUp&&contextLinks.length>0&&<div className="space-y-2">
    <h4 className="font-semibold">{copy.reviewActions}</h4>
    <p>{copy.reviewActionsNotice}</p>
    <nav className="flex flex-wrap gap-2" aria-label={copy.reviewActions}>{contextLinks.map(link=><Link key={link.id} className={goldenSecondaryButtonClassName} href={link.href} prefetch={false}>{projectContextLinkLabel(link,copy)}</Link>)}</nav>
   </div>}
   {source.coverage==='directory'&&<p>{copy.directoryCoverage}</p>}
  </div>}
 </section>;
}

const collectionSourceCopy={
 FR:{title:'Échéances de recouvrement',loading:'Lecture des périodes de recouvrement…',auth:'Reconnectez-vous pour consulter ces périodes.',
  denied:'La lecture du recouvrement de ce projet n’est pas autorisée.',error:'Les sources de recouvrement de ce projet sont indisponibles.',
  empty:'Aucune échéance à suivre dans les périodes accessibles.',partial:'Extrait des périodes accessibles. Ouvrez le registre pour poursuivre la consultation.',
  asOf:'Situation au',period:'Période du',balance:'Solde à recouvrer',noCurrency:'Devise non renseignée',
  dueDate:'Échéance',noDate:'Date non renseignée',state:{overdue:'En retard',undated:'Sans échéance',due_today:'À échéance aujourd’hui',not_due:'À venir',unknown_balance:'Solde non disponible',no_balance:'Sans solde'}},
 EN:{title:'Collection deadlines',loading:'Reading collection periods…',auth:'Sign in again to review these periods.',
  denied:'You do not have access to collection sources for this project.',error:'Collection sources for this project are unavailable.',
  empty:'No collection deadlines to follow in the accessible periods.',partial:'Excerpt of accessible periods. Open the register to continue reviewing them.',
  asOf:'As of',period:'Period starting',balance:'Outstanding balance',noCurrency:'Currency unavailable',
  dueDate:'Due date',noDate:'Date unavailable',state:{overdue:'Overdue',undated:'No due date',due_today:'Due today',not_due:'Upcoming',unknown_balance:'Balance unavailable',no_balance:'No balance'}},
};

export type P6AssistantContext = Partial<WorkspaceFields<typeof pulseWorkspaceDefaults>>;

export function P6AssistantPreparation({orgId,initialContext}:{orgId:string;initialContext?:P6AssistantContext}) {
  const language=useP6SelectorLanguage();
  const copy=preparationCopy[language==='EN'?'EN':'FR'];
  const locale=language==='EN'?'en':'fr';
  const versionCopy=documentVersionPulseCopy(language);
  const {allowedModules,active,canAdmin,loading:tenantLoading,error:tenantError,switching:tenantSwitching}=useP6Tenant();
  const tenant=active&&(active.slug===orgId||active.id===orgId)?active:null;
  const pageSearchParams=useSearchParams();
  const [panelQuery,setPanelQuery]=useState(()=>initialContext===undefined?"":mergeWorkspaceQuery(new URLSearchParams(),pulseWorkspaceDefaults,initialContext));
  const searchParams=initialContext===undefined?pageSearchParams:new URLSearchParams(panelQuery);
  const ambiguousContext=ambiguousPulseParameters(searchParams).length>0;
  const documentSourceState=pulseDocumentSourceState({ambiguous:ambiguousContext,tenantMatches:Boolean(tenant),loading:tenantLoading,
    switching:tenantSwitching,error:tenantError,documentsAllowed:allowedModules.includes("documents")});
  const canReadDocuments=documentSourceState==='ready';
  const modules=canReadDocuments?[...allowedModules,...(canAdmin?["admin"]:[])]:[];
  const [pageWorkspace,updatePageWorkspace]=useWorkspaceQuery(pulseWorkspaceDefaults);
  const workspace=initialContext===undefined?pageWorkspace:readWorkspaceQuery(searchParams,pulseWorkspaceDefaults);
  function updateWorkspace(updates:P6AssistantContext) {
    if(initialContext===undefined) updatePageWorkspace(updates);
    else setPanelQuery(query=>mergeWorkspaceQuery(new URLSearchParams(query),pulseWorkspaceDefaults,updates));
  }
  const requestedDocumentRead=pulseRequestedDocumentRead(workspace.assistant_domain,workspace.assistant_intent);
  const {domains,domain,intent,links,missingSources,sourceCoverage,resource,invalidResource,absenceContext,absenceFrom,absenceTo,invalidAbsencePeriod,documentContext,documentQuery,invalidDocumentQuery}=assistantSelection(workspace.assistant_domain,workspace.assistant_intent,orgId,modules,workspace);
  const resourceOriginHref=resource&&intent?.id==='hr-absence'&&modules.includes('resources')
    ?pulseResourceReturnHref(orgId,resource,workspace.assistant_resource_origin,workspace.assistant_resource_from,workspace.assistant_resource_to,workspace.assistant_resource_section):null;
  const contextKey=pulseDraftContextKey({
    tenant:tenant?.id,domain:domain?.id,intent:intent?.id,project:assistantProjectReference(workspace.assistant_project)??'',
    document:documentQuery,resource,absenceFrom,absenceTo,invalid:ambiguousContext||invalidResource||invalidAbsencePeriod||invalidDocumentQuery,
    documentId:intent?.read==='catalogue'?workspace.assistant_search_document:intent?.read==='review'?workspace.assistant_review_document:'',
    documentVersionId:intent?.read==='catalogue'?workspace.assistant_search_version:intent?.read==='review'?workspace.assistant_review_version:'',
    commerceOpportunity:intent?.read==='commerce'||intent?.read==='commerce-review'?workspace.assistant_commerce_opportunity:'',
  });
  const seedProject=assistantProjectReference(workspace.assistant_project)??"";
  const [projectDraft,setProjectDraft]=useState<{key:string;value:string}|null>(null);
  const projectReference=projectDraft?.key===contextKey?projectDraft.value:seedProject;
  const validProjectReference=assistantProjectReference(projectReference);
  const requestedProject=assistantRequestedProject(workspace.assistant_project_read,workspace.assistant_project,projectReference);
  const [questionDraft,setQuestionDraft]=useState<{key:string;value:string}|null>(null);
  const intentLabel=intent?localizedLabel(copy.intents,intent.id,intent.question):"";
  const question=questionDraft?.key===contextKey?questionDraft.value:intentLabel;
  const qualityMode=modules.includes('quality')?(intent?.read==='quality-risk'?'risk':intent?.read==='quality-actions'?'actions':null):null;
  const canReadProjectFacts=canReadDocuments&&modules.includes("projects")&&(intent?.read==="project"||intent?.read==='project-context'||Boolean(qualityMode));
  const projectFacts=useQuery<ProjectSourceResult>({
   queryKey:['assistant-project-facts',tenant?.id,requestedProject],enabled:requestedProject!==null&&canReadProjectFacts,retry:false,staleTime:0,gcTime:0,
   queryFn:async({signal})=>{
    const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/documents/assistant-project?reference='+encodeURIComponent(requestedProject??''),{cache:'no-store',credentials:'same-origin',signal});
    if(!response.ok)throw Error(pulseProjectReadFailure(response.status));
    const result=await response.json();
    if(!result?.facts)throw Error('PROJECT_SOURCES_UNAVAILABLE');
    return {facts:result.facts,engineConfigured:typeof result.engineConfigured==='boolean'?result.engineConfigured:null,
      admissionUnavailable:result.engineBlocker==='PULSE_ADMISSION_UNAVAILABLE'};
   },
  });
  const projectSource=projectFacts.data?.facts;
  const qualityCopy=qualityRiskCopy[language==='EN'?'EN':'FR'];
  const priorityCopy=qualityPriorityCopy[language==='EN'?'EN':'FR'];
  const qualityTitle=qualityMode==='actions'?priorityCopy.actionsTitle:qualityCopy.title;
  const qualityProject=qualityMode&&canReadProjectFacts&&requestedProject&&projectFacts.isSuccess&&!projectFacts.isFetching&&!projectFacts.isPlaceholderData
   ?projectSource?.projectId:undefined;
  const quality=useQuery({queryKey:['assistant-quality-risk-source',tenant?.id,qualityProject,qualityMode],enabled:Boolean(qualityProject&&tenant),retry:false,staleTime:0,gcTime:0,
   queryFn:({signal})=>readPulseQualitySource(orgId,tenant?.id??'',qualityProject??'',signal,qualityMode??'risk')});
  const qualitySource=qualityProject&&quality.isSuccess&&!quality.isFetching&&!quality.isPlaceholderData?quality.data:null;
  const collectionMode=intent?.id==='finance-collection'&&modules.includes('finance');
  const collectionCopy=collectionSourceCopy[language==='EN'?'EN':'FR'];
  const collectionProject=collectionMode&&canReadProjectFacts&&tenant&&requestedProject&&projectFacts.isSuccess&&!projectFacts.isFetching&&!projectFacts.isPlaceholderData
   ?projectSource?.projectId:undefined;
  const collection=useQuery({queryKey:['assistant-finance-collection-source',tenant?.id,collectionProject],enabled:Boolean(collectionProject),retry:false,staleTime:0,gcTime:0,
   queryFn:({signal})=>readPulseCollectionSource(orgId,tenant?.id??'',collectionProject??'',signal)});
  const collectionSource=collectionProject&&collection.isSuccess&&!collection.isFetching&&!collection.isPlaceholderData?collection.data:null;
  const milestonesMode=intent?.id==='project-milestones';
  const milestoneLabels=milestoneCopy[language==='EN'?'EN':'FR'];
  const milestoneProject=milestonesMode&&canReadProjectFacts&&tenant&&requestedProject&&projectFacts.isSuccess
   &&projectFacts.isFetchedAfterMount&&!projectFacts.isFetching&&!projectFacts.isPlaceholderData
   ?pulseMilestoneProjectId(projectSource,requestedProject):null;
  const milestones=useQuery({
   queryKey:['assistant-project-milestones',tenant?.id,orgId,milestoneProject],enabled:Boolean(milestoneProject),retry:false,staleTime:0,gcTime:0,
   queryFn:({signal})=>readPulseProjectMilestoneSource(orgId,tenant?.id??'',milestoneProject??'',signal),
  });
  const milestoneSource=milestoneProject&&milestones.isSuccess&&milestones.isFetchedAfterMount&&!milestones.isFetching&&!milestones.isPlaceholderData
   ?milestones.data:null;
  const engineConfigured=projectFacts.data?.engineConfigured;
  const projectContextLinks=projectSource?pulseProjectContextLinks(orgId,projectSource.projectId,modules,intent?.id):[];
  const originHref=projectSource&&modules.includes('projects')
   ?pulseProjectReturnHref(orgId,projectSource.projectId,workspace.assistant_project_origin,workspace.assistant_project_view):null;
  const checkEngine=()=>{void projectFacts.refetch();};
  const requestedDocumentQuery=workspace.assistant_document_search==='open'&&documentQuery&&!invalidDocumentQuery?documentQuery:null;
  const documentSearch=useQuery<ReturnType<typeof assistantDocumentSearch>>({
    queryKey:['assistant-document-search',tenant?.id,requestedDocumentQuery,workspace.assistant_search_document],enabled:requestedDocumentQuery!==null&&canReadDocuments&&intent?.read==='catalogue',retry:false,staleTime:0,gcTime:0,
   queryFn:async({signal})=>{
    const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/documents/catalog',{cache:'no-store',credentials:'same-origin',signal});
    if(!response.ok)throw Error(response.status===403?'CATALOGUE_FORBIDDEN':response.status===401?'CATALOGUE_AUTH':'CATALOGUE_UNAVAILABLE');
    const result=await response.json();
    if(!Array.isArray(result?.rows))throw Error('CATALOGUE_INCOMPLETE');
    return assistantDocumentSearch(result.rows,requestedDocumentQuery??'',workspace.assistant_search_document);
   },
  });
  const documentSearchSource=canReadDocuments&&documentSearch.isSuccess&&!documentSearch.isFetching&&!documentSearch.isPlaceholderData
   ?documentSearch.data:null;
  const documentResultCount=documentSearchSource?.total??0;
  const {page:documentPage,pageCount:documentPages,results:documentResults,selected:matchingSearchSource}=
   assistantDocumentPage(documentSearchSource?.rows??[],workspace.assistant_document_page,workspace.assistant_search_document);
  const detachedSearchSource=documentSearchSource?.detachedSource??null;
  const searchSource=matchingSearchSource??detachedSearchSource;
  const clearSearchSource=()=>updateWorkspace({assistant_search_document:'',assistant_search_version:''});
  const commerceCatalogueHref=(documentId:string)=>commerceGeneratedPulseCatalogueHref(
   orgId,searchParams,documentId,requestedDocumentQuery??'',documentPage+1);
  const selectSearchSource=(documentId:string)=>{
   const selection=assistantDocumentSourceSelection(documentSearchSource?.rows??[],documentId);
   if(selection)updateWorkspace(selection);
  };
  const versionRequested=Boolean(workspace.assistant_search_version);
  const requestedVersion=normalizeDocumentIdentifier(workspace.assistant_search_version);
  const clearRequestedVersion=()=>updateWorkspace({assistant_search_version:''});
  const reviewOpen=workspace.assistant_review==='open'&&intent?.read==="review";
  const review=useQuery<DocumentReviewEntry[]>({
   queryKey:['assistant-document-review',tenant?.id],enabled:reviewOpen&&canReadDocuments,retry:false,staleTime:0,gcTime:0,
   queryFn:async({signal})=>{
    const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/documents/review-queue',{
     cache:'no-store',credentials:'same-origin',signal,
    });
    if(!response.ok)throw Error(response.status===403?'CATALOGUE_FORBIDDEN':
     response.status===401?'CATALOGUE_AUTH':'CATALOGUE_UNAVAILABLE');
    const result=await response.json();
    return assistantDocumentReviewEntries(result?.documents);
   },
  });
  const reviewSelectionReady=reviewOpen&&canReadDocuments&&review.isSuccess&&!review.isFetching&&!review.isPlaceholderData;
  const entries=reviewSelectionReady?review.data??[]:[];
  const reviewSelection=reviewSelectionReady?documentPulseReviewSelection(entries,workspace.assistant_review_document):null;
  const remainingReviewEntries=reviewSelection?entries.filter(entry=>entry.id!==reviewSelection.id):entries;
  const reviewVersionRequested=Boolean(workspace.assistant_review_version);
  const reviewVersion=reviewVersionRequested&&!workspace.assistant_search_document&&!workspace.assistant_search_version
   ?normalizeDocumentIdentifier(workspace.assistant_review_version):null;
  const clearReviewVersion=()=>updateWorkspace({assistant_review_version:''});
  const commerceCopy=commerceSourceCopy[language==='EN'?'EN':'FR'];
  const commerceOpen=pulseCommerceRead({canReadPulse:canReadDocuments,modules,read:intent?.read,requested:workspace.assistant_commerce_read});
  const requestedOpportunity=workspace.assistant_commerce_opportunity;
  const commerce=useQuery({
    queryKey:['assistant-commerce-source',tenant?.id,intent?.id,requestedOpportunity],enabled:commerceOpen,retry:false,staleTime:0,gcTime:0,
    queryFn:async({signal})=>{
      const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/commerce/reporting',{
        cache:'no-store',credentials:'same-origin',signal,
      });
      if(!response.ok)throw Error(pulseCommerceReadFailure(response.status));
      const source=pulseCommerceSource(await response.json(),tenant?.id??'',orgId,intent?.id==='forecast',requestedOpportunity);
      if(!source)throw Error('COMMERCE_UNAVAILABLE');
      return source;
    },
  });
  const commerceSource=commerce.isSuccess&&!commerce.isFetching&&!commerce.isPlaceholderData?commerce.data:null;
  const opportunitySelection=commerceSource?pulseCommerceOpportunitySelection(commerceSource,requestedOpportunity):null;
  const commerceError=commerce.error?.message==='COMMERCE_AUTH'?commerceCopy.auth
    :commerce.error?.message==='COMMERCE_FORBIDDEN'?commerceCopy.forbidden:commerceCopy.unavailable;
  const commerceReview=intent?.read==='commerce-review';
  const dossierCopy=commerceDossierCopy[language==='EN'?'EN':'FR'];
  const dossierId=commerceReview?pulseCommerceDossierId({canReadPulse:canReadDocuments,modules,read:intent.read,
   requested:workspace.assistant_commerce_read,opportunity:requestedOpportunity}):null;
  const dossierQuery=useQuery({
   queryKey:['assistant-commerce-dossier',tenant?.id,orgId,dossierId],enabled:Boolean(tenant&&dossierId),retry:false,staleTime:0,gcTime:0,
   queryFn:({signal})=>readPulseCommerceDossier(orgId,tenant?.id??'',dossierId??'',signal),
  });
  const dossier=commerceReview&&dossierId&&dossierQuery.isSuccess&&dossierQuery.isFetchedAfterMount&&!dossierQuery.isFetching&&!dossierQuery.isPlaceholderData
   ?dossierQuery.data:null;
  const dossierError=dossierQuery.error?.message==='COMMERCE_AUTH'?commerceCopy.auth
   :dossierQuery.error?.message==='COMMERCE_FORBIDDEN'?commerceCopy.forbidden:commerceCopy.unavailable;
  const openPipeline=()=>updateWorkspace({assistant_intent:'pipeline',assistant_commerce_read:'open',assistant_commerce_opportunity:dossierId??''});
  const auditCopy=auditSourceCopy[language==='EN'?'EN':'FR'];
  const auditOpen=pulseAuditRead(canReadDocuments,modules,intent?.read,workspace.assistant_audit_read);
  const audit=useQuery({
    queryKey:['assistant-audit-source',tenant?.id],enabled:auditOpen,retry:false,staleTime:0,gcTime:0,
    queryFn:async({signal})=>{
      const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/quality/audits?view=registry',{
        cache:'no-store',credentials:'same-origin',signal,
      });
      if(!response.ok)throw Error(pulseAuditReadFailure(response.status));
      const source=pulseAuditSource(await response.json(),tenant?.id??'',orgId);
      if(!source)throw Error('AUDIT_UNAVAILABLE');
      return source;
    },
  });
  const auditSource=auditOpen&&audit.isSuccess&&!audit.isFetching&&!audit.isPlaceholderData?audit.data:null;
  const auditPage=auditSource?pulseAuditPage(auditSource,workspace.assistant_audit_search,workspace.assistant_audit_page):null;
  const auditError=audit.error?.message==='AUDIT_AUTH'?auditCopy.auth
    :audit.error?.message==='AUDIT_FORBIDDEN'?auditCopy.forbidden:auditCopy.unavailable;
  return (
    <HrSectionCard icon={P6PulseIcon} title="P6ONE Pulse"
      description={copy.description}>
      {ambiguousContext&&<P6CoverageNotice title={copy.resetContext} tone="warning"
        action={<P6Button onClick={()=>{updateWorkspace(pulseWorkspaceDefaults);setProjectDraft(null);setQuestionDraft(null);}}>{copy.resetContext}</P6Button>}>
        {copy.ambiguousContext}
      </P6CoverageNotice>}
      <div className="grid gap-3 sm:grid-cols-2" aria-label={copy.preparation}>
        <label className="block text-sm">{copy.domain}
          <select className={goldenInputClassName+' mt-1 w-full'} value={domain?.id??''} disabled={ambiguousContext} onChange={event=>{
            updateWorkspace({...pulseWorkspaceDefaults,assistant_domain:event.target.value});
            setProjectDraft(null);setQuestionDraft(null);
          }}>
            <option value="">{copy.chooseDomain}</option>
            {domains.map(item=><option key={item.id} value={item.id}>{localizedLabel(copy.domains,item.id,item.label)}</option>)}
          </select>
        </label>
        <label className="block text-sm">{copy.intent}
          <select className={goldenInputClassName+' mt-1 w-full'} value={intent?.id??''} disabled={!domain} onChange={event=>{
            updateWorkspace({assistant_intent:event.target.value,assistant_document:'',assistant_review:'',assistant_review_document:'',assistant_review_version:'',assistant_review_q:'',assistant_review_status:'',assistant_review_owner:'',assistant_document_search:'',assistant_document_page:'',assistant_search_document:'',assistant_search_version:'',assistant_project_read:'',assistant_commerce_read:'',assistant_commerce_opportunity:'',assistant_audit_read:'',assistant_audit_search:'',assistant_audit_page:''});setProjectDraft(null);setQuestionDraft(null);
          }}>
            <option value="">{copy.chooseIntent}</option>
            {domain?.intents.map(item=><option key={item.id} value={item.id}>{localizedLabel(copy.intents,item.id,item.question)}</option>)}
          </select>
        </label>
      </div>
      {requestedDocumentRead&&documentSourceState!=='ready'&&documentSourceState!=='ambiguous'&&
        <div className="mt-4"><P6CoverageNotice title={copy.documentSourceTitle} tone={documentSourceState==='loading'?'info':'warning'}>
          {documentSourceState==='loading'?copy.documentSourceLoading:documentSourceState==='forbidden'?copy.documentSourceForbidden:copy.documentSourceUnavailable}
        </P6CoverageNotice></div>}
      {intent&&<section className="mt-4 space-y-3" aria-label={copy.contextSources}>
        <P6PropertyGrid columns={2} items={[
          {label:copy.organization,value:tenant?.name},{label:copy.intent,value:intentLabel},
          {label:copy.sourceCoverage,value:sourceCoverage==='complete'?copy.complete:sourceCoverage==='partial'?copy.partial:copy.unavailable},
          {label:copy.coverageBasis,value:copy.authorizationOnly},
        ]}/>

        {(resource||invalidResource)&&<div className="flex flex-wrap items-center gap-2 text-sm">
          {invalidResource ? <p role="alert">{copy.invalidResource}</p> : <p>{copy.resourceForwarded}</p>}
          {resourceOriginHref&&<Link href={resourceOriginHref} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.returnToResource}</Link>}
          <P6Button variant="ghost" onClick={()=>updateWorkspace({assistant_resource:'',assistant_resource_origin:'',assistant_resource_from:'',assistant_resource_to:'',assistant_resource_section:''})}>{copy.removeResource}</P6Button>
        </div>}
        {absenceContext&&<div className="space-y-2">
          <div className="grid gap-3 sm:grid-cols-2" aria-label={copy.absencePeriod}>
            <label className="block text-sm">{copy.from}<P6DateInput value={absenceFrom} max={absenceTo||undefined}
              onValueChange={assistant_absence_from=>updateWorkspace({assistant_absence_from})}/></label>
            <label className="block text-sm">{copy.to}<P6DateInput value={absenceTo} min={absenceFrom||undefined}
              onValueChange={assistant_absence_to=>updateWorkspace({assistant_absence_to})}/></label>
          </div>
          {invalidAbsencePeriod&&<p role="alert" className="text-sm">{copy.invalidAbsencePeriod}</p>}
        </div>}
        {documentContext&&<label className="block text-sm">{copy.documentQuery}
          <input className={goldenInputClassName+' mt-1 w-full'} value={workspace.assistant_document} maxLength={121} placeholder={copy.documentQueryPlaceholder}
            onChange={event=>updateWorkspace({assistant_document:event.target.value,assistant_document_search:'',assistant_document_page:'',assistant_search_document:'',assistant_search_version:''})}/>
          {invalidDocumentQuery&&<span role="alert" className="mt-1 block">{copy.invalidDocumentQuery}</span>}
        </label>}
        <label className="block text-sm">{copy.workQuestion}
          <textarea className={goldenInputClassName+' mt-1 min-h-20 w-full'} value={question} maxLength={2000}
            onChange={event=>setQuestionDraft({key:contextKey,value:event.target.value})} aria-describedby="assistant-local-question"/>
        </label>
        <p id="assistant-local-question" className="text-sm text-slate-600 dark:text-slate-300">{intent.read==='project'?copy.draftNotice:copy.readOnlyDraftNotice}</p>
        <div aria-live="polite" className="text-sm">
          <p className="mb-2 text-slate-600 dark:text-slate-300">{copy.coverageLimit}</p>
          <p className="font-medium">{copy.accessibleSources}</p>
          {links.length?<ul className="mt-1 space-y-1">{links.map(link=><li key={link.href}>
            <Link className={goldenSecondaryButtonClassName+' max-w-full text-left'} href={link.href}>{localizedLabel(copy.sourceLabels,link.label,link.label)}</Link>
          </li>)}</ul>:<p>{copy.noSource}</p>}
          {missingSources.length>0&&<div className="mt-2" role="status">
            <p>{copy.unusableSources}</p>
            <ul className="mt-1 space-y-1">{missingSources.map(source=><li key={source.id}>
              {localizedLabel(copy.sourceLabels,source.label,source.label)} · {source.reason==='module'?copy.moduleDenied:copy.contextInvalid}
            </li>)}</ul>
            <p className="mt-1">{copy.incompleteGuard}</p>
          </div>}
        </div>
      </section>}
      {canReadProjectFacts&&<section className="mt-4 space-y-2 border-t border-slate-200 pt-4 dark:border-slate-700" aria-label={qualityMode?qualityTitle:copy.projectSources}>
        {qualityMode&&<p className="text-sm">{qualityMode==='actions'?priorityCopy.actionsDescription:qualityCopy.description}</p>}
        <form className="flex flex-wrap items-end gap-2" onSubmit={event=>{event.preventDefault();if(!validProjectReference)return;if(requestedProject===validProjectReference)void projectFacts.refetch();else updateWorkspace({assistant_project:validProjectReference,assistant_project_read:'open'});}}>
          <label className="block text-sm">{copy.projectReference}
            <input className={goldenInputClassName+' mt-1 w-full'} value={projectReference} onChange={event=>setProjectDraft({key:contextKey,value:event.target.value})} autoComplete="off" maxLength={80} />
          </label>
          <P6Button type="submit" disabled={!validProjectReference||projectFacts.isFetching}>{copy.readProject}</P6Button>
        </form>
        {requestedProject&&(projectFacts.isPending||projectFacts.isFetching?<p role="status" className="text-sm">{copy.projectLoading}</p>:projectFacts.isError?<p role="alert" className="text-sm">{projectErrorLabel(projectFacts.error.message,copy)}</p>:projectSource&&
          <div className="space-y-2">
            <p className="text-sm font-medium">{projectSource.code} · {projectSource.name}</p>
            {projectContextLinks.length>0&&<nav aria-label={copy.projectContext} className="flex flex-wrap gap-3 text-sm">{originHref&&<Link href={originHref} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.returnToProject}</Link>}{projectContextLinks.map(link=><Link key={link.id} className={goldenSecondaryButtonClassName} href={link.href} prefetch={false}>{projectContextLinkLabel(link,copy)}</Link>)}</nav>}
            {projectSource.coverage==="directory"&&<p role="status" className="text-sm">{copy.directoryCoverage}</p>}
            {!qualityMode&&!collectionMode&&!milestonesMode&&<P6PropertyGrid columns={2} items={[
              {label:copy.projectPeriod,value:formatP6Date(projectSource.startDate,{locale})+' – '+formatP6Date(projectSource.endDate,{locale})},
              {label:copy.projectTasks,value:projectSource.tasks??copy.notAvailable},
              {label:copy.projectRisks,value:projectSource.qualityReadable?projectSource.risks??copy.notAvailable:copy.qualityRequired},
              {label:copy.projectActions,value:projectSource.qualityReadable?projectSource.actions??copy.notAvailable:copy.qualityRequired},
            ]}/>}
          </div>)}
      </section>}
      {qualityProject&&<section className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700" aria-label={qualityTitle}>
        {quality.isPending||quality.isFetching||quality.isPlaceholderData?<p role="status">{qualityCopy.loading}</p>
          :quality.isError?<P6CoverageNotice title={qualityTitle} tone="warning" action={<P6Button onClick={()=>void quality.refetch()}>{copy.retry}</P6Button>}>
            {quality.error.message==='QUALITY_AUTH'?qualityCopy.auth:quality.error.message==='QUALITY_FORBIDDEN'?qualityCopy.forbidden:qualityCopy.unavailable}
          </P6CoverageNotice>:qualitySource&&[
            ...(qualityMode==='risk'?[{title:qualityCopy.risks,empty:qualityCopy.noRisks,rows:qualitySource.risks}]:[]),
            {title:qualityMode==='actions'?priorityCopy.openActions:qualityCopy.actions,empty:qualityMode==='actions'?priorityCopy.noOpenActions:qualityCopy.noActions,rows:qualitySource.actions},
          ].map(({title,empty,rows})=><section key={title} aria-label={title} className="space-y-2">
            <h3 className="font-semibold">{title}</h3>
            {rows.length?<ul className="grid gap-2 sm:grid-cols-2">{rows.map(row=><li key={row.id}>
              <Link prefetch={false} className={goldenSecondaryButtonClassName+' max-w-full whitespace-normal text-left [overflow-wrap:anywhere]'} href={row.href}>{row.code} · {row.title}</Link>
              <p className="text-xs">{'score' in row?`${priorityCopy.riskScore} · ${row.score===null?priorityCopy.unrated:formatP6Number(row.score,{locale})}`:
               `${priorityCopy.dueDate} · ${formatP6Date(row.dueDate,{locale,fallback:priorityCopy.noDueDate})}`}</p>
            </li>)}</ul>:<p className="text-sm">{empty}</p>}
          </section>)}
      </section>}
      {milestoneProject&&<section className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700" aria-label={milestoneLabels.title}>
        <h3 className="font-semibold">{milestoneLabels.title}</h3>
        {milestones.isError?<P6CoverageNotice title={milestoneLabels.title} tone="warning" action={<P6Button onClick={()=>void milestones.refetch()}>{copy.retry}</P6Button>}>
          {milestones.error.message==='PULSE_MILESTONES_AUTH'?milestoneLabels.auth:milestones.error.message==='PULSE_MILESTONES_DENIED'?milestoneLabels.denied:milestoneLabels.unavailable}
        </P6CoverageNotice>:!milestoneSource?<p role="status">{milestoneLabels.loading}</p>:<>
          {!milestoneSource.complete&&<p role="status" className="text-sm">{milestoneLabels.partial}</p>}
          {milestoneSource.complete&&milestoneSource.rows.length>milestonePreviewSize&&<p className="text-sm">
            {milestoneLabels.excerpt(formatP6Number(milestonePreviewSize,{locale}),formatP6Number(milestoneSource.rows.length,{locale}))}
          </p>}
          {milestoneSource.rows.length>0?<ul className="grid gap-2 sm:grid-cols-2">{milestoneSource.rows.slice(0,milestonePreviewSize).map(row=>{
            const href=pulseProjectMilestoneHref(orgId,milestoneProject,row.id);
            return <li key={row.id} className="min-w-0 space-y-1">
              {href&&<Link prefetch={false} className={goldenSecondaryButtonClassName+' max-w-full whitespace-normal text-left [overflow-wrap:anywhere]'} href={href}>
                {[row.code,row.title].filter(Boolean).join(' · ')}
              </Link>}
              {row.critical&&<p className="text-sm">{milestoneLabels.critical}</p>}
              <P6PropertyGrid columns={2} items={[
                {label:milestoneLabels.planned,value:formatP6Date(row.plannedDate,{locale})},
                {label:milestoneLabels.forecast,value:formatP6Date(row.forecastDate,{locale})},
                {label:milestoneLabels.actual,value:formatP6Date(row.actualDate,{locale})},
              ]}/>
            </li>;
          })}</ul>:milestoneSource.complete&&<p role="status">{milestoneLabels.none}</p>}
        </>}
      </section>}
      {collectionProject&&<section className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700" aria-label={collectionCopy.title}>
        <h3 className="font-semibold">{collectionCopy.title}</h3>
        {collection.isPending||collection.isFetching||collection.isPlaceholderData?<p role="status">{collectionCopy.loading}</p>
          :collection.isError?<P6CoverageNotice title={collectionCopy.title} tone="warning" action={<P6Button onClick={()=>void collection.refetch()}>{copy.retry}</P6Button>}>
            {collection.error.message==='PULSE_COLLECTION_AUTH'?collectionCopy.auth:collection.error.message==='PULSE_COLLECTION_DENIED'?collectionCopy.denied:collectionCopy.error}
          </P6CoverageNotice>:collectionSource&&<>
            <p className="text-sm">{collectionCopy.asOf} {formatP6Date(collectionSource.asOf,{locale})}</p>
            {collectionSource.partial&&<p role="status" className="text-sm">{collectionCopy.partial}</p>}
            {collectionSource.rows.length>0?<ul className="grid gap-2 sm:grid-cols-2">{collectionSource.rows.map(row=>{
              const period=`${collectionCopy.period} ${formatP6Date(row.periodStart,{locale})}`;
              const balance=collectionSource.currency===null?collectionCopy.noCurrency:formatP6Currency(row.balance,{locale,currency:collectionSource.currency,precision:2,fallback:copy.notAvailable});
              return <li key={row.id}>
                <Link prefetch={false} className={goldenSecondaryButtonClassName+' max-w-full whitespace-normal text-left [overflow-wrap:anywhere]'} href={row.href}>{row.reference?`${row.reference} · ${period}`:period}</Link>
                <p className="text-xs">{collectionCopy.state[row.dueState]} · {collectionCopy.dueDate} {formatP6Date(row.dueDate,{locale,fallback:collectionCopy.noDate})}</p>
                <p className="text-xs">{collectionCopy.balance} · {balance}</p>
              </li>;
            })}</ul>:!collectionSource.partial&&<p className="text-sm">{collectionCopy.empty}</p>}
          </>}
      </section>}
      {intent?.read==='project'&&canReadProjectFacts&&requestedProject&&projectFacts.isSuccess&&!projectFacts.isFetching&&projectSource&&(
        engineConfigured===true?<ProjectPulseAnalysis key={JSON.stringify([contextKey,requestedProject,projectSource.projectId,projectSource.code,question,language])}
          orgId={orgId} question={question} language={language==='EN'?'EN':'FR'} copy={copy}
          expectedSource={{projectId:projectSource.projectId,code:projectSource.code}} contextLinks={projectContextLinks} onCheckEngine={checkEngine}/>:<P6CoverageNotice
          title={copy.analysisUnavailable} tone="warning" action={<P6Button onClick={checkEngine}>{copy.checkEngine}</P6Button>}>
          {projectFacts.data?.admissionUnavailable?copy.engineAdmission:engineConfigured===false?copy.engineSetup:copy.engineStatusUnknown}
        </P6CoverageNotice>)}
      {canReadDocuments&&intent?.read==='commerce'&&<section className="mt-4 space-y-2 border-t border-slate-200 pt-4 dark:border-slate-700" aria-label={commerceCopy.title}>
        <p className="text-sm">{commerceCopy.description}</p>
        <P6Button variant="secondary" aria-expanded={commerceOpen} onClick={()=>updateWorkspace({assistant_commerce_read:commerceOpen?'':'open'})}>
          {commerceOpen?commerceCopy.hide:commerceCopy.show}
        </P6Button>
        {commerceOpen&&(commerce.isFetching||commerce.isPending?<p role="status" className="text-sm">{commerceCopy.loading}</p>
          :commerce.isError?<P6CoverageNotice title={commerceCopy.title} tone="warning"
            action={<P6Button variant="ghost" onClick={()=>void commerce.refetch()}>{commerceCopy.retry}</P6Button>}>{commerceError}</P6CoverageNotice>
          :commerceSource&&<div className="space-y-3 text-sm">
            {opportunitySelection&&opportunitySelection.state!=='none'&&opportunitySelection.state!=='confirmed'&&<P6CoverageNotice title={commerceCopy.title} tone="warning"
              action={<P6Button onClick={()=>updateWorkspace({assistant_commerce_opportunity:''})}>{commerceCopy.clearSelection}</P6Button>}>
              {opportunitySelection.state==='invalid'?commerceCopy.invalidSelection:opportunitySelection.state==='partial'?commerceCopy.partialSelection:commerceCopy.missingSelection}
            </P6CoverageNotice>}
            {commerceSource.openCount===0&&!commerceSource.truncated?<p role="status">{commerceCopy.empty}</p>:<P6PropertyGrid items={[
              {label:commerceSource.truncated?commerceCopy.partialCount:commerceCopy.count,value:formatP6Number(commerceSource.openCount,{locale})},
              {label:commerceCopy.weighted,value:formatP6Currency(commerceSource.weighted,{locale,currency:'EUR',precision:2})},
              ...(commerceSource.outsideEur>0?[{label:commerceCopy.outsideEur,value:formatP6Number(commerceSource.outsideEur,{locale})}]:[]),
            ]}/>}
            {commerceSource.truncated&&<P6CoverageNotice title={commerceCopy.title} tone="warning">{commerceCopy.partial}</P6CoverageNotice>}
            {commerceSource.amountIncomplete&&!commerceSource.truncated&&<P6CoverageNotice title={commerceCopy.title} tone="warning">{commerceCopy.missing}</P6CoverageNotice>}
            <p>{commerceCopy.calculation}</p>
            {commerceSource.forecast&&<section className="space-y-2" aria-label={commerceCopy.monthly}>
              <h3 className="font-semibold">{commerceCopy.monthly}</h3>
              {commerceSource.forecast.undated>0&&<p>{commerceCopy.undated} · {formatP6Number(commerceSource.forecast.undated,{locale})}</p>}
              {commerceSource.forecast.months.length===0?<p>{commerceCopy.noForecast}</p>:<ul className="grid gap-2 sm:grid-cols-2">
                {commerceSource.forecast.months.map(period=>{
                  const month=formatP6Month(period.month+'-01',{locale});
                  return <li key={period.month} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                    <Link prefetch={false} className={goldenSecondaryButtonClassName} href={period.href} aria-label={commerceCopy.forecastMonth+' · '+month}>{month}</Link>
                    <span>{formatP6Currency(period.weighted,{locale,currency:'EUR',precision:2})}</span>
                  </li>;
                })}
              </ul>}
            </section>}
            {commerceSource.entries.length>0&&<ul className="space-y-2" aria-label={commerceCopy.excerpt}>
              {commerceSource.entries.map(entry=><li key={entry.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Link prefetch={false} className={goldenSecondaryButtonClassName+' max-w-full whitespace-normal text-left [overflow-wrap:anywhere]'} href={entry.href}>{entry.title}</Link>
                {opportunitySelection?.state==='confirmed'&&opportunitySelection.entry.id===entry.id&&<span className="font-semibold">{commerceCopy.selected}</span>}
                <span>{commerceCopy.target} · {formatP6Date(entry.target,{locale})}</span>
                {intent.id==='pipeline'&&<P6Button variant="ghost" aria-label={dossierCopy.inspect+' · '+entry.title}
                  onClick={()=>updateWorkspace({assistant_intent:'commercial-review',assistant_commerce_read:'open',assistant_commerce_opportunity:entry.id})}>{dossierCopy.inspect}</P6Button>}
              </li>)}
            </ul>}
          </div>)}
      </section>}
      {canReadDocuments&&commerceReview&&<section className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700" aria-label={dossierCopy.title}>
        <P6Button variant="secondary" onClick={openPipeline}>{dossierCopy.pipeline}</P6Button>
        {!dossierId?<p role="status">{dossierCopy.guide}</p>
          :dossierQuery.isError?<P6CoverageNotice title={dossierCopy.title} tone="warning"
            action={<P6Button variant="ghost" onClick={()=>void dossierQuery.refetch()}>{commerceCopy.retry}</P6Button>}>{dossierError}</P6CoverageNotice>
          :!dossier?<p role="status">{dossierCopy.loading}</p>
          :<div className="space-y-2">
            <h3 className="font-semibold">{[dossier.reference,dossier.title].filter(Boolean).join(' · ')}</h3>
            <Link className={goldenSecondaryButtonClassName} href={dossier.avvHref} prefetch={false}>{dossierCopy.avv}</Link>
            <h4 className="font-semibold">{dossierCopy.documents}</h4>
            {dossier.documents===null?<P6CoverageNotice title={dossierCopy.documents} tone="warning"
              action={<P6Button variant="ghost" onClick={()=>void dossierQuery.refetch()}>{commerceCopy.retry}</P6Button>}>{dossierCopy.partial}</P6CoverageNotice>
              :dossier.documents.length===0?<p role="status">{dossierCopy.empty}</p>
              :<>{dossier.documents.length>commerceDossierPreviewSize&&<p role="status">{dossierCopy.excerpt(
                formatP6Number(commerceDossierPreviewSize,{locale}),formatP6Number(dossier.documents.length,{locale}))}</p>}
              <ul className="space-y-2">{dossier.documents.slice(0,commerceDossierPreviewSize).map(item=><li key={item.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <Link className={goldenSecondaryButtonClassName+' max-w-full whitespace-normal text-left [overflow-wrap:anywhere]'} href={item.href} prefetch={false}>
                  {[dossierCopy[item.type],item.reference,item.title].filter(Boolean).join(' · ')}
                </Link>
                <span>{commercialDocumentStatus(item.status,language)}</span>
              </li>)}</ul></>}
          </div>}
      </section>}
      {canReadDocuments&&intent?.read==='audit'&&<section className="mt-4 space-y-2 border-t border-slate-200 pt-4 dark:border-slate-700" aria-label={auditCopy.title}>
        <p className="text-sm">{auditCopy.description}</p>
        <P6Button variant="secondary" aria-expanded={auditOpen} onClick={()=>updateWorkspace({assistant_audit_read:auditOpen?'':'open'})}>
          {auditOpen?auditCopy.hide:auditCopy.show}
        </P6Button>
        {auditOpen&&(audit.isFetching||audit.isPending?<p role="status" className="text-sm">{auditCopy.loading}</p>
          :audit.isError?<P6CoverageNotice title={auditCopy.title} tone="warning"
            action={<P6Button variant="ghost" onClick={()=>void audit.refetch()}>{copy.retry}</P6Button>}>{auditError}</P6CoverageNotice>
          :auditSource&&auditPage&&<div className="space-y-2 text-sm">
            {auditSource.count>0&&<div className="flex flex-wrap items-end gap-2">
              <label className="block min-w-0 grow">{auditCopy.search}
                <input type="search" className={goldenInputClassName+' mt-1 w-full'} value={workspace.assistant_audit_search} maxLength={pulseAuditSearchLimit}
                  onChange={event=>updateWorkspace({assistant_audit_search:event.target.value,assistant_audit_page:''})}/>
              </label>
              {workspace.assistant_audit_search&&<P6Button onClick={()=>updateWorkspace({assistant_audit_search:'',assistant_audit_page:''})}>{auditCopy.clear}</P6Button>}
            </div>}
            <p role="status">{auditSource.count===0?auditCopy.empty:auditPage.invalidSearch?auditCopy.invalidSearch:auditPage.count===0?auditCopy.noMatches:
              workspace.assistant_audit_search.trim()?auditCopy.filtered(formatP6Number(auditSource.count,{locale}),formatP6Number(auditPage.count,{locale})):
                auditCopy.count(formatP6Number(auditPage.entries.length,{locale}),formatP6Number(auditSource.count,{locale}))}</p>
            {auditPage.entries.length>0&&<ul className="space-y-2">{auditPage.entries.map(entry=><li key={entry.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Link prefetch={false} className={goldenSecondaryButtonClassName+' max-w-full whitespace-normal text-left [overflow-wrap:anywhere]'} href={entry.href}>
                {[entry.number,entry.title].filter(Boolean).join(' · ')||copy.notAvailable}</Link>
              <span className="[overflow-wrap:anywhere]">{[entry.projectCode,entry.projectName,formatP6Date(entry.date,{locale})].filter(Boolean).join(' · ')}</span>
            </li>)}</ul>}
            <P6Pagination count={auditPage.count} page={auditPage.page} pages={auditPage.pages}
              onPage={page=>updateWorkspace({assistant_audit_page:page===0?'':String(page+1)})}/>
          </div>)}
      </section>}
      {canReadDocuments&&intent?.read==='catalogue'&&<section className="mt-4 space-y-2 border-t border-slate-200 pt-4 dark:border-slate-700" aria-label={copy.searchResults}>
        <p className="text-sm text-slate-600 dark:text-slate-300">{copy.searchDescription}</p>
        <P6Button variant="secondary" disabled={!documentQuery||invalidDocumentQuery||documentSearch.isFetching} onClick={()=>{
          if(!documentQuery||invalidDocumentQuery)return;
          if(requestedDocumentQuery===documentQuery)void documentSearch.refetch();
          else updateWorkspace({assistant_document:documentQuery,assistant_document_search:'open',assistant_document_page:'',assistant_search_document:'',assistant_search_version:''});
        }}>{copy.searchCatalogue}</P6Button>
        {requestedDocumentQuery&&(documentSearch.isPending||documentSearch.isFetching?<p role="status" className="text-sm">{copy.searchingCatalogue}</p>:documentSearch.isError?<div className="space-y-2"><p role="alert" className="text-sm">{searchErrorLabel(documentSearch.error,copy)}</p><P6Button variant="ghost" onClick={()=>void documentSearch.refetch()}>{copy.retry}</P6Button></div>:documentSearchSource&&<div className="space-y-2 text-sm">
          <p role="status">{documentSearchSource.total===0?copy.searchEmpty:copy.searchCount(documentSearchSource.total)}</p>
          {workspace.assistant_search_document&&!searchSource&&<P6CoverageNotice title={copy.searchSource} tone="warning"
            action={<P6Button onClick={clearSearchSource}>{copy.clearSearchSource}</P6Button>}>{copy.searchSourceMissing}</P6CoverageNotice>}
          {matchingSearchSource&&!versionRequested&&<P6CoverageNotice title={copy.selectedSearchSource}
            action={<P6Button onClick={clearSearchSource}>{copy.clearSearchSource}</P6Button>}>
            <strong>{matchingSearchSource.code} · {matchingSearchSource.title}</strong>
            <p>{copy.selectedSearchSourceNotice}</p>
          </P6CoverageNotice>}
          {detachedSearchSource&&<P6CoverageNotice title={copy.searchSource}
            action={<P6Button onClick={clearSearchSource}>{copy.clearSearchSource}</P6Button>}>
            <p>{copy.searchSourceOutsideResults}</p>
            {versionRequested?<strong>{detachedSearchSource.code} · {detachedSearchSource.title}</strong>:
              <Link prefetch={false} className={goldenSecondaryButtonClassName+' max-w-full text-left'}
                href={commerceCatalogueHref(detachedSearchSource.id)??documentCataloguePath(orgId,detachedSearchSource.id,requestedDocumentQuery,'pulse-search',documentPage+1)}>
                {detachedSearchSource.code} · {detachedSearchSource.title}
              </Link>}
            <p>{documentStatusLabel(detachedSearchSource.status,locale)} · {copy.documentOwner}: {detachedSearchSource.owner??copy.unassigned}</p>
          </P6CoverageNotice>}
          {tenant&&searchSource&&typeof searchSource.fileReferenced==='boolean'&&intent?.read==='catalogue'&&
           <DocumentEvidenceCoverage orgId={tenant.id} source={searchSource} locale={locale} copy={copy}/>}
          {versionRequested&&(!requestedVersion||!searchSource)&&<P6CoverageNotice title={copy.searchSource} tone="warning"
            action={<P6Button onClick={clearRequestedVersion}>{versionCopy.clear}</P6Button>}>{versionCopy.invalid}</P6CoverageNotice>}
          {tenant&&searchSource&&requestedVersion&&<P6DocumentVersionHistory key={`${tenant.id}:${searchSource.id}:${requestedVersion}`}
            orgId={tenant.id} documentId={searchSource.id} selectedVersionId={requestedVersion} exactOnly onClearVersion={clearRequestedVersion}
            renderVerifiedSelection={version=>{
              const href=pulseDocumentVersionReturnHref(orgId,searchSource.id,version.id,requestedDocumentQuery,documentPage+1);
              return <P6CoverageNotice title={versionCopy.source} action={href?<Link prefetch={false} className={goldenSecondaryButtonClassName} href={href}>{versionCopy.back}</Link>:undefined}>
                {versionCopy.metadata}
              </P6CoverageNotice>;
            }}/>}
          {documentResults.length>0&&<ul className="grid gap-2 sm:grid-cols-2">{documentResults.map(entry=><li key={entry.id} className="min-w-0 space-y-1 rounded-lg border border-slate-200 p-3 [overflow-wrap:anywhere] dark:border-slate-700">
            {versionRequested&&entry.id===searchSource?.id?<span>{entry.code} · {entry.title}</span>:<Link prefetch={false} className={goldenSecondaryButtonClassName+' max-w-full text-left'} href={commerceCatalogueHref(entry.id)??documentCataloguePath(orgId,entry.id,requestedDocumentQuery,'pulse-search',documentPage+1)}>{entry.code} · {entry.title}</Link>}
            {entry.id===searchSource?.id&&<span className="block text-xs font-semibold">{copy.searchSource}</span>}
            {entry.id!==searchSource?.id&&<P6Button variant="ghost" onClick={()=>selectSearchSource(entry.id)}>{copy.useSearchSource}</P6Button>}
            <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">{documentStatusLabel(entry.status,locale)} · {copy.documentOwner}: {entry.owner??copy.unassigned}</span>
          </li>)}</ul>}
          <P6Pagination count={documentResultCount} page={documentPage} pages={documentPages}
            onPage={page=>updateWorkspace({assistant_document_page:page>0?String(page+1):'',assistant_search_document:'',assistant_search_version:''})}/>
        </div>)}
      </section>}
      {canReadDocuments&&intent?.read==="review"&&<section className="mt-4 space-y-2 border-t border-slate-200 pt-4 dark:border-slate-700" aria-label={copy.directCatalogue}>
        <P6Button variant="secondary" aria-expanded={reviewOpen} onClick={()=>updateWorkspace({assistant_review:reviewOpen?'':'open'})}>
          {reviewOpen?copy.hideReview:copy.showReview}
        </P6Button>
        {reviewOpen&&<div className="space-y-2 text-sm">
          <p>{copy.catalogueDescription}</p>
          {reviewSelection&&<P6CoverageNotice title={copy.reviewSource}>
            {reviewVersionRequested?<strong>{reviewSelection.code} · {reviewSelection.title}</strong>:
              <Link prefetch={false} className={goldenSecondaryButtonClassName+' max-w-full text-left'} href={documentReviewFromPulseHref(orgId,reviewSelection.id)}>{reviewSelection.code} · {reviewSelection.title}</Link>}
            <span> · {documentStatusLabel(reviewSelection.status,locale)}</span>
          </P6CoverageNotice>}
          {reviewSelectionReady&&workspace.assistant_review_document&&!reviewSelection&&<P6CoverageNotice title={copy.reviewSource} tone="warning"
            action={<P6Button onClick={()=>updateWorkspace({assistant_review_document:'',assistant_review_version:''})}>{copy.clearReviewSource}</P6Button>}>
            {copy.reviewSourceMissing}
          </P6CoverageNotice>}
          {reviewSelectionReady&&reviewVersionRequested&&(!reviewVersion||!reviewSelection)&&<P6CoverageNotice title={copy.reviewSource} tone="warning"
            action={<P6Button onClick={clearReviewVersion}>{versionCopy.clear}</P6Button>}>{versionCopy.invalid}</P6CoverageNotice>}
          {tenant&&reviewSelection&&reviewVersion&&review.isFetchedAfterMount&&<P6DocumentVersionHistory key={`${tenant.id}:${reviewSelection.id}:${reviewVersion}`}
            orgId={tenant.id} documentId={reviewSelection.id} selectedVersionId={reviewVersion} exactOnly onClearVersion={clearReviewVersion}
            renderVerifiedSelection={version=>{
              const href=pulseDocumentReviewVersionReturnHref(orgId,reviewSelection.id,version.id,{
                query:workspace.assistant_review_q,status:workspace.assistant_review_status,owner:workspace.assistant_review_owner,
              });
              return <P6CoverageNotice title={versionCopy.source} action={href?<Link prefetch={false} className={goldenSecondaryButtonClassName} href={href}>{versionCopy.backReview}</Link>:undefined}>
                {versionCopy.metadata}
              </P6CoverageNotice>;
            }}/>}
          {review.isPending||review.isFetching||review.isPlaceholderData?<p role="status">{copy.catalogueLoading}</p>:review.isError?<div className="space-y-2"><p role="alert">{reviewErrorLabel(review.error,copy)}</p><P6Button variant="ghost" onClick={()=>void review.refetch()}>{copy.retry}</P6Button></div>:entries.length===0?
           <p role="status">{copy.catalogueEmpty}</p>:
           !reviewVersionRequested&&remainingReviewEntries.length>0&&<ul className="space-y-1">{remainingReviewEntries.map(entry=><li key={entry.id}>
            <Link className={goldenSecondaryButtonClassName+' max-w-full text-left'} prefetch={false}
             href={documentReviewFromPulseHref(orgId,entry.id)}>
             {entry.code} · {entry.title}
            </Link>
            <span> · {documentStatusLabel(entry.status,locale)}</span>
           </li>)}</ul>}
        </div>}
      </section>}
    </HrSectionCard>
  );
}
