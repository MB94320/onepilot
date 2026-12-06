"use client";

import { use, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bot, CheckCircle2, Download, FileText, FolderKanban, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import {
  HrChartCard,
  HrSectionCard,
  HrStatusBadge,
  hrSelectClassName,
} from "@/components/hr/HrReferenceUi";
import { GoldenTable, type GoldenColumn } from "@/components/golden/GoldenTable";
import { PrimaryLabelCell } from "@/components/golden/GoldenCells";
import {P6DataTable} from "@/components/p6/P6DataTable";
import { GoldenAlertsShell } from "@/components/golden/GoldenAlertsShell";
import { GoldenBlock,goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {HrContractAmendmentReview} from '@/components/hr/HrContractAmendmentForm';
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import DataExportMenu, { type ExportColumn } from "@/components/ui/DataExportMenu";
import {P6DocumentVersionHistory} from '@/components/p6/P6DocumentVersionHistory';
import {DocumentRecordShareAction} from '@/components/platform/DocumentRecordShareAction';
import {P6AssistantPreparation} from '@/components/platform/P6AssistantPreparation';
import {P6PulseChat} from '@/components/platform/P6PulseChat';
import {P6AiProviders} from '@/components/platform/P6AiProviders';
import PageHelp from "@/components/ui/PageHelp";
import {formatAssistantMeasuredSuccessRate,measuredAssistantSuccessRate,getDocumentToolsCopy,getDocumentVersionRecoveryCopy, type DocumentToolsMode} from '@/components/platform/documentToolsCopy';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {requestDocumentExportAuthority,requestDocumentReadAuthority,exportDeniedMessage} from '@/lib/p6-ui/exportAuthorization';
import {P6KpiCard,P6KpiGrid,P6Button,P6ActionMenu,P6CoverageNotice,P6Drawer,P6PropertyGrid,P6FilterBar,P6EmptyState,P6PageShell,P6PageHeader,P6EntityCard,P6Accordion} from '@/components/p6/P6Primitives';
import {P6ColumnFilter} from '@/components/p6/P6ColumnFilter';
import {P6WorkflowSelector} from '@/components/p6/P6LocalSectionSelect';
import {P6ChartGrid} from '@/components/p6/P6ChartGrid';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {P6ViewSwitcher} from '@/components/p6/P6ViewSwitcher';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {P6SemanticBadge} from '@/components/p6/P6SemanticBadge';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {domainLabel} from '@/lib/p6-ui/domainLabels';
import { createClient } from "@/lib/supabase/client";
import {documentCatalogueScopeDefaults,documentCatalogueWorkspaceDefaults,documentCatalogueStatus,documentCatalogueTone,type DocumentReviewEntry,documentStatusLabel,documentStatusTone,documentCategoryLabel,documentPhaseLabel,normalizeDocumentIdentifier,normalizedDocumentSearchQuery} from '@/lib/business/documentReferences';
import {documentCatalogueSelectionState,documentPulseSearchHref,documentQualityEvidenceCandidateHref,readDocumentCatalogueVersion,readDocumentPulseReturn,readQualityEvidenceReturn} from '@/lib/business/documentContextLinks';
import {readWorkspaceSelections} from '@/lib/p6-ui/workspaceQuery';
import {formatP6DateTime,formatP6Number} from '@/lib/p6-ui/formatters';
import {normalizeSearch} from '@/lib/p6-ui/search';
import {financeDocumentContextRows,getFinanceDocumentContextCopy,unscopedDocumentLibraryHref} from '@/lib/finance/documentNavigation';
import {commerceGeneratedCatalogueReturnHref,commerceGeneratedDocumentsCopy,confirmCommerceGeneratedCatalogueReturn} from '@/lib/business/commerceGeneratedDocuments';
import {confirmPtfCatalogueReturn,ptfCatalogueReturnHref,ptfDocumentCopy} from '@/lib/business/ptfDocumentNavigation';
import {readDocumentMasterMetadata,type DocumentMasterMetadata} from '@/lib/business/documentMasterMetadata';
import {documentPulseVersionSearchLink,documentReviewVersionPulseHref,documentVersionPulseCopy,documentVersionPulseHref} from '@/lib/business/documentVersionPulseNavigation';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {catalogueColumnFilterValue,documentCatalogueSelectionReady,documentVersionAddressPresent,documentVersionScopeDefaults,documentReviewQueueScope,documentReviewQueueNavigation,documentReviewCatalogueRecord,documentReviewScopeDefaults,matchesCatalogueColumnFilter} from './documentCatalogueFilters';

type DocumentToolsRow = {
  id:string;
  code?:string|null;
  name?:string|null;
  title?:string|null;
  description?:string|null;
  module_key?:string|null;
  domain?:string|null;
  phase?:string|null;
  category?:string|null;
  file_format?:string|null;
  version?:string|null;
  status?:string|null;
  owner_name?:string|null;
  trigger_type?:string|null;
  autonomy_level?:string|null;
  success_rate_percent?:number|null;
  last_run_at?:string|null;
  fileReferenced?:boolean;
  ai_generation_supported?:boolean|null;
  is_mandatory?:boolean|null;
};
export type {DocumentToolsMode} from '@/components/platform/documentToolsCopy';
type Tab = "pilotage" | "review" | "analyses" | "alerts";
const assistantWorkspaceDefaults={ai_area:'pulse',ai_status:'',ai_trigger:'',ai_from:'',ai_to:''};
const catalogueWorkspaceDefaults={...documentCatalogueWorkspaceDefaults,...documentReviewScopeDefaults,ged_columns:''};

const supabase = createClient();
const modeBehavior: Record<DocumentToolsMode, { category?: string[]; agents?: boolean }> = {
  documents: {},
  library: {},
  templates: {category: ['template']},
  processes: {category: ['process', 'procedure']},
  sharing: {},
  automations: {agents: true},
};


const text = (value: unknown) => String(value ?? "").trim();
const categoryReferences:Record<string,string>={module:'business_domain',domain:'business_domain',phase:'document_phase',category:'document_category',format:'document_format'};
function categoryBadge(label:string,value:string,reference:string){
 return value==='—'?<P6SemanticBadge label={label} semanticValue="unknown" tone="neutral"/>:<P6SemanticBadge label={label} category={reference} categoryValue={value.toLowerCase()}/>;
}
const statusTone = (value: unknown) => {
  return ({success:'completed',warning:'in_progress',danger:'blocked',neutral:'archived',info:'planned'} as const)[documentStatusTone(text(value))];
};

async function resolveOrganization(orgId: string, signal: AbortSignal) {
  const request = supabase.from("organizations").select("id,name,slug").abortSignal(signal);
  const result = /^[0-9a-f-]{36}$/i.test(orgId) ? await request.eq("id", orgId).maybeSingle() : await request.eq("slug", orgId).maybeSingle();
  if (result.error) throw new Error(result.error.message);
  if (!result.data?.id) throw new Error("Organisation introuvable.");
  return result.data;
}

async function loadDocumentTools(orgId: string, agents: boolean, signal:AbortSignal) {
  if(!agents){
    const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/documents/catalog',{cache:'no-store',credentials:'same-origin',signal});
    const body=await response.json();
    if(!response.ok||!Array.isArray(body.rows))throw Error(body.message??'Le catalogue documentaire est indisponible.');
    return {rows:(body.rows as DocumentToolsRow[]).sort((first,second)=>text(first.code).localeCompare(text(second.code),'fr'))};
  }
  const organization = await resolveOrganization(orgId,signal);
  const rows=await resourcePagedCollection<DocumentToolsRow>((from,to)=>supabase.from("platform_ai_agents")
    .select("id,code,name,description,domain,trigger_type,autonomy_level,status,success_rate_percent,last_run_at",{count:"exact"})
    .eq("organization_id",organization.id).is("archived_at",null).order("id").range(from,to).abortSignal(signal),row=>row.id);
  return {organization,rows:rows.sort((first,second)=>text(first.code).localeCompare(text(second.code),"fr"))};
}

class DocumentReviewQueueError extends Error {constructor(readonly status:number){super('DOCUMENT_REVIEW_QUEUE_UNAVAILABLE');}}

async function loadDocumentReviewQueue(orgId:string,signal:AbortSignal) {
 const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/documents/review-queue',{cache:'no-store',credentials:'same-origin',signal});
 const body=await response.json().catch(()=>null);
 if(!response.ok)throw new DocumentReviewQueueError(response.status);
 if(!Array.isArray(body?.documents))throw new DocumentReviewQueueError(503);
 return body.documents as DocumentReviewEntry[];
}

const masterMetadataCopy={
 FR:{action:'Inspecter le fichier maître courant',found:'Propriétés du maître courant',size:'Taille',type:'Type déclaré',
  source:'Propriétés renvoyées par le stockage pour le fichier maître.',linked:'Seule la référence au fichier est enregistrée. Ses propriétés restent à vérifier.',
  unavailable:'Non disponible'},
 EN:{action:'Inspect current master file',found:'Current master properties',size:'Size',type:'Declared type',
  source:'Properties returned by storage for the current master file.',linked:'The file reference is recorded. Its properties still need verification.',
  unavailable:'Unavailable'},
};
const masterDownloadCopy = {
  FR:{label:'Télécharger le fichier maître',openExternal:'Ouvrir le fichier maître dans un nouvel onglet',auth:'Reconnectez-vous pour télécharger le fichier maître.',denied:'Le téléchargement n’est plus autorisé dans ce périmètre.',storageDenied:'Vous n’avez pas accès au fichier maître de cette fiche.',missing:'Aucun fichier maître accessible pour cette fiche.',failed:'Le fichier maître est temporairement indisponible.',popup:'Autorisez l’ouverture d’un nouvel onglet puis réessayez.',authorityUnavailable:'Autorisation indisponible',started:'Téléchargement lancé',bytes:'o'},
  EN:{label:'Download the master file',openExternal:'Open the master file in a new tab',auth:'Sign in again to download the master file.',denied:'Download is no longer authorized in this scope.',storageDenied:'You cannot access the master file for this record.',missing:'No accessible master file for this record.',failed:'The master file is temporarily unavailable.',popup:'Allow a new tab to open and try again.',authorityUnavailable:'Permission unavailable',started:'Download started',bytes:'B'},
} as const;
type MasterDownloadError = 'auth'|'denied'|'storageDenied'|'missing'|'failed'|'popup';

function VerifiedVersionMasterActions({scope,onLeave,children}:{scope:string;onLeave:(scope:string)=>void;children:ReactNode}){
 useLayoutEffect(()=>()=>onLeave(scope),[scope,onLeave]);
 return children;
}

const reviewNavigationCopy={
 FR:{title:'Navigation de revue',previous:'Fiche précédente',next:'Fiche suivante',
  position:(current:string,total:string)=>`Fiche ${current} sur ${total} dans la file filtrée.`,
  unavailable:'Cette fiche est hors des filtres de revue actuels.'},
 EN:{title:'Review navigation',previous:'Previous record',next:'Next record',
  position:(current:string,total:string)=>`Record ${current} of ${total} in the filtered queue.`,
  unavailable:'This record is outside the current review filters.'},
};
const reviewRecordCopy={
 FR:{
  waiting:'Vérification de la fiche et de son statut de revue…',
  missing:'La fiche ne figure plus dans la file de revue ou son statut diverge du catalogue.',
  unavailable:'Impossible de confirmer la fiche dans la file de revue et le catalogue autorisés.',
 },
 EN:{
  waiting:'Checking the record and its review status…',
  missing:'The record is no longer in the review queue, or its status differs from the catalogue.',
  unavailable:'The record could not be confirmed in both the authorized review queue and catalogue.',
 },
};

export default function DocumentToolsPage({ params, mode }: { params: Promise<{ orgId: string }>; mode: DocumentToolsMode }) {
  const { orgId } = use(params);
  const language=useP6SelectorLanguage();
  const {active,allowedModules,loading:tenantLoading,switching:tenantSwitching,error:tenantError}=useP6Tenant();
  const masterCopy=masterDownloadCopy[language==='EN'?'EN':'FR'];
  const metadataCopy=masterMetadataCopy[language==='EN'?'EN':'FR'];
  const locale=language==='EN'?'en':'fr';
  const formatCount=(value:number)=>formatP6Number(value,{locale});
  const localizedCategory=(value:unknown)=>documentCategoryLabel(text(value),locale);
  const localizedModule=(value:unknown)=>domainLabel(text(value).toLowerCase(),locale);
  const localizedPhase=(value:unknown)=>documentPhaseLabel(text(value),locale);
  const localizedStatus=(value:unknown)=>documentStatusLabel(text(value),locale);
  const copy=getDocumentToolsCopy(language);
  const versionRecoveryCopy=getDocumentVersionRecoveryCopy(language);
  const config={...modeBehavior[mode],...copy.modes[mode]};
  const reviewCopy=language==='EN'?{
    title:'Document review queue',description:'Records declared under review or pending in the accessible catalogue.',loading:'Loading review queue',loadingDescription:'Accessible records are being read.',unavailable:'Review queue unavailable',unavailableDescription:'The review queue could not be read in this scope.',unauthorized:'Sign in again to read the document review queue.',forbidden:'You do not have permission to read the document review queue.',empty:'No pending record',emptyDescription:'No accessible record is declared under review or pending in this scope.',reference:'Reference',document:'Document',status:'Declared status',actions:'Actions',open:'Open record',back:'Back to review queue',refreshSources:'Refresh review sources',allStatuses:'All review statuses',filteredEmpty:'No records match these filters',filteredDescription:'Clear the search or change the declared status.',queueTotal:'Records in scope',inReview:'Under review',pending:'Pending',scopeDescription:'Accessible records matching the review filters.',inReviewDescription:'Records whose declared status is under review.',pendingDescription:'Records whose declared status is pending.',notice:'This queue reports a declared status. It is neither an approval decision nor evidence of publication.',
  }:{
    title:'File de revue documentaire',description:'Fiches déclarées en revue ou en attente dans le catalogue accessible.',loading:'Chargement de la file de revue',loadingDescription:'Les fiches accessibles sont en cours de lecture.',unavailable:'File de revue indisponible',unavailableDescription:'La file de revue ne peut pas être lue dans ce périmètre.',unauthorized:'Reconnectez-vous pour lire la file de revue documentaire.',forbidden:'Vous n’avez pas le droit de lire la file de revue documentaire.',empty:'Aucune fiche en attente',emptyDescription:'Aucune fiche accessible n’est déclarée en revue ou en attente dans ce périmètre.',reference:'Référence',document:'Document',status:'Statut déclaré',actions:'Actions',open:'Ouvrir la fiche',back:'Retour à la file de revue',refreshSources:'Actualiser les sources de revue',allStatuses:'Tous les statuts de revue',filteredEmpty:'Aucune fiche ne correspond aux filtres',filteredDescription:'Effacez la recherche ou changez le statut déclaré.',queueTotal:'Fiches du périmètre',inReview:'En revue',pending:'En attente',scopeDescription:'Fiches accessibles correspondant aux filtres de revue.',inReviewDescription:'Fiches dont le statut déclaré est en revue.',pendingDescription:'Fiches dont le statut déclaré est en attente.',notice:'Cette file restitue un statut déclaré. Elle ne constitue ni une décision de validation ni une preuve de publication.',
  };

  const detailCopy=language==='EN'?{physicalFile:'Current master file',referenced:'Referenced; content not verified',notReferenced:'Not referenced',publication:'Publication',published:'Declared in catalogue; not verified',notPublished:'No publication declared',downloadRight:'Download permission',checking:'Checking',allowed:'Allowed',denied:'Not allowed',disabled:'Download requires export permission.',unavailable:'File unavailable.',checkingDownload:'Checking…',missingMaster:'No master file is referenced in this record. Check version and publication with its owner.',backToResults:'Back to catalogue results',backToPulse:'Back to P6ONE Pulse search',openInPulse:'Read this record in P6ONE Pulse',requestedUnavailable:'Record inaccessible',requestedUnavailableDescription:'The requested record is not present in the authorized catalogue. It may have been archived, removed, or be outside your current permissions.',requestedChecking:'Checking the record in the current authorized catalogue. Its version history will open after this read is confirmed.',clearRequested:'Return to the accessible catalogue',versionAmbiguous:'Ambiguous version link',versionAmbiguousDescription:'The address contains more than one requested version. No version was selected.',clearVersion:'Back to version history',selectedVersionEvidence:'The selected version is identified by its accessible register metadata. The private file for this version appears separately when it is linked.'}:{physicalFile:'Fichier maître courant',referenced:'Référencé, contenu non vérifié',notReferenced:'Non référencé',publication:'Publication',published:'Déclarée dans le catalogue, non vérifiée',notPublished:'Aucune publication déclarée',downloadRight:'Droit de téléchargement',checking:'Vérification en cours',allowed:'Autorisé',denied:'Non autorisé',disabled:'Le téléchargement nécessite une autorisation d’export.',unavailable:'Le fichier est indisponible.',checkingDownload:'Vérification…',missingMaster:'Aucun fichier maître n’est référencé dans cette fiche. Vérifiez la version et la publication avec son propriétaire.',backToResults:'Retour aux résultats du catalogue',backToPulse:'Retour à la recherche P6ONE Pulse',openInPulse:'Lire cette fiche dans P6ONE Pulse',requestedUnavailable:'Fiche inaccessible',requestedUnavailableDescription:'La fiche demandée n’est pas présente dans le catalogue autorisé. Elle peut être archivée, supprimée ou hors de vos droits actuels.',requestedChecking:'Vérification de la fiche dans le catalogue autorisé courant. Son historique de versions s’ouvrira après confirmation de cette lecture.',clearRequested:'Retour au catalogue accessible',versionAmbiguous:'Lien de version ambigu',versionAmbiguousDescription:'L’adresse contient plusieurs versions demandées. Aucune version n’a été sélectionnée.',clearVersion:'Retour à l’historique des versions',selectedVersionEvidence:'La version sélectionnée est identifiée par ses métadonnées accessibles dans le registre. Le fichier privé de cette version est proposé séparément quand il est rattaché.'};
  const versionLinkCopy=language==='EN'?{
    invalid:'Invalid version link',invalidDescription:'The requested version identifier is not valid. No version was selected.',
  }:{
    invalid:'Lien de version invalide',invalidDescription:'L’identifiant de version demandé n’est pas valide. Aucune version n’a été sélectionnée.',
  };
  const queryClient=useQueryClient();
  const authorityKey=['document-export-authority',orgId];
  const exportAuthority=useQuery({queryKey:authorityKey,queryFn:()=>requestDocumentExportAuthority(orgId),retry:false,staleTime:0});
  const readAuthority=useQuery({queryKey:['document-read-authority',orgId],queryFn:()=>requestDocumentReadAuthority(orgId),retry:false,staleTime:0});
  const authorizeCopy=useCallback(async()=>{
    try{await requestDocumentReadAuthority(orgId);queryClient.setQueryData(['document-read-authority',orgId],true);}
    catch(error){queryClient.setQueryData(['document-read-authority',orgId],false);throw error;}
  },[orgId,queryClient]);
  const authorize=useCallback(async()=>{
    try{const allowed=await requestDocumentExportAuthority(orgId,fetch,true);
      queryClient.setQueryData(['document-export-authority',orgId],allowed);
      if(!allowed)throw Error(exportDeniedMessage);
    }catch(error){queryClient.setQueryData(['document-export-authority',orgId],false);throw error;}
  },[orgId,queryClient]);

  const agents=Boolean(config.agents);
  const [assistantScope,setAssistantScope]=useWorkspaceQuery(assistantWorkspaceDefaults);
  const assistantArea=['agents','usage','providers'].includes(assistantScope.ai_area)?assistantScope.ai_area as 'agents'|'usage'|'providers':'pulse';
  const assistantRegister=agents&&assistantArea==='agents';
  const assistantLabels=language==='EN'?{
    description:'Explore authorized sources with Pulse and manage the assistant catalogue.',
    navigation:'AI workspace',providers:'Providers',sources:'Prepare a source review',pulse:'P6ONE Pulse',usage:'Usage and availability',openPulse:'Open Pulse',
    trigger:'Trigger type',allTriggers:'All trigger types',status:'Declared status',allStatuses:'All statuses',
    availability:'Model availability',unavailable:'Unavailable',execution:'Provider execution, usage counters and billable cost are unavailable in this workspace.',
    usageTitle:'Quotas, usage and costs',history:'Conversation history',historyDescription:'The conversation remains in this tab for the active organization. Shared history is unavailable.',
    lastRun:'Last recorded run',lastRunMissing:'No run recorded',recordedRuns:'Latest run per assistant',from:'Run from',to:'Run through',
  }:{
    description:'Consultez vos sources autorisées avec Pulse et gérez le catalogue des assistants.',
    navigation:'Espace IA',providers:'Fournisseurs',sources:'Préparer une lecture métier',pulse:'P6ONE Pulse',usage:'Consommation et disponibilité',openPulse:'Ouvrir Pulse',
    trigger:'Type de déclencheur',allTriggers:'Tous les déclencheurs',status:'Statut déclaré',allStatuses:'Tous les statuts',
    availability:'Disponibilité du modèle',unavailable:'Indisponible',execution:'L’exécution fournisseur, les compteurs de consommation et les coûts facturés sont indisponibles dans cet espace.',
    usageTitle:'Quotas, consommation et coûts',history:'Historique des conversations',historyDescription:'La conversation reste dans cet onglet pour l’organisation active. L’historique partagé est indisponible.',
    lastRun:'Dernière exécution enregistrée',lastRunMissing:'Aucune exécution enregistrée',recordedRuns:'Dernière exécution par assistant',from:'Exécuté à partir du',to:'Exécuté jusqu’au',
  };
  const canReadAgentCatalogue=!tenantLoading&&!tenantSwitching&&!tenantError
    &&(active?.id===orgId||active?.slug===orgId)&&allowedModules.includes('ai')&&allowedModules.includes('documents');
  const registerEmpty=agents
    ?language==='EN'
      ?{title:'No assistant referenced',description:'The assistant register is empty in this authorized scope.'}
      :{title:'Aucun assistant référencé',description:'Le registre des assistants est vide dans ce périmètre autorisé.'}
    :{title:copy.states.noResult,description:copy.states.noResultDescription};
  const query=useQuery({queryKey:["document-tools",orgId,agents?"agents":"catalog"],queryFn:({signal})=>loadDocumentTools(orgId,agents,signal),enabled:!agents||canReadAgentCatalogue});
  const baseRows=query.data?.rows??[];
  const rows=baseRows.filter(row=>!config.category||config.category.includes(text(row.category).toLowerCase()));
  const catalogueReady=(!agents||canReadAgentCatalogue)&&Boolean(query.data)&&!query.isError;
  const catalogueFresh=query.isSuccess&&!query.isFetching&&!query.isPlaceholderData;
  const supportsReview=!agents&&['documents','library','sharing'].includes(mode);
  const [workspace,setWorkspace]=useWorkspaceQuery(catalogueWorkspaceDefaults);
  const searchParams=useSearchParams();
  const amendmentVersion=searchParams.get('hr_amendment');
  const [dismissedAmendment,setDismissedAmendment]=useState<string|null>(null);
  const financeOrigin=searchParams.getAll('ged_origin');
  const financeContext=mode==='library'&&!agents&&financeOrigin.length===1&&financeOrigin[0]==='finance-documents';
  const financeReturn=financeContext&&!tenantLoading&&!tenantSwitching&&!tenantError
    &&Boolean(active&&(active.id===orgId||active.slug===orgId)&&allowedModules.includes('finance'));
  const selectionRows=financeContext?financeDocumentContextRows(rows):rows;
  const requestedVersion=readDocumentCatalogueVersion(searchParams);
  const comparisonVersion=readDocumentCatalogueVersion(searchParams,'ged_compare_version');
  const invalidVersion='invalid' in requestedVersion&&requestedVersion.invalid;
  const versionAddressPresent=documentVersionAddressPresent(searchParams);
  const tab:Tab=workspace.ged_view==='review'&&supportsReview?'review':workspace.ged_view==='analyses'||workspace.ged_view==='alerts'?workspace.ged_view:'pilotage';
  const isReview=tab==='review';
  const backToList=isReview?reviewCopy.back:detailCopy.backToResults;
  const reviewTenantLoading=tenantLoading||tenantSwitching;
  const reviewTenantMatches=Boolean(active&&(active.id===orgId||active.slug===orgId));
  const reviewTenantReady=!reviewTenantLoading&&!tenantError&&reviewTenantMatches&&allowedModules.includes('documents');
  const reviewQuery=useQuery({queryKey:['document-review-queue',orgId],queryFn:({signal})=>loadDocumentReviewQueue(orgId,signal),enabled:tab==='review'&&reviewTenantReady});
  const reviewReady=reviewQuery.isSuccess&&!reviewQuery.isFetching&&!reviewQuery.isPlaceholderData&&reviewTenantReady&&(!financeContext||catalogueFresh);
  const financeDocumentIds=financeContext&&isReview?new Set(selectionRows.map(row=>row.id)):null;
  const reviewRows=reviewReady?(reviewQuery.data??[]).filter(row=>!financeDocumentIds||financeDocumentIds.has(row.id)):[];
  const reviewOwnerCopy=language==='EN'
    ?{missing:'No declared owner',only:'Only records without a declared owner',source:'Owner field in the accessible review queue',unknown:'Unavailable'}
    :{missing:'Sans responsable déclaré',only:'Uniquement les fiches sans responsable déclaré',source:'Champ Responsable de la file de revue accessible',unknown:'Indisponible'};
  const reviewRecordLabels=reviewRecordCopy[language==='EN'?'EN':'FR'];
  const reviewNavigationLabels=reviewNavigationCopy[language==='EN'?'EN':'FR'];
  const reviewScope=documentReviewQueueScope(reviewRows,workspace.ged_review_q,workspace.ged_review_status,workspace.ged_review_owner);
  const reviewFiltersActive=Boolean(workspace.ged_review_q||reviewScope.status||reviewScope.missingOwnerOnly);
  const resetReviewFilters=()=>setWorkspace(documentReviewScopeDefaults);
  const view=workspace.ged_layout==='table'?'table':'cards';
  const setView=(ged_layout:'cards'|'table')=>setWorkspace({ged_layout});
  const statusLabel=(row:DocumentToolsRow)=>config.agents?localizedStatus(row.status):documentCatalogueStatus(text(row.status),row.fileReferenced===true,locale);
  const catalogueTone=(row:DocumentToolsRow)=>config.agents?statusTone(row.status):documentCatalogueTone(text(row.status),row.fileReferenced===true);
  const {ged_q:search,ged_phase:phase,ged_format:format}=workspace;
  const moduleKey=financeContext?'':workspace.ged_module;
  const pulseReturnHref=!agents?readDocumentPulseReturn(orgId,searchParams,isReview):null;
  const pulseReturn=pulseReturnHref?{href:pulseReturnHref,label:isReview
    ?language==='EN'?'Back to P6ONE Pulse review':'Retour à la revue P6ONE Pulse'
    :detailCopy.backToPulse}:null;
  const financeContextCopy=getFinanceDocumentContextCopy(language==='EN'?'EN':'FR');
  const contextReturn=pulseReturn??(financeReturn?{href:`/${encodeURIComponent(orgId)}/finance`,label:financeContextCopy.back}:null);
  const pulseOrigin=()=>workspace.ged_origin==='pulse-search'&&!workspace.ged_pulse_q&&pulseReturnHref?{ged_pulse_q:search}:{};
  const setSearch=(ged_q:string)=>setWorkspace({...pulseOrigin(),ged_q});
  const searchNeedle=normalizeSearch(search);
  const setModuleKey=(ged_module:string)=>setWorkspace({ged_module});
  const setPhase=(ged_phase:string)=>setWorkspace({ged_phase});
  const setFormat=(ged_format:string)=>setWorkspace({ged_format});
  const [downloadFeedback,setDownloadFeedback]=useState<{scope:string;error:MasterDownloadError}|null>(null);
  const [externalMasterScope,setExternalMasterScope]=useState<string|null>(null);
  const [masterInspection,setMasterInspection]=useState<{scope:string;authorityCheckedAt:number;data:DocumentMasterMetadata}|null>(null);
  const [inspectingScope,setInspectingScope]=useState<string|null>(null);
  const [masterDownloadReceipt,setMasterDownloadReceipt]=useState<{scope:string;filename:string;size:number}|null>(null);
  const [reviewOpenError,setReviewOpenError]=useState('');
  const downloadRequest=useRef<{scope:string;controller:AbortController}|null>(null);
  const [downloadingScope,setDownloadingScope]=useState<string|null>(null);
  const returnFocus=useRef<{id:string}|null>(null);
  const catalogueScopeRef=useRef<HTMLDivElement>(null);
  const reviewScopeRef=useRef<HTMLDivElement>(null);
  const reviewTableRef=useRef<HTMLElement>(null);
  const [selectedAgent, setSelectedAgent] = useState<DocumentToolsRow | null>(null);
  const catalogueSelectionReady=documentCatalogueSelectionReady({
    catalogueSuccess:query.isSuccess,isFetching:query.isFetching,isPlaceholderData:query.isPlaceholderData,
    tenantLoading,tenantSwitching,tenantError:Boolean(tenantError),routeOrganization:orgId,activeOrganization:active,
  });
  const requestedDocumentValues=searchParams.getAll('ged_document');
  const requestedDocumentId=requestedDocumentValues.length===1?requestedDocumentValues[0].trim():'';
  const reviewSelectionLoading=reviewQuery.isFetching||query.isFetching||reviewQuery.isPending||query.isPending;
  const reviewSelectionPending=reviewTenantLoading||(reviewTenantReady&&reviewSelectionLoading);
  const reviewSelectionReady=reviewReady&&catalogueSelectionReady;
  const reviewSelected=reviewSelectionReady?documentReviewCatalogueRecord(requestedDocumentId,reviewRows,selectionRows):null;
  const reviewNavigation=reviewSelected?documentReviewQueueNavigation(reviewSelected.id,reviewScope.rows,reviewRows,selectionRows):null;
  const selected=agents ? catalogueReady?selectedAgent:null : isReview?reviewSelected:catalogueSelectionReady?selectionRows.find(row=>row.id===requestedDocumentId)??null:null;
  const pulseSourceId=selected&&!versionAddressPresent?normalizeDocumentIdentifier(selected.id):null;
  const pulseSourceQuery=selected?normalizedDocumentSearchQuery(text(selected.code)||text(selected.title)):null;
  const pulseSourceHref=!pulseReturnHref&&!agents&&catalogueFresh&&pulseSourceId&&pulseSourceQuery
    &&!tenantLoading&&!tenantSwitching&&!tenantError&&active&&(active.id===orgId||active.slug===orgId)&&allowedModules.includes('documents')
    ?documentPulseSearchHref(orgId,pulseSourceQuery,1,pulseSourceId):null;
  const canOpenVersionInPulse=mode==='library'&&!isReview&&catalogueSelectionReady&&Boolean(pulseSourceQuery)
    &&allowedModules.includes('documents');
  const qualityReturnHref=mode==='library'&&selected?.module_key==='quality'
    &&active&&(active.id===orgId||active.slug===orgId)&&allowedModules.includes('quality')
    ? readQualityEvidenceReturn(orgId,String(selected.id),searchParams) : null;
  const canCandidateQualityEvidence=mode==='library'&&!isReview&&catalogueSelectionReady&&selected?.module_key==='quality'
    &&Boolean(active&&(active.id===orgId||active.slug===orgId)&&allowedModules.includes('documents')&&allowedModules.includes('quality'));
  const commerceReturnCandidate=mode==='library'&&!isReview&&selected&&catalogueSelectionReady&&allowedModules.includes('commerce')&&allowedModules.includes('documents')
    ?commerceGeneratedCatalogueReturnHref(orgId,selected,searchParams):null;
  const commerceReturnQuery=useQuery({queryKey:['ged-costing-return',active?.id,commerceReturnCandidate],enabled:Boolean(commerceReturnCandidate),retry:false,staleTime:0,gcTime:0,
    queryFn:({signal})=>confirmCommerceGeneratedCatalogueReturn(orgId,commerceReturnCandidate??'',signal)});
  const commerceReturnHref=commerceReturnCandidate&&commerceReturnQuery.isSuccess&&!commerceReturnQuery.isFetching&&!commerceReturnQuery.isPlaceholderData
    ?commerceReturnQuery.data:null;
  const commerceReturn=commerceReturnHref&&<Link className={goldenSecondaryButtonClassName} href={commerceReturnHref} prefetch={false}>
    <ArrowLeft aria-hidden size={16}/>{commerceGeneratedDocumentsCopy(language).back}</Link>;
  const ptfReturnCandidate=mode==='library'&&!isReview&&selected&&catalogueSelectionReady&&allowedModules.includes('commerce')&&allowedModules.includes('documents')
    ?ptfCatalogueReturnHref(orgId,selected,searchParams):null;
  const ptfReturnQuery=useQuery({queryKey:['ged-ptf-return',active?.id,ptfReturnCandidate],enabled:Boolean(ptfReturnCandidate),retry:false,staleTime:0,gcTime:0,
    queryFn:({signal})=>confirmPtfCatalogueReturn(orgId,ptfReturnCandidate??'',signal)});
  const ptfReturnHref=ptfReturnCandidate&&ptfReturnQuery.isSuccess&&!ptfReturnQuery.isFetching&&!ptfReturnQuery.isPlaceholderData
    ?ptfReturnQuery.data:null;
  const ptfReturn=ptfReturnHref&&<Link className={goldenSecondaryButtonClassName} href={ptfReturnHref} prefetch={false}>
    <ArrowLeft aria-hidden size={16}/>{ptfDocumentCopy(language).back}</Link>;
  const selectedId=selected?.id;
  const selectedScope=selectedId&&(!versionAddressPresent||requestedVersion.id)
    ?JSON.stringify([orgId,selectedId,requestedVersion.id??'master']):null;
  const masterExportReady=exportAuthority.isSuccess&&!exportAuthority.isFetching&&!exportAuthority.isPlaceholderData&&exportAuthority.data===true;
  const exactVersionKey=['ged-private-version',active?.id,selectedId,requestedVersion.id] as const;
  const scopedVersion=useQuery({
   queryKey:exactVersionKey,
   enabled:Boolean(selectedId&&selectedScope&&requestedVersion.id&&catalogueSelectionReady&&exportAuthority.isSuccess&&exportAuthority.data===false),
   staleTime:0,gcTime:0,retry:false,
   queryFn:async({signal})=>{
    if(!selectedId||!requestedVersion.id)return false;
    const search=new URLSearchParams({documentId:String(selectedId),versionId:requestedVersion.id,metadata:'1'});
    const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/documents/download-reference?'+search.toString(),
     {cache:'no-store',credentials:'same-origin',signal});
    if(!response.ok)return false;
    const body=await response.json();
    const metadata=readDocumentMasterMetadata(body,String(selectedId));
    return body?.versionId===requestedVersion.id&&metadata?.kind==='private';
   },
  });
  const versionExportReady=masterExportReady||Boolean(selectedScope&&requestedVersion.id&&catalogueSelectionReady&&
   scopedVersion.isSuccess&&scopedVersion.isFetchedAfterMount&&!scopedVersion.isFetching&&!scopedVersion.isPlaceholderData&&scopedVersion.data===true);
  const downloading=Boolean(selectedScope&&downloadingScope===selectedScope);
  const inspecting=Boolean(selectedScope&&inspectingScope===selectedScope);
  const masterMetadata=masterExportReady&&masterInspection?.scope===selectedScope&&masterInspection.authorityCheckedAt===exportAuthority.dataUpdatedAt
   ?masterInspection.data:null;
  const downloadError=downloadFeedback&&downloadFeedback.scope===selectedScope?downloadFeedback.error:null;
  const abortMasterDownload=useCallback((scope:string|null)=>{
   const request=downloadRequest.current;
   if(request?.scope===scope)request.controller.abort();
  },[]);
  useLayoutEffect(()=>()=>{abortMasterDownload(selectedScope);},[selectedScope,masterExportReady,versionExportReady,abortMasterDownload]);
  function resetMasterDownload(){
   downloadRequest.current?.controller.abort();
   downloadRequest.current=null;
   setDownloadingScope(null);
   setDownloadFeedback(null);
   setMasterDownloadReceipt(null);
   setMasterInspection(null);
   setInspectingScope(null);
   setExternalMasterScope(null);
  }
  const clearVersionAddress=()=>{
   resetMasterDownload();
   setWorkspace(documentVersionScopeDefaults);
  };
  const reviewSelectionRequested=isReview&&requestedDocumentValues.length>0;
  const selectionState=agents||isReview?'none':catalogueReady&&requestedDocumentValues.length>1?'unavailable'
    :documentCatalogueSelectionState(requestedDocumentId,selectionRows,catalogueSelectionReady);
  function setSelected(row:DocumentToolsRow|null) {
   if(!row&&(tab==='pilotage'||tab==='review'))returnFocus.current={id:String(selectedId??requestedDocumentId)};
   resetMasterDownload();
   if(agents)setSelectedAgent(row);
   else setWorkspace({ged_document:row?String(row.id):"",ged_version:"",ged_compare_version:""});
  }
  const selectDocumentVersion=(ged_version:string)=>{
   resetMasterDownload();
   setWorkspace({ged_version,ged_compare_version:""});
  };
  const selectDocumentComparison=(ged_compare_version:string)=>{
   resetMasterDownload();
   setWorkspace({ged_compare_version});
  };
  const swapDocumentComparison=(ged_version:string,ged_compare_version:string)=>{
   resetMasterDownload();
   setWorkspace({ged_version,ged_compare_version});
  };
  async function downloadMaster(documentId:string,openExternal=false,verifiedVersionId?:string,action:'download'|'inspect'|'version'='download') {
    const verifiedVersionContext=!versionAddressPresent||Boolean(verifiedVersionId&&requestedVersion.id===verifiedVersionId);
    const exactVersion=action==='version'&&verifiedVersionId;
    if(!selectedScope||!verifiedVersionContext||String(selectedId)!==documentId||!(exactVersion?versionExportReady:masterExportReady)||downloading)return;
    if(downloadRequest.current&&!downloadRequest.current.controller.signal.aborted)return;
    const inspection=action==='inspect';
    if(inspection&&openExternal)return;
    const report=(error:MasterDownloadError)=>setDownloadFeedback({scope:selectedScope,error});
    const popup=openExternal?window.open('about:blank','_blank'):null;
    if(openExternal&&!popup){report('popup');return;}
    if(popup)popup.opener=null;
    let externalOpened=false;
    const controller=new AbortController();
    const closeCancelledPopup=()=>popup?.close();
    if(popup)controller.signal.addEventListener('abort',closeCancelledPopup,{once:true});
    const request={scope:selectedScope,controller};
    downloadRequest.current=request;
    setDownloadingScope(selectedScope);
    setDownloadFeedback(null);
    if(inspection){
     setMasterInspection(null);
     setInspectingScope(selectedScope);
    }else{
     setMasterDownloadReceipt(null);
     if(!openExternal)setExternalMasterScope(null);
    }
    try {
      const query=new URLSearchParams({documentId});
      if(exactVersion)query.set('versionId',exactVersion);
      if(inspection)query.set('metadata','1');
      const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/documents/download-reference?'+query.toString(),{
        cache:'no-store',credentials:'same-origin',signal:controller.signal,
      });
      if(controller.signal.aborted)return;
      if(!response.ok){
        const denial=response.status===403?await response.json().catch(()=>null):null;
        if(controller.signal.aborted)return;
        const storageDenied=denial?.code==='DOCUMENT_MASTER_STORAGE_DENIED';
        if(response.status===401){
         queryClient.setQueryData(authorityKey,false);
         queryClient.setQueryData(exactVersionKey,false);
        }else if(response.status===403){
         if(exactVersion)queryClient.setQueryData(exactVersionKey,false);
         else if(!storageDenied)queryClient.setQueryData(authorityKey,false);
        }
        if(response.status===401)queryClient.setQueryData(['document-read-authority',orgId],false);
        report(response.status===401?'auth':response.status===403?(storageDenied?'storageDenied':'denied'):response.status===404?'missing':'failed');
        return;
      }
      if(inspection){
       const metadata=readDocumentMasterMetadata(await response.json(),documentId);
       if(controller.signal.aborted)return;
       if(!metadata)throw Error('DOCUMENT_MASTER_METADATA_UNAVAILABLE');
       setMasterInspection({scope:selectedScope,authorityCheckedAt:exportAuthority.dataUpdatedAt,data:metadata});
       return;
      }
      if(response.headers.get('content-type')==='application/octet-stream'){
        const disposition=response.headers.get('content-disposition')??'';
        const filename=/^attachment; filename="([A-Za-z0-9][A-Za-z0-9._-]{0,127})"$/.exec(disposition)?.[1];
        if(!filename)throw Error('DOCUMENT_MASTER_REFERENCE_INVALID');
        const file=await response.blob();
        if(controller.signal.aborted)return;
        if(file.size===0){report('missing');return;}
        const url=URL.createObjectURL(file);
        const link=document.createElement('a');
        link.download=filename;
        link.href=url;
        link.click();
        setExternalMasterScope(null);
        setTimeout(()=>URL.revokeObjectURL(url),1000);
        setMasterDownloadReceipt({scope:selectedScope,filename,size:file.size});
        return;
      }
      if(exactVersion)throw Error('DOCUMENT_VERSION_FILE_UNAVAILABLE');
      const body=await response.json();
      if(controller.signal.aborted)return;
      if(typeof body?.href!=='string')throw Error('DOCUMENT_MASTER_REFERENCE_INVALID');
      const href=new URL(body.href);
      if(!['http:','https:'].includes(href.protocol)||href.username||href.password)throw Error('DOCUMENT_MASTER_REFERENCE_INVALID');
      if(href.origin!==window.location.origin){
        if(href.protocol!=='https:')throw Error('DOCUMENT_MASTER_REFERENCE_INVALID');
        if(popup&&!popup.closed){
          const link=popup.document.createElement('a');
          link.href=href.href;
          link.rel='noopener noreferrer';
          link.referrerPolicy='no-referrer';
          popup.document.body.append(link);
          link.click();
          externalOpened=true;
          setExternalMasterScope(null);
        }else setExternalMasterScope(selectedScope);
        return;
      }
      const link=document.createElement('a');
      link.download='';
      link.href=href.href;
      link.rel='noopener noreferrer';
      link.click();
      setExternalMasterScope(null);
    }catch{
      if(!controller.signal.aborted)report('failed');
    }finally{
      controller.signal.removeEventListener('abort',closeCancelledPopup);
      if(popup&&!externalOpened&&!popup.closed)popup.close();
      if(downloadRequest.current===request){
        downloadRequest.current=null;
        setDownloadingScope(null);
        setInspectingScope(null);
      }
    }
  }
  function renderMasterDownloadActions(label:string,verifiedVersionId?:string) {
    if(!selected?.fileReferenced)return null;
    return <div className="space-y-2">
      <P6Button variant="primary" disabled={!masterExportReady||downloading} disabledReason={detailCopy.disabled} onClick={()=>void downloadMaster(String(selected.id),false,verifiedVersionId)}><Download className="h-4 w-4" aria-hidden />{downloading&&!inspecting?detailCopy.checkingDownload:label}</P6Button>
      <P6Button variant="secondary" loading={inspecting} disabled={!masterExportReady||downloading} disabledReason={detailCopy.disabled}
        onClick={()=>void downloadMaster(String(selected.id),false,verifiedVersionId,'inspect')}>{metadataCopy.action}</P6Button>
      {masterMetadata&&<P6CoverageNotice title={metadataCopy.found}>
        {masterMetadata.kind==='reference'?metadataCopy.linked:<>
          <p>{metadataCopy.source}</p>
          <P6PropertyGrid columns={2} items={[
            {label:metadataCopy.size,value:masterMetadata.sizeBytes===null?metadataCopy.unavailable:formatCount(masterMetadata.sizeBytes)+' '+masterCopy.bytes},
            {label:metadataCopy.type,value:masterMetadata.contentType??metadataCopy.unavailable},
          ]}/>
        </>}
      </P6CoverageNotice>}
      {selectedScope&&externalMasterScope===selectedScope&&masterExportReady&&<P6Button disabled={downloading} onClick={()=>void downloadMaster(String(selected.id),true,verifiedVersionId)}>{masterCopy.openExternal}</P6Button>}
      {downloadError&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{masterCopy[downloadError]}</p>}
      {masterExportReady&&masterDownloadReceipt?.scope===selectedScope&&<p role="status" className="break-all text-sm text-slate-700 dark:text-slate-200">
        {masterCopy.started} · {masterDownloadReceipt.filename} · {formatCount(masterDownloadReceipt.size)} {masterCopy.bytes}
      </p>}
    </div>;
  }
  function openReviewRecord(row:DocumentReviewEntry) {
   if(reviewSelectionLoading){setReviewOpenError(reviewRecordLabels.waiting);return;}
   if(!reviewSelectionReady){setReviewOpenError(reviewRecordLabels.unavailable);return;}
   const document=documentReviewCatalogueRecord(row.id,reviewRows,selectionRows);
   if(!document){setReviewOpenError(reviewRecordLabels.missing);return;}
   setReviewOpenError('');
   setSelected(document);
  }
  async function refreshReviewSources(){
   if(!reviewTenantReady)return;
   setReviewOpenError('');
   await Promise.all([reviewQuery.refetch(),query.refetch()]);
  }
  const tableRef = useRef<HTMLElement | null>(null);
  useEffect(()=>{
   const restore=returnFocus.current;
   if(!restore||selectedId||requestedDocumentValues.length||(tab!=='pilotage'&&tab!=='review'))return;
   const frame=requestAnimationFrame(()=>{
    returnFocus.current=null;
    const catalogue=(isReview?reviewTableRef:tableRef).current;
    const matching=catalogue&&Array.from(catalogue.querySelectorAll<HTMLElement>('[data-ged-result]')).find(result=>result.dataset.gedResult===restore.id&&result.getClientRects().length>0);
    const searchInput=(isReview?reviewScopeRef:catalogueScopeRef).current?.querySelector<HTMLElement>('input[type="search"]');
    const target=matching?.closest<HTMLElement>('tr')??matching?.querySelector<HTMLElement>('button')??
      (searchInput?.getClientRects().length?searchInput:catalogue);
    target?.focus();
   });
   return ()=>cancelAnimationFrame(frame);
  },[isReview,requestedDocumentValues.length,selectedId,tab]);

  const columns = config.agents ? [
    { key: "code", label: copy.columns.assistants.code, value: (row: DocumentToolsRow) => row.code || "—" },
    { key: "name", label: copy.columns.assistants.name, value: (row: DocumentToolsRow) => row.name || "—" },
    { key: "domain", label: copy.columns.assistants.domain, value: (row: DocumentToolsRow) => localizedModule(row.domain) },
    { key: "trigger", label: copy.columns.assistants.trigger, value: (row: DocumentToolsRow) => copy.drawer.triggerValues[row.trigger_type as keyof typeof copy.drawer.triggerValues] || row.trigger_type || copy.drawer.triggerValues.manual },
    { key: "autonomy", label: copy.columns.assistants.autonomy, value: (row: DocumentToolsRow) => copy.drawer.autonomyValues[row.autonomy_level as keyof typeof copy.drawer.autonomyValues] || row.autonomy_level || copy.drawer.autonomyValues.assisted },
    { key: "status", label: copy.columns.assistants.status, value: (row: DocumentToolsRow) => statusLabel(row) },
    { key: "owner", label: copy.columns.assistants.owner, value: (row: DocumentToolsRow) => row.owner_name || copy.drawer.unassigned },
    { key: "successRate", label: copy.columns.assistants.successRate, value: (row: DocumentToolsRow) => formatAssistantMeasuredSuccessRate(row.success_rate_percent,row.last_run_at,language) },
    { key: "last_run_at", label: assistantLabels.lastRun, value: (row: DocumentToolsRow) => row.last_run_at ? formatP6DateTime(row.last_run_at,{locale}) : assistantLabels.lastRunMissing },
  ] : [
    { key: "code", label: copy.columns.documents.code, value: (row: DocumentToolsRow) => row.code || "—" },
    { key: "title", label: copy.columns.documents.title, value: (row: DocumentToolsRow) => row.title || "—" },
    { key: "module", label: copy.columns.documents.module, value: (row: DocumentToolsRow) => localizedModule(row.module_key) },
    { key: "phase", label: copy.columns.documents.phase, value: (row: DocumentToolsRow) => localizedPhase(row.phase) },
    { key: "category", label: copy.columns.documents.category, value: (row: DocumentToolsRow) => localizedCategory(row.category) },
    { key: "format", label: copy.columns.documents.format, value: (row: DocumentToolsRow) => text(row.file_format).toUpperCase() || "—" },
    { key: "version", label: copy.columns.documents.version, value: (row: DocumentToolsRow) => row.version || "—" },
    { key: "owner", label: copy.columns.documents.owner, value: (row: DocumentToolsRow) => row.owner_name || copy.drawer.unassigned },
    { key: "status", label: copy.columns.documents.status, value: (row: DocumentToolsRow) => statusLabel(row) },
    { key: "download", label: copy.columns.documents.download, value: (row: DocumentToolsRow) => row.fileReferenced ? (language==='EN'?'Yes':'Oui') : (language==='EN'?'No':'Non') },
  ];
  const valueFor = (row: DocumentToolsRow, column: (typeof columns)[number]) => text(column.value(row)) || "—";
  const columnFilters=readWorkspaceSelections(workspace.ged_columns,columns.map(column=>column.key));
  const updateColumnFilter=(key:string,values:string[])=>{
    const next={...columnFilters};
    if(values.length)next[key]=values;
    else delete next[key];
    setWorkspace({ged_columns:Object.keys(next).length?JSON.stringify(next):''});
  };
  const assistantFrom=/^\d{4}-\d{2}-\d{2}$/.test(assistantScope.ai_from)?assistantScope.ai_from:'';
  const assistantTo=/^\d{4}-\d{2}-\d{2}$/.test(assistantScope.ai_to)?assistantScope.ai_to:'';
  const filteredRows = selectionRows.filter((row) => {
    const haystack = normalizeSearch(columns.map(column=>valueFor(row,column)+' '+catalogueColumnFilterValue(row,column.key)).join(' '));
    return (!searchNeedle || haystack.includes(searchNeedle))
      && (!moduleKey || row.module_key === moduleKey || row.domain === moduleKey)
      && (!phase || row.phase === phase)
      && (!format || text(row.file_format).toUpperCase() === format)
      && (!agents || ((!assistantScope.ai_status||row.status===assistantScope.ai_status)
        && (!assistantScope.ai_trigger||row.trigger_type===assistantScope.ai_trigger)
        && (!(assistantFrom||assistantTo)||(Boolean(row.last_run_at)
          && (!assistantFrom||text(row.last_run_at).slice(0,10)>=assistantFrom)
          && (!assistantTo||text(row.last_run_at).slice(0,10)<=assistantTo)))))
      && columns.every(column=>matchesCatalogueColumnFilter(row,column.key,columnFilters[column.key]));
  });
  const modules = [...new Set(selectionRows.map((row) => text(row.module_key || row.domain)).filter(Boolean))].sort((a, b) => a.localeCompare(b, locale));
  const phases = [...new Set(selectionRows.map((row) => text(row.phase)).filter(Boolean))].sort((a, b) => a.localeCompare(b, locale));
  const formats = [...new Set(selectionRows.map((row) => text(row.file_format).toUpperCase()).filter(Boolean))].sort();
  const agentStatuses=[...new Set(selectionRows.map(row=>text(row.status)).filter(Boolean))].sort();
  const agentTriggers=[...new Set(selectionRows.map(row=>text(row.trigger_type)).filter(Boolean))].sort();
  const triggerLabel=(value:string)=>copy.drawer.triggerValues[value as keyof typeof copy.drawer.triggerValues]||value;
  const filtersActive = Boolean(search || moduleKey || phase || format || (agents&&(assistantScope.ai_status||assistantScope.ai_trigger||assistantFrom||assistantTo)) || Object.values(columnFilters).some(values=>values.length));
  const resetFilters = () => {
    setWorkspace({...pulseOrigin(),...documentCatalogueScopeDefaults,ged_columns:''});
    if(agents)setAssistantScope({ai_status:'',ai_trigger:'',ai_from:'',ai_to:''});
  };
  const exportColumns: ExportColumn<DocumentToolsRow>[] = columns.map((column) => ({ key: column.key, label: column.label, value: (row) => valueFor(row, column) }));
  const tableColumns:GoldenColumn<DocumentToolsRow>[] = columns.map(column=>{
    const filterOptions=new Map(selectionRows.map(row=>[catalogueColumnFilterValue(row,column.key),valueFor(row,column)]));
    const options=[...filterOptions].map(([value,label])=>({value,label})).sort((a,b)=>a.label.localeCompare(b.label,locale,{numeric:true}));
    const category=categoryReferences[column.key];
    return {
      ...column, badge:false, sticky:false, cellClassName:'break-words',
      headerAddon:<P6ColumnFilter label={column.label} filter={{kind:'status',options}} value={{values:columnFilters[column.key]}} onChange={filter=>updateColumnFilter(column.key,filter.values??[])}/>,
      ...(column.key==='code'?{render:(row:DocumentToolsRow)=><span data-ged-result={String(row.id)}>{agents ? valueFor(row,column) : <PrimaryLabelCell value={valueFor(row,column)}/>}</span>}:column.key==='status'?{render:(row:DocumentToolsRow)=><HrStatusBadge status={catalogueTone(row)} label={statusLabel(row)}/>}:category?{
        render:(row:DocumentToolsRow)=>categoryBadge(valueFor(row,column),catalogueColumnFilterValue(row,column.key),category),
      }:{}),
    };
  });
  const inCatalogueCoverage = (row: DocumentToolsRow) => config.agents ? row.status === "active" : Boolean(row.fileReferenced);
  const catalogueCoverage = filteredRows.filter(inCatalogueCoverage).length;
  const catalogueCoverageLabel = config.agents ? copy.kpis.assistants.active : copy.kpis.documents.files;
  const agentErrors = config.agents ? filteredRows.filter(row => row.status === "error").length : 0;
  const mandatory = filteredRows.filter((row) => Boolean(row.is_mandatory)).length;
  const aiReady = filteredRows.filter((row) => config.agents ? ["supervised","automatic"].includes(row.autonomy_level??"") : Boolean(row.ai_generation_supported)).length;
  const measuredAssistants=config.agents?filteredRows.filter(row=>measuredAssistantSuccessRate(row.success_rate_percent,row.last_run_at)!==null).length:0;
  const analysisData = (() => {
    const map = new Map<string, { name: string; total: number; available: number }>();
    filteredRows.forEach((row) => {
      const key = text(row.module_key || row.domain || "Transverse");
      const current = map.get(key) || { name: localizedModule(key), total: 0, available: 0 };
      current.total += 1;
      if (inCatalogueCoverage(row)) current.available += 1;
      map.set(key, current);
    });
    return [...map.values()].sort((a, b) => b.total - a.total);
  })();

  return <P6ExportPolicyProvider value={{allowed:exportAuthority.data===true,authorize,copy:{allowed:readAuthority.data===true,authorize:authorizeCopy}}}><P6PageShell className="onepilot-business-page" composition={{
    form: !agents&&active&&(active.id===orgId||active.slug===orgId)&&!tenantLoading&&!tenantSwitching&&!tenantError&&
      amendmentVersion&&dismissedAmendment!==amendmentVersion&&
      <HrContractAmendmentReview key={active.id+':'+amendmentVersion} organizationId={active.id}
        versionId={amendmentVersion} onClose={()=>setDismissedAmendment(amendmentVersion)}/>,
    navigation: agents&&<nav aria-label={assistantLabels.navigation}><P6WorkflowSelector label={assistantLabels.navigation} value={assistantArea} presentation="segmented" items={[
      {key:'pulse',label:assistantLabels.pulse},{key:'agents',label:config.title},{key:'usage',label:assistantLabels.usage},{key:'providers',label:assistantLabels.providers},
    ]} onChange={ai_area=>{setSelectedAgent(null);setAssistantScope({ai_area});}}/></nav>,
    header: <P6PageHeader title={agents?'P6ONE AI':config.title} description={agents?assistantLabels.description:config.subtitle} helpAction={<PageHelp title={agents?'P6ONE AI':config.title} content={config.help}/>}
      primaryAction={agents&&assistantArea!=='pulse'&&<P6Button variant="primary" onClick={()=>{setSelectedAgent(null);setAssistantScope({ai_area:'pulse'});}}>{assistantLabels.openPulse}</P6Button>}
      actions={contextReturn&&<Link className={goldenSecondaryButtonClassName} href={contextReturn.href}>{contextReturn.label}</Link>}/>,
    kpis: isReview ? (reviewReady&&<P6KpiGrid>
      <P6KpiCard icon={FileText} label={reviewCopy.queueTotal} value={formatCount(reviewScope.rows.length)} description={reviewCopy.scopeDescription} accent="indigo"/>
      <P6KpiCard icon={ShieldCheck} label={reviewCopy.inReview} value={formatCount(reviewScope.inReview)} description={reviewCopy.inReviewDescription} accent="sky"/>
      <P6KpiCard icon={FolderKanban} label={reviewCopy.pending} value={formatCount(reviewScope.pending)} description={reviewCopy.pendingDescription} accent="amber"/>
      <P6KpiCard icon={UserRound} label={reviewOwnerCopy.missing} value={reviewScope.withoutOwner===null?reviewOwnerCopy.unknown:formatCount(reviewScope.withoutOwner)} description={reviewOwnerCopy.source} tone={reviewScope.withoutOwner?'warning':'neutral'}/>
    </P6KpiGrid>) : catalogueReady && <P6KpiGrid>
      <P6KpiCard icon={FolderKanban} label={config.agents?copy.kpis.assistants.referenced:copy.kpis.documents.referenced} value={formatCount(filteredRows.length)} description={config.agents?copy.kpis.assistants.filteredScope:copy.kpis.documents.filteredScope} accent="indigo"/>
      <P6KpiCard icon={CheckCircle2} label={catalogueCoverageLabel} value={formatCount(catalogueCoverage)} description={config.agents?copy.kpis.assistants.catalogueStatus:copy.kpis.documents.fileReference} accent="emerald"/>
      {config.agents
        ?<P6KpiCard icon={ShieldCheck} label={copy.kpis.assistants.measured} value={formatCount(measuredAssistants)} description={copy.kpis.assistants.measuredDescription} accent="sky"/>
        :<P6KpiCard icon={ShieldCheck} label={copy.kpis.documents.mandatory} value={formatCount(mandatory)} description={copy.kpis.documents.expectedControls} accent="amber"/>}
      {agents
        ?<P6KpiCard icon={Sparkles} label={assistantLabels.availability} value={assistantLabels.unavailable} tone="neutral"/>
        :<P6KpiCard icon={Sparkles} label={copy.kpis.documents.aiCompatible} value={formatCount(aiReady)} description={copy.kpis.documents.declaredCompatibility} accent="sky"/>}
    </P6KpiGrid>,
    scope: isReview ? (reviewReady&&<div ref={reviewScopeRef}>
      <P6FilterBar search={workspace.ged_review_q} onSearch={ged_review_q=>setWorkspace({ged_review_q})}
        resultCount={reviewScope.rows.length} totalCount={reviewRows.length} active={reviewFiltersActive} onReset={resetReviewFilters}>
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
          <span className="mb-1 block">{reviewCopy.status}</span>
          <select value={reviewScope.status} onChange={event=>setWorkspace({ged_review_status:event.target.value})} className={hrSelectClassName+' w-full'}>
            <option value="">{reviewCopy.allStatuses}</option>
            <option value="review">{localizedStatus('review')}</option>
            <option value="pending">{localizedStatus('pending')}</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
          <input type="checkbox" checked={reviewScope.missingOwnerOnly} onChange={event=>setWorkspace({ged_review_owner:event.target.checked?'missing':''})}/>
          {reviewOwnerCopy.only}
        </label>
      </P6FilterBar>
    </div>) : catalogueReady && (!agents||assistantRegister) && <div ref={catalogueScopeRef}><P6FilterBar search={search} onSearch={setSearch} resultCount={filteredRows.length} totalCount={selectionRows.length} active={filtersActive} onReset={resetFilters}>
      {!financeContext&&<label className="block text-xs font-medium text-slate-700 dark:text-slate-200"><span className="mb-1 block">{copy.filters.module}</span><select aria-label={copy.filters.module} value={moduleKey} onChange={event=>setModuleKey(event.target.value)} className={`${hrSelectClassName} w-full`}><option value="">{copy.filters.allModules}</option>{modules.map(item=><option key={item} value={item}>{localizedModule(item)}</option>)}</select></label>}
      {!config.agents&&<label className="block text-xs font-medium text-slate-700 dark:text-slate-200"><span className="mb-1 block">{copy.filters.phase}</span><select aria-label={copy.filters.phase} value={phase} onChange={event=>setPhase(event.target.value)} className={`${hrSelectClassName} w-full`}><option value="">{copy.filters.allPhases}</option>{phases.map(item=><option key={item} value={item}>{localizedPhase(item)}</option>)}</select></label>}
      {assistantRegister&&<><label className="block text-xs font-medium text-slate-700 dark:text-slate-200"><span className="mb-1 block">{assistantLabels.status}</span>
        <select value={assistantScope.ai_status} onChange={event=>setAssistantScope({ai_status:event.target.value})} className={hrSelectClassName+' w-full'}>
          <option value="">{assistantLabels.allStatuses}</option>{agentStatuses.map(value=><option key={value} value={value}>{localizedStatus(value)}</option>)}
        </select></label>
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-200"><span className="mb-1 block">{assistantLabels.trigger}</span>
        <select value={assistantScope.ai_trigger} onChange={event=>setAssistantScope({ai_trigger:event.target.value})} className={hrSelectClassName+' w-full'}>
          <option value="">{assistantLabels.allTriggers}</option>{agentTriggers.map(value=><option key={value} value={value}>{triggerLabel(value)}</option>)}
        </select></label>
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-200"><span className="mb-1 block">{assistantLabels.from}</span>
          <input type="date" value={assistantFrom} max={assistantTo||undefined} onChange={event=>setAssistantScope({ai_from:event.target.value})} className={hrSelectClassName+' w-full'}/></label>
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-200"><span className="mb-1 block">{assistantLabels.to}</span>
          <input type="date" value={assistantTo} min={assistantFrom||undefined} onChange={event=>setAssistantScope({ai_to:event.target.value})} className={hrSelectClassName+' w-full'}/></label>
      </>}
      {!config.agents&&<label className="block text-xs font-medium text-slate-700 dark:text-slate-200"><span className="mb-1 block">{copy.filters.format}</span><select aria-label={copy.filters.format} value={format} onChange={event=>setFormat(event.target.value)} className={`${hrSelectClassName} w-full`}><option value="">{copy.filters.allFormats}</option>{formats.map(item=><option key={item} value={item}>{item}</option>)}</select></label>}
    </P6FilterBar></div>,
    selector: (!agents||assistantRegister)&&(catalogueReady||supportsReview) && <P6WorkflowSelector<Tab> label={agents?undefined:copy.navigation.documentSelector} value={tab} onChange={ged_view=>{setReviewOpenError('');setWorkspace({ged_view});}} items={[{key:'pilotage',label:copy.navigation.tabs.pilotage},...(supportsReview?[{key:'review' as const,label:language==='EN'?'Review':'Revue'}]:[]),{key:'analyses',label:copy.navigation.tabs.analyses},{key:'alerts',label:copy.navigation.tabs.alerts}]}/>,
  }}>
    {agents&&assistantArea==='pulse'&&<>
      <P6PulseChat key={orgId} orgId={orgId}/>
      <P6Accordion title={assistantLabels.sources} defaultOpen={[...searchParams.keys()].some(key=>key.startsWith('assistant_'))}>
        <P6AssistantPreparation key={orgId} orgId={orgId}/>
      </P6Accordion>
    </>}
    {agents&&assistantArea==='providers'&&<P6AiProviders key={orgId} orgId={orgId}/>}
    {agents&&assistantArea==='usage'&&<P6ChartGrid>
      <P6CoverageNotice title={assistantLabels.usageTitle}>{assistantLabels.execution}</P6CoverageNotice>
      <P6CoverageNotice title={assistantLabels.history}>{assistantLabels.historyDescription}</P6CoverageNotice>
      {catalogueReady&&<HrSectionCard icon={ShieldCheck} title={assistantLabels.recordedRuns} description="">
        {filteredRows.some(row=>row.last_run_at)?<ul className="divide-y divide-slate-200 dark:divide-slate-700">
          {filteredRows.filter(row=>row.last_run_at).map(row=><li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span>{row.name||row.code||copy.states.missingTitle}</span>
            <time dateTime={row.last_run_at??undefined}>{formatP6DateTime(row.last_run_at,{locale})}</time>
          </li>)}
        </ul>:<p className="text-sm">{assistantLabels.lastRunMissing}</p>}
      </HrSectionCard>}
    </P6ChartGrid>}
    {(!agents||assistantRegister)&&!catalogueReady&&!isReview&&<P6EmptyState title={query.isPending?copy.states.loadingRegister:copy.states.unavailableRegister} description={query.isPending?copy.states.loadingDescription:copy.states.unavailableDescription} action={!query.isPending&&<P6Button onClick={()=>void query.refetch()}>{copy.actions.retry}</P6Button>}/>}
    {(!agents||assistantRegister)&&(catalogueReady||isReview)&&<>
    {financeContext&&<P6CoverageNotice title={financeContextCopy.title} action={<Link className={goldenSecondaryButtonClassName} href={unscopedDocumentLibraryHref(orgId)} prefetch={false}>{financeContextCopy.library}</Link>}>{financeContextCopy.description}</P6CoverageNotice>}
    {selectionState==='unavailable'&&<P6CoverageNotice title={detailCopy.requestedUnavailable} tone="warning" action={<P6Button variant="secondary" onClick={()=>setSelected(null)}>{isReview?reviewCopy.back:detailCopy.clearRequested}</P6Button>}>{detailCopy.requestedUnavailableDescription}</P6CoverageNotice>}
    {!agents&&catalogueReady&&selectionState==='loading'&&requestedDocumentValues.length===1&&<p role="status" className="text-sm">{detailCopy.requestedChecking}</p>}
    {reviewSelectionRequested&&!selected&&(requestedDocumentValues.length===1&&reviewSelectionPending
      ?<p role="status" className="text-sm">{reviewRecordLabels.waiting}</p>
      :<P6CoverageNotice title={detailCopy.requestedUnavailable} tone="warning" action={<>
        <P6Button variant="secondary" onClick={()=>setSelected(null)}>{reviewCopy.back}</P6Button>
        {requestedDocumentValues.length===1&&reviewTenantReady&&<P6Button variant="ghost" onClick={()=>void refreshReviewSources()}>{reviewCopy.refreshSources}</P6Button>}
      </>}>{requestedDocumentValues.length!==1?detailCopy.requestedUnavailableDescription:reviewSelectionReady?reviewRecordLabels.missing:reviewRecordLabels.unavailable}</P6CoverageNotice>)}
    {!agents&&catalogueReady&&selectionState==='none'&&versionAddressPresent&&(!isReview||!reviewSelectionRequested)&&<P6CoverageNotice title={versionRecoveryCopy.orphan} tone="warning" action={<P6Button onClick={clearVersionAddress}>{versionRecoveryCopy.clearAddress}</P6Button>}>{versionRecoveryCopy.orphanDescription}</P6CoverageNotice>}

    {tab === "pilotage" && <section ref={tableRef} tabIndex={-1} aria-label={config.title} className="min-w-0"><HrSectionCard icon={config.agents ? Bot : FileText} title={config.title} description="" right={<div className="flex min-w-0 flex-wrap items-center gap-2"><ProjectVisualActions canCopy={filteredRows.length>0} targetRef={tableRef} fileName={`onepilot_${mode}`} label={config.title} betweenActions={<DataExportMenu data={filteredRows} columns={exportColumns} fileName={`onepilot_${mode}`} sheetName={config.title} disabled={!filteredRows.length}/>}/><P6ViewSwitcher value={view} onChange={setView} items={[{key:'table',label:copy.navigation.layouts.table},{key:'cards',label:copy.navigation.layouts.cards}]}/></div>}>
      {!filteredRows.length ? <P6EmptyState title={registerEmpty.title} description={registerEmpty.description}/>
      : view==="cards" ? <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredRows.map(row=><div key={row.id} data-ged-result={String(row.id)} className="min-w-0 [overflow-wrap:anywhere]">
          <P6EntityCard
            title={row.title||row.name||copy.states.missingTitle} reference={row.code??undefined}
            description={row.description||copy.states.missingDescription} onView={()=>setSelected(row)}
            badges={<><HrStatusBadge status={catalogueTone(row)} label={statusLabel(row)}/>
              {config.agents?categoryBadge(localizedModule(row.domain),catalogueColumnFilterValue(row,'domain'),'business_domain')
                : <>{categoryBadge(localizedCategory(row.category),catalogueColumnFilterValue(row,'category'),'document_category')}
                  {text(row.file_format)&&<P6SemanticBadge label={text(row.file_format).toUpperCase()} category="document_format" categoryValue={text(row.file_format).toLowerCase()}/>}</>}
            </>}
          />
        </div>)}
      </div> : <GoldenTable
        label={config.title} rows={filteredRows} columns={tableColumns} onSelect={setSelected}
        selectedId={selected?.id} minWidthClassName="min-w-[920px]"
        actions={row => <P6ActionMenu label={row.title || row.name || row.code || config.title} onView={() => setSelected(row)}/>}
      />}
    </HrSectionCard></section>}
    {isReview && <section ref={reviewTableRef} tabIndex={-1} aria-label={reviewCopy.title} className="min-w-0">
    <HrSectionCard icon={ShieldCheck} title={reviewCopy.title} description={reviewCopy.description}>
      {reviewTenantLoading ? <P6EmptyState title={reviewCopy.loading} description={reviewCopy.loadingDescription}/>
        : !reviewTenantReady ? <P6EmptyState title={reviewCopy.unavailable} description={reviewTenantMatches&&!allowedModules.includes('documents')?reviewCopy.forbidden:reviewCopy.unavailableDescription}/>
        : reviewQuery.isPending||reviewQuery.isFetching||reviewQuery.isPlaceholderData||(financeContext&&(query.isPending||query.isFetching||query.isPlaceholderData)) ? <P6EmptyState title={reviewCopy.loading} description={reviewCopy.loadingDescription}/>
        : reviewQuery.isError ? <P6EmptyState title={reviewCopy.unavailable} description={reviewQuery.error instanceof DocumentReviewQueueError&&reviewQuery.error.status===401?reviewCopy.unauthorized:reviewQuery.error instanceof DocumentReviewQueueError&&reviewQuery.error.status===403?reviewCopy.forbidden:reviewCopy.unavailableDescription} action={<P6Button onClick={()=>void reviewQuery.refetch()}>{copy.actions.retry}</P6Button>}/>
        : financeContext&&!catalogueFresh ? <P6EmptyState title={reviewCopy.unavailable} description={reviewCopy.unavailableDescription} action={<P6Button onClick={()=>void refreshReviewSources()}>{reviewCopy.refreshSources}</P6Button>}/>
        : !reviewRows.length ? <P6EmptyState title={reviewCopy.empty} description={reviewCopy.emptyDescription}/>
        : !reviewScope.rows.length ? <P6EmptyState title={reviewCopy.filteredEmpty} description={reviewCopy.filteredDescription}
            action={<P6Button onClick={resetReviewFilters}>{copy.filters.reset}</P6Button>}/>
        : <>
          <div className="grid min-w-0 gap-3 [overflow-wrap:anywhere] md:hidden">
            {reviewScope.rows.map(row=><div key={row.id} data-ged-result={row.id} className="min-w-0">
              <P6EntityCard title={row.title} reference={row.code} onView={()=>openReviewRecord(row)}
                badges={<><HrStatusBadge status={statusTone(row.status)} label={localizedStatus(row.status)}/>{row.ownerDeclared===false&&<HrStatusBadge status="warning" label={reviewOwnerCopy.missing}/>}</>}/>
            </div>)}
          </div>
          <div className="hidden min-w-0 md:block">
            <P6DataTable contextKey="ged-review" selectablePageSize label={reviewCopy.title} rows={reviewScope.rows}
              minWidthClassName="min-w-[600px]" onSelect={openReviewRecord} selectedId={selectedId}
              canCopy={false} canExport={false} stickyFirst={false}
              searchControl={{value:workspace.ged_review_q,onChange:ged_review_q=>setWorkspace({ged_review_q}),rowsAlreadyFiltered:true}}
              columns={[
                {key:'code',label:reviewCopy.reference,value:row=>row.code,render:row=><span data-ged-result={row.id}><PrimaryLabelCell value={row.code}/></span>},
                {key:'title',label:reviewCopy.document,value:row=>row.title,cellClassName:'break-words'},
                {key:'status',label:reviewCopy.status,value:row=>localizedStatus(row.status),render:row=><div className="flex flex-wrap gap-1"><HrStatusBadge status={statusTone(row.status)} label={localizedStatus(row.status)}/>{row.ownerDeclared===false&&<HrStatusBadge status="warning" label={reviewOwnerCopy.missing}/>}</div>},
              ]}
              actions={row=><P6Button variant="ghost" onClick={()=>openReviewRecord(row)}>{reviewCopy.open}</P6Button>}
            />
          </div>
        </>}
      {reviewTenantReady&&reviewOpenError&&<div className="mt-3 space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"><p role="alert">{reviewOpenError}</p><P6Button variant="secondary" onClick={()=>void refreshReviewSources()}>{reviewCopy.refreshSources}</P6Button></div>}
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{reviewCopy.notice}</p>
    </HrSectionCard></section>}
    {tab === "analyses" && <P6ChartGrid>
      <HrChartCard title={config.agents ? copy.analysis.assistantsTitle : copy.analysis.documentsTitle}
        description={config.agents ? copy.analysis.assistantsDescription : copy.analysis.documentsDescription}
        exportConfig={{type:"bar",data:analysisData,nameKey:"name",series:[{key:"total",label:copy.analysis.referencedSeries,color:"#818cf8"},{key:"available",label:config.agents?copy.analysis.assistantsCoverageSeries:copy.analysis.documentsCoverageSeries,color:"#34d399"}]}}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={analysisData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" tick={{fontSize:10}} interval={0} />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Legend />
            <Bar dataKey="total" name={copy.analysis.referencedSeries} fill="#818cf8" radius={[5,5,0,0]} />
            <Bar dataKey="available" name={catalogueCoverageLabel} fill="#34d399" radius={[5,5,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </HrChartCard>
      <HrSectionCard icon={Sparkles} title={copy.analysis.scopeTitle} description={config.agents ? copy.analysis.assistantsScopeDescription : copy.analysis.documentsScopeDescription}>
        <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
          <p>{config.agents?copy.analysis.assistantCoverage(catalogueCoverage,filteredRows.length):copy.analysis.documentCoverage(catalogueCoverage,filteredRows.length)}</p>
          {config.agents
            ? <p>{copy.analysis.autonomySummary(aiReady)}</p>
            : <><p>{copy.analysis.mandatorySummary(mandatory)}</p><p>{copy.analysis.aiCompatibilitySummary(aiReady)}</p></>}
        </div>
      </HrSectionCard>
    </P6ChartGrid>}
    {tab === "alerts" && <GoldenAlertsShell>
      {config.agents ? <>
        <GoldenBlock icon={Bot} semantic="alert-summary" title={copy.alerts.assistants.inactive} counter={filteredRows.length-catalogueCoverage}>
          <p>{copy.alerts.assistants.inactiveDescription}</p>
        </GoldenBlock>
        <GoldenBlock icon={ShieldCheck} semantic="alert" title={copy.alerts.assistants.errors} counter={agentErrors}>
          <p>{copy.alerts.assistants.errorsDescription}</p>
        </GoldenBlock>
        <GoldenBlock icon={Sparkles} semantic="recommendation" title={copy.alerts.assistants.supervision}>
          <p>{copy.alerts.assistants.supervisionDescription}</p>
        </GoldenBlock>
      </> : <>
        <GoldenBlock icon={FileText} semantic="alert-summary" title={copy.alerts.documents.missingFiles} counter={filteredRows.length-catalogueCoverage}>
          <p>{copy.alerts.documents.missingFilesDescription}</p>
        </GoldenBlock>
        <GoldenBlock icon={ShieldCheck} semantic="alert" title={copy.alerts.documents.mandatory} counter={mandatory}>
          <p>{copy.alerts.documents.mandatoryDescription}</p>
        </GoldenBlock>
        <GoldenBlock icon={Sparkles} semantic="recommendation" title={copy.alerts.documents.masterReference}>
          <p>{copy.alerts.documents.masterReferenceDescription}</p>
        </GoldenBlock>
      </>}
    </GoldenAlertsShell>}
    {selected && <P6Drawer title={selected.title || selected.name || selected.code || copy.states.missingTitle} subtitle={selected.code??undefined} size="large" expandable onClose={()=>setSelected(null)}><div className="min-w-0 space-y-5 [overflow-wrap:anywhere]"><p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{selected.description || copy.states.missingDescription}</p><P6PropertyGrid columns={2} items={[
 {label:copy.drawer.module,value:localizedModule(selected.module_key||selected.domain)},
 {label:config.agents?copy.drawer.autonomy:copy.drawer.phase,value:config.agents?copy.drawer.autonomyValues[text(selected.autonomy_level) as keyof typeof copy.drawer.autonomyValues]||copy.drawer.unknownFeminine:localizedPhase(selected.phase)},
 {label:config.agents?copy.drawer.trigger:copy.drawer.catalogueVersion,value:config.agents?copy.drawer.triggerValues[text(selected.trigger_type) as keyof typeof copy.drawer.triggerValues]||copy.drawer.unknownMasculine:selected.version||'—'},
 {label:copy.drawer.catalogueStatus,value:<HrStatusBadge status={catalogueTone(selected)} label={statusLabel(selected)}/>},
 ...(config.agents?[
  {label:copy.columns.assistants.owner,value:selected.owner_name||copy.drawer.unassigned},
  {label:copy.columns.assistants.successRate,value:formatAssistantMeasuredSuccessRate(selected.success_rate_percent,selected.last_run_at,language)},
  {label:assistantLabels.lastRun,value:selected.last_run_at?formatP6DateTime(selected.last_run_at,{locale}):assistantLabels.lastRunMissing},
 ]:[
  {label:copy.drawer.owner,value:selected.owner_name||copy.drawer.unassigned},
  {label:copy.drawer.sourceReference,value:selected.code||copy.drawer.unknownFeminine},
  {label:copy.columns.documents.category,value:localizedCategory(selected.category)},
  {label:copy.drawer.format,value:text(selected.file_format).toUpperCase()||copy.drawer.unknownMasculine},
  {label:detailCopy.physicalFile,value:selected.fileReferenced?detailCopy.referenced:detailCopy.notReferenced},
  {label:detailCopy.publication,value:text(selected.status).toLowerCase()==='published'?detailCopy.published:detailCopy.notPublished},
  {label:detailCopy.downloadRight,value:exportAuthority.isPending||exportAuthority.isFetching?detailCopy.checking:exportAuthority.isError?masterCopy.authorityUnavailable:masterExportReady?detailCopy.allowed:detailCopy.denied},
 ]),
 ]}/>{!config.agents&&<div className="flex flex-wrap gap-2"><P6Button variant="secondary" onClick={()=>setSelected(null)}>{backToList}</P6Button>{qualityReturnHref&&<Link className={goldenSecondaryButtonClassName} href={qualityReturnHref} prefetch={false}><ArrowLeft aria-hidden size={16}/>{copy.actions.backToQualityEvidence}</Link>}{commerceReturn}{ptfReturn}{contextReturn&&(!versionAddressPresent||!pulseReturn)&&<Link className={goldenSecondaryButtonClassName} href={contextReturn.href}>{contextReturn.label}</Link>}{pulseSourceHref&&<Link className={goldenSecondaryButtonClassName} href={pulseSourceHref} prefetch={false}><Bot aria-hidden size={16}/>{detailCopy.openInPulse}</Link>}</div>}
 {isReview&&<nav aria-label={reviewNavigationLabels.title} className="space-y-2">
  {reviewNavigation?<><p role="status" className="text-sm">{reviewNavigationLabels.position(formatCount(reviewNavigation.position),formatCount(reviewNavigation.total))}</p>
   <div className="flex flex-wrap gap-2">
    <P6Button disabled={!reviewNavigation.previous} onClick={()=>{if(reviewNavigation.previous)openReviewRecord(reviewNavigation.previous);}}>{reviewNavigationLabels.previous}</P6Button>
    <P6Button disabled={!reviewNavigation.next} onClick={()=>{if(reviewNavigation.next)openReviewRecord(reviewNavigation.next);}}>{reviewNavigationLabels.next}</P6Button>
   </div></>:<p role="status" className="text-sm">{reviewNavigationLabels.unavailable}</p>}
 </nav>}
 {mode==='sharing'&&!isReview&&catalogueSelectionReady&&!versionAddressPresent&&<DocumentRecordShareAction orgId={orgId} documentId={String(selected.id)}/>}
{config.agents ? <P6EmptyState title={copy.states.conversationUnavailable} description={copy.states.conversationUnavailableDescription}/> : <>{requestedVersion.ambiguous&&<P6CoverageNotice title={detailCopy.versionAmbiguous} tone="warning" action={<P6Button onClick={clearVersionAddress}>{detailCopy.clearVersion}</P6Button>}>{detailCopy.versionAmbiguousDescription}</P6CoverageNotice>}{invalidVersion&&<P6CoverageNotice title={versionLinkCopy.invalid} tone="warning" action={<P6Button onClick={clearVersionAddress}>{detailCopy.clearVersion}</P6Button>}>{versionLinkCopy.invalidDescription}</P6CoverageNotice>}<P6DocumentVersionHistory orgId={orgId} documentId={String(selected.id)} declaredVersion={text(selected.status).toLowerCase()==='published'?text(selected.version):null} selectedVersionId={requestedVersion.id} onSelectVersion={selectDocumentVersion} onClearVersion={clearVersionAddress} comparisonVersionId={comparisonVersion.id} invalidComparison={comparisonVersion.ambiguous||("invalid" in comparisonVersion&&comparisonVersion.invalid)} onSelectComparison={selectDocumentComparison} onSwapComparison={swapDocumentComparison}
 renderVerifiedSelection={version=>{
   const searchLink=canOpenVersionInPulse?documentPulseVersionSearchLink(pulseReturnHref,searchParams,String(selected.id),version.id):null;
   const pulseHref=canOpenVersionInPulse&&pulseSourceQuery?(searchLink?.href??documentVersionPulseHref(orgId,pulseSourceQuery,String(selected.id),version.id)):null;
   const reviewVersionHref=isReview&&reviewSelectionReady&&selected.id===reviewSelected?.id
    ?documentReviewVersionPulseHref(orgId,selected.id,version.id,{query:workspace.ged_review_q,status:reviewScope.status,owner:workspace.ged_review_owner}):null;
   const versionCopy=documentVersionPulseCopy(language);
   const pulseAction=reviewVersionHref?<Link className={goldenSecondaryButtonClassName} href={reviewVersionHref} prefetch={false}><Bot aria-hidden size={16}/>{versionCopy.reviewOpen}</Link>
    :pulseHref?<Link className={goldenSecondaryButtonClassName} href={pulseHref} prefetch={false}><Bot aria-hidden size={16}/>{searchLink?.resume?versionCopy.resume:versionCopy.open}</Link>:null;
   const qualityCandidateHref=canCandidateQualityEvidence?documentQualityEvidenceCandidateHref(orgId,String(selected.id),version.id):null;
   const qualityCandidateAction=qualityCandidateHref?<Link className={goldenSecondaryButtonClassName} href={qualityCandidateHref} prefetch={false}><ShieldCheck aria-hidden size={16}/>{language==='EN'?'Review this version as Quality evidence':'Examiner cette version comme preuve Qualité'}</Link>:null;
   const versionMaster=renderMasterDownloadActions(versionRecoveryCopy.downloadMaster,version.id);
   const masterAction=versionMaster&&selectedScope?<VerifiedVersionMasterActions scope={selectedScope} onLeave={abortMasterDownload}>{versionMaster}</VerifiedVersionMasterActions>:null;
   const versionFile=version.privateFileReferenced&&selectedScope?<VerifiedVersionMasterActions scope={selectedScope} onLeave={abortMasterDownload}>
    <P6Button variant="primary" disabled={!versionExportReady||downloading} disabledReason={detailCopy.disabled} onClick={()=>void downloadMaster(String(selected.id),false,version.id,'version')}>
     <Download className="h-4 w-4" aria-hidden />{language==='EN'?'Download this version':'Télécharger cette version'}
    </P6Button>
    {!versionMaster&&downloadError&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{masterCopy[downloadError]}</p>}
    {!versionMaster&&masterDownloadReceipt?.scope===selectedScope&&<p role="status" className="break-all text-sm">{masterCopy.started} · {masterDownloadReceipt.filename}</p>}
   </VerifiedVersionMasterActions>:null;
   const shareAction=mode==='sharing'&&!isReview&&catalogueSelectionReady
    ?<DocumentRecordShareAction orgId={orgId} documentId={String(selected.id)} versionId={version.id}/>:null;
   return pulseAction||qualityCandidateAction||masterAction||versionFile||shareAction?<div className="flex flex-wrap items-start gap-2">{pulseAction}{qualityCandidateAction}{versionFile}{masterAction}{shareAction}</div>:null;
 }} verifiedSelectionNotice={<P6CoverageNotice title={versionRecoveryCopy.selected} action={<P6Button onClick={clearVersionAddress}>{versionRecoveryCopy.history}</P6Button>}>{detailCopy.selectedVersionEvidence}</P6CoverageNotice>}/>
 {versionAddressPresent?<P6CoverageNotice title={versionRecoveryCopy.masterTitle}
  action={selected.fileReferenced&&<P6Button variant="secondary" onClick={clearVersionAddress}>{versionRecoveryCopy.master}</P6Button>}>
  {selected.fileReferenced?versionRecoveryCopy.masterDetail:versionRecoveryCopy.noMasterDetail}
 </P6CoverageNotice>:selected.fileReferenced ? renderMasterDownloadActions(masterCopy.label) : <P6CoverageNotice title={detailCopy.physicalFile} tone="warning">{detailCopy.missingMaster}</P6CoverageNotice>}</>}</div></P6Drawer>}
    </>}
  </P6PageShell></P6ExportPolicyProvider>;
}
