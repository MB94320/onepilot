"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, CheckCircle2, Download, FileText, FolderKanban, ShieldCheck, Sparkles } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import {
  HrActionMenu,
  HrChartCard,
  HrColumnFilterMenu,
  HrMetricCard,
  HrSectionCard,
  HrStatusBadge,
  hrSelectClassName,
  hrTableClassName,
  hrTableHeaderClassName,
} from "@/components/hr/HrReferenceUi";
import { GoldenAlertsShell } from "@/components/golden/GoldenAlertsShell";
import { GoldenBlock,goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import Link from 'next/link';
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import DataExportMenu, { type ExportColumn } from "@/components/ui/DataExportMenu";
import {P6DocumentVersionHistory} from '@/components/p6/P6DocumentVersionHistory';
import {P6AssistantPreparation} from '@/components/platform/P6AssistantPreparation';
import PageHelp from "@/components/ui/PageHelp";
import {formatAssistantMeasuredSuccessRate,getDocumentToolsCopy, type DocumentToolsMode} from '@/components/platform/documentToolsCopy';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {requestDocumentExportAuthority,requestDocumentReadAuthority,exportDeniedMessage} from '@/lib/p6-ui/exportAuthorization';
import {P6KpiGrid,P6Button,P6CoverageNotice,P6Drawer,P6PropertyGrid,P6FilterBar,P6EmptyState,P6PageShell,P6PageHeader} from '@/components/p6/P6Primitives';
import {P6WorkflowSelector} from '@/components/p6/P6LocalSectionSelect';
import {P6ChartGrid} from '@/components/p6/P6ChartGrid';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {P6ViewSwitcher} from '@/components/p6/P6ViewSwitcher';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {P6SemanticBadge} from '@/components/p6/P6SemanticBadge';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {domainLabel} from '@/lib/p6-ui/domainLabels';
import { createClient } from "@/lib/supabase/client";
import {documentCatalogueScopeDefaults,documentCatalogueWorkspaceDefaults,documentCatalogueStatus,documentCatalogueTone,documentStatusLabel,documentStatusTone,documentCategoryLabel,documentPhaseLabel} from '@/lib/business/documentReferences';
import {documentCatalogueSelectionState,documentPulseSearchHref} from '@/lib/business/documentContextLinks';

type AnyRow = Record<string, any>;
export type {DocumentToolsMode} from '@/components/platform/documentToolsCopy';
type Tab = "pilotage" | "review" | "analyses" | "alerts";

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
const categoryFields:Record<string,string>={module:'module_key',domain:'domain',phase:'phase',category:'category',format:'file_format'};
const categoryReferences:Record<string,string>={module:'business_domain',domain:'business_domain',phase:'document_phase',category:'document_category',format:'document_format'};
function categoryBadge(label:string,value:unknown,reference:string){
 return /non renseign|non référenc/i.test(label)?<P6SemanticBadge label={label} semanticValue="unknown" tone="neutral"/>:<P6SemanticBadge label={label} category={reference} categoryValue={text(value).toLowerCase()}/>;
}
const statusTone = (value: unknown) => {
  return ({success:'completed',warning:'in_progress',danger:'blocked',neutral:'archived',info:'planned'} as const)[documentStatusTone(text(value))];
};

async function resolveOrganization(orgId: string) {
  const request = (supabase.from("organizations" as never) as any).select("id,name,slug");
  const result = /^[0-9a-f-]{36}$/i.test(orgId) ? await request.eq("id", orgId).maybeSingle() : await request.eq("slug", orgId).maybeSingle();
  if (result.error) throw new Error(result.error.message);
  if (!result.data?.id) throw new Error("Organisation introuvable.");
  return result.data as AnyRow;
}

async function loadDocumentTools(orgId: string, agents: boolean, signal:AbortSignal) {
  if(!agents){
    const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/documents/catalog',{cache:'no-store',credentials:'same-origin',signal});
    const body=await response.json();
    if(!response.ok||!Array.isArray(body.rows))throw Error(body.message??'Le catalogue documentaire est indisponible.');
    return {rows:(body.rows as AnyRow[]).sort((first,second)=>text(first.code).localeCompare(text(second.code),'fr'))};
  }
  const organization = await resolveOrganization(orgId);
  const source="platform_ai_agents";
  const rows=await resourcePagedCollection<AnyRow>((from,to)=>(supabase.from(source as never) as any)
  .select("*",{count:"exact"}).eq("organization_id",organization.id).is("archived_at",null).order("id").range(from,to),row=>String(row.id??""));
  return {organization,rows:rows.sort((first,second)=>text(first.code).localeCompare(text(second.code),"fr"))};
}

async function loadDocumentReviewQueue(orgId:string,signal:AbortSignal) {
 const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/documents/review-queue',{cache:'no-store',credentials:'same-origin',signal});
 const body=await response.json();
 if(!response.ok||!Array.isArray(body.documents))throw Error(body.message??'La file de revue est indisponible.');
 return body.documents as AnyRow[];
}

const masterDownloadCopy = {
  FR:{label:'Télécharger le fichier maître',openExternal:'Ouvrir le fichier maître dans un nouvel onglet',auth:'Reconnectez-vous pour télécharger le fichier maître.',denied:'Le téléchargement n’est plus autorisé dans ce périmètre.',missing:'Aucun fichier maître accessible pour cette fiche.',failed:'Le fichier maître est temporairement indisponible.',authorityUnavailable:'Autorisation indisponible'},
  EN:{label:'Download the master file',openExternal:'Open the master file in a new tab',auth:'Sign in again to download the master file.',denied:'Download is no longer authorized in this scope.',missing:'No accessible master file for this record.',failed:'The master file is temporarily unavailable.',authorityUnavailable:'Permission unavailable'},
} as const;
type MasterDownloadError = 'auth'|'denied'|'missing'|'failed';

export default function DocumentToolsPage({ params, mode }: { params: Promise<{ orgId: string }>; mode: DocumentToolsMode }) {
  const { orgId } = use(params);
  const language=useP6SelectorLanguage();
  const masterCopy=masterDownloadCopy[language==='EN'?'EN':'FR'];
  const locale=language==='EN'?'en':'fr';
  const localizedCategory=(value:unknown)=>documentCategoryLabel(text(value),locale);
  const localizedModule=(value:unknown)=>domainLabel(text(value).toLowerCase(),locale);
  const localizedPhase=(value:unknown)=>documentPhaseLabel(text(value),locale);
  const localizedStatus=(value:unknown)=>documentStatusLabel(text(value),locale);
  const copy=getDocumentToolsCopy(language);
  const config={...modeBehavior[mode],...copy.modes[mode]};
  const reviewCopy=language==='EN'?{
    title:'Document review queue',description:'Records declared under review or pending in the accessible catalogue.',loading:'Loading review queue',loadingDescription:'Accessible records are being read.',unavailable:'Review queue unavailable',empty:'No pending record',emptyDescription:'No accessible record is declared under review or pending in this scope.',reference:'Reference',document:'Document',status:'Declared status',actions:'Actions',open:'Open record',back:'Back to review queue',missingRecord:'This record is no longer present in the authorized catalogue. Refresh the queue before retrying.',notice:'This queue reports a declared status. It is neither an approval decision nor evidence of publication.',
  }:{
    title:'File de revue documentaire',description:'Fiches déclarées en revue ou en attente dans le catalogue accessible.',loading:'Chargement de la file de revue',loadingDescription:'Les fiches accessibles sont en cours de lecture.',unavailable:'File de revue indisponible',empty:'Aucune fiche en attente',emptyDescription:'Aucune fiche accessible n’est déclarée en revue ou en attente dans ce périmètre.',reference:'Référence',document:'Document',status:'Statut déclaré',actions:'Actions',open:'Ouvrir la fiche',back:'Retour à la file de revue',missingRecord:'Cette fiche n’est plus présente dans le catalogue autorisé. Actualisez la file avant de réessayer.',notice:'Cette file restitue un statut déclaré. Elle ne constitue ni une décision de validation ni une preuve de publication.',
  };
  const detailCopy=language==='EN'?{physicalFile:'Physical file',referenced:'Referenced; content not verified',notReferenced:'Not referenced',publication:'Publication',published:'Declared in catalogue; not verified',notPublished:'No publication declared',downloadRight:'Download permission',checking:'Checking',allowed:'Allowed',denied:'Not allowed',disabled:'Download requires export permission.',unavailable:'File unavailable.',checkingDownload:'Checking…',missingMaster:'No master file is referenced in this record. Check version and publication with its owner.',backToResults:'Back to catalogue results',backToPulse:'Back to P6ONE Pulse search',requestedUnavailable:'Record inaccessible',requestedUnavailableDescription:'The requested record is not present in the authorized catalogue. It may have been archived, removed, or be outside your current permissions.',clearRequested:'Return to the accessible catalogue',selectedVersionEvidence:'The selected version is proven only by its accessible register metadata. The download remains the current master reference and does not prove a file for that exact version.'}:{physicalFile:'Fichier physique',referenced:'Référencé, contenu non vérifié',notReferenced:'Non référencé',publication:'Publication',published:'Déclarée dans le catalogue, non vérifiée',notPublished:'Aucune publication déclarée',downloadRight:'Droit de téléchargement',checking:'Vérification en cours',allowed:'Autorisé',denied:'Non autorisé',disabled:'Le téléchargement nécessite une autorisation d’export.',unavailable:'Le fichier est indisponible.',checkingDownload:'Vérification…',missingMaster:'Aucun fichier maître n’est référencé dans cette fiche. Vérifiez la version et la publication avec son propriétaire.',backToResults:'Retour aux résultats du catalogue',backToPulse:'Retour à la recherche P6ONE Pulse',requestedUnavailable:'Fiche inaccessible',requestedUnavailableDescription:'La fiche demandée n’est pas présente dans le catalogue autorisé. Elle peut être archivée, supprimée ou hors de vos droits actuels.',clearRequested:'Retour au catalogue accessible',selectedVersionEvidence:'La version sélectionnée est prouvée uniquement par ses métadonnées accessibles dans le registre. Le téléchargement reste la référence maître courante et ne prouve pas le fichier de cette version exacte.'};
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
  const query=useQuery({queryKey:["document-tools",orgId,agents?"agents":"catalog"],queryFn:({signal})=>loadDocumentTools(orgId,agents,signal)});
  const supportsReview=!agents&&['documents','library','sharing'].includes(mode);
  const [workspace,setWorkspace]=useWorkspaceQuery(documentCatalogueWorkspaceDefaults);
  const tab:Tab=workspace.ged_view==='review'&&supportsReview?'review':workspace.ged_view==='analyses'||workspace.ged_view==='alerts'?workspace.ged_view:'pilotage';
  const isReview=tab==='review';
  const backToList=isReview?reviewCopy.back:detailCopy.backToResults;
  const reviewQuery=useQuery({queryKey:['document-review-queue',orgId],queryFn:({signal})=>loadDocumentReviewQueue(orgId,signal),enabled:tab==='review'});
  const view=workspace.ged_layout==='table'?'table':'cards';
  const setView=(ged_layout:'cards'|'table')=>setWorkspace({ged_layout});
  const statusLabel=(row:AnyRow)=>config.agents?localizedStatus(row.status):documentCatalogueStatus(text(row.status),row.fileReferenced===true,locale);
  const catalogueTone=(row:AnyRow)=>config.agents?statusTone(row.status):documentCatalogueTone(text(row.status),row.fileReferenced===true);
  const {ged_q:search,ged_module:moduleKey,ged_phase:phase,ged_format:format}=workspace;
  const setSearch=(ged_q:string)=>setWorkspace({ged_q});
  const setModuleKey=(ged_module:string)=>setWorkspace({ged_module});
  const setPhase=(ged_phase:string)=>setWorkspace({ged_phase});
  const setFormat=(ged_format:string)=>setWorkspace({ged_format});
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({});
  const [downloadError,setDownloadError]=useState<MasterDownloadError|null>(null);
  const [externalMaster,setExternalMaster]=useState<{documentId:string;href:string}|null>(null);
  const [reviewOpenError,setReviewOpenError]=useState('');
  const downloadRequest=useRef<AbortController|null>(null);
  const [downloading,setDownloading]=useState(false);
  const [selectedAgent, setSelectedAgent] = useState<AnyRow | null>(null);
  const baseRows=query.data?.rows??[];
  const rows=baseRows.filter(row=>!config.category||config.category.includes(text(row.category).toLowerCase()));
  const catalogueReady=Boolean(query.data)&&!query.isError;
  const selected=agents ? selectedAgent : rows.find(row=>row.id===workspace.ged_document)??null;
  const selectedId=selected?.id;
  useEffect(()=>()=>downloadRequest.current?.abort(),[orgId,selectedId]);
  const selectionState=agents?'none':documentCatalogueSelectionState(workspace.ged_document,rows,catalogueReady);
  function setSelected(row:AnyRow|null) {
   downloadRequest.current?.abort();
   downloadRequest.current=null;
   setDownloading(false);
   setDownloadError(null);
   setExternalMaster(null);
   if(agents)setSelectedAgent(row);
   else setWorkspace({ged_document:row?String(row.id):"",ged_version:""});
  }
  async function downloadMaster(documentId:string) {
    if(downloadRequest.current&&!downloadRequest.current.signal.aborted)return;
    const request=new AbortController();
    downloadRequest.current=request;
    setDownloading(true);
    setDownloadError(null);
    setExternalMaster(null);
    try {
      const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/documents/download-reference?documentId='+encodeURIComponent(documentId),{
        cache:'no-store',credentials:'same-origin',signal:request.signal,
      });
      if(request.signal.aborted)return;
      if(!response.ok){
        if(response.status===401||response.status===403)queryClient.setQueryData(authorityKey,false);
        if(response.status===401)queryClient.setQueryData(['document-read-authority',orgId],false);
        setDownloadError(response.status===401?'auth':response.status===403?'denied':response.status===404?'missing':'failed');
        return;
      }
      const body=await response.json();
      if(request.signal.aborted)return;
      if(typeof body?.href!=='string')throw Error('DOCUMENT_MASTER_REFERENCE_INVALID');
      const href=new URL(body.href);
      if(href.origin!==window.location.origin){
        setExternalMaster({documentId,href:href.href});
        return;
      }
      const link=document.createElement('a');
      link.download='';
      link.href=href.href;
      link.rel='noopener noreferrer';
      link.click();
    }catch{
      if(!request.signal.aborted)setDownloadError('failed');
    }finally{
      if(downloadRequest.current===request){
        downloadRequest.current=null;
        setDownloading(false);
      }
    }
  }
  function openReviewRecord(row:AnyRow) {
   const document=baseRows.find(item=>item.id===row.id);
   if(!document){setReviewOpenError(reviewCopy.missingRecord);return;}
   setReviewOpenError('');
   setSelected(document);
  }
  const tableRef = useRef<HTMLElement | null>(null);

  const columns = config.agents ? [
    { key: "code", label: copy.columns.assistants.code, value: (row: AnyRow) => row.code || "—" },
    { key: "name", label: copy.columns.assistants.name, value: (row: AnyRow) => row.name || "—" },
    { key: "domain", label: copy.columns.assistants.domain, value: (row: AnyRow) => localizedModule(row.domain) },
    { key: "trigger", label: copy.columns.assistants.trigger, value: (row: AnyRow) => copy.drawer.triggerValues[row.trigger_type as keyof typeof copy.drawer.triggerValues] || row.trigger_type || copy.drawer.triggerValues.manual },
    { key: "autonomy", label: copy.columns.assistants.autonomy, value: (row: AnyRow) => copy.drawer.autonomyValues[row.autonomy_level as keyof typeof copy.drawer.autonomyValues] || row.autonomy_level || copy.drawer.autonomyValues.assisted },
    { key: "status", label: copy.columns.assistants.status, value: (row: AnyRow) => statusLabel(row) },
    { key: "owner", label: copy.columns.assistants.owner, value: (row: AnyRow) => row.owner_name || copy.drawer.unassigned },
    { key: "successRate", label: copy.columns.assistants.successRate, value: (row: AnyRow) => formatAssistantMeasuredSuccessRate(row.success_rate_percent,row.last_run_at,language) },
  ] : [
    { key: "code", label: copy.columns.documents.code, value: (row: AnyRow) => row.code || "—" },
    { key: "title", label: copy.columns.documents.title, value: (row: AnyRow) => row.title || "—" },
    { key: "module", label: copy.columns.documents.module, value: (row: AnyRow) => localizedModule(row.module_key) },
    { key: "phase", label: copy.columns.documents.phase, value: (row: AnyRow) => localizedPhase(row.phase) },
    { key: "category", label: copy.columns.documents.category, value: (row: AnyRow) => localizedCategory(row.category) },
    { key: "format", label: copy.columns.documents.format, value: (row: AnyRow) => text(row.file_format).toUpperCase() || "—" },
    { key: "version", label: copy.columns.documents.version, value: (row: AnyRow) => row.version || "—" },
    { key: "owner", label: copy.columns.documents.owner, value: (row: AnyRow) => row.owner_name || copy.drawer.unassigned },
    { key: "status", label: copy.columns.documents.status, value: (row: AnyRow) => statusLabel(row) },
    { key: "download", label: copy.columns.documents.download, value: (row: AnyRow) => row.fileReferenced ? (language==='EN'?'Yes':'Oui') : (language==='EN'?'No':'Non') },
  ];
  const valueFor = (row: AnyRow, column: (typeof columns)[number]) => text(column.value(row)) || "—";
  const filteredRows = rows.filter((row) => {
    const haystack = columns.map((column) => valueFor(row, column)).join(" ").toLocaleLowerCase("fr");
    return (!search || haystack.includes(search.toLocaleLowerCase("fr")))
      && (!moduleKey || row.module_key === moduleKey || row.domain === moduleKey)
      && (!phase || row.phase === phase)
      && (!format || text(row.file_format).toUpperCase() === format)
      && columns.every((column) => !columnFilters[column.key]?.length || columnFilters[column.key].includes(valueFor(row, column)));
  });
  const modules = [...new Set(rows.map((row) => text(row.module_key || row.domain)).filter(Boolean))].sort((a, b) => a.localeCompare(b, locale));
  const phases = [...new Set(rows.map((row) => text(row.phase)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const formats = [...new Set(rows.map((row) => text(row.file_format).toUpperCase()).filter(Boolean))].sort();
  const filtersActive = Boolean(search || moduleKey || phase || format || Object.values(columnFilters).some((values) => values.length));
  const resetFilters = () => { setWorkspace(documentCatalogueScopeDefaults);setColumnFilters({}); };
  const exportColumns: ExportColumn<AnyRow>[] = columns.map((column) => ({ key: column.key, label: column.label, value: (row) => valueFor(row, column) }));
  const inCatalogueCoverage = (row: AnyRow) => config.agents ? row.status === "active" : Boolean(row.fileReferenced);
  const catalogueCoverage = filteredRows.filter(inCatalogueCoverage).length;
  const catalogueCoverageLabel = config.agents ? copy.kpis.assistants.active : copy.kpis.documents.files;
  const agentErrors = config.agents ? filteredRows.filter(row => row.status === "error").length : 0;
  const mandatory = filteredRows.filter((row) => Boolean(row.is_mandatory)).length;
  const aiReady = filteredRows.filter((row) => config.agents ? ["supervised","automatic"].includes(row.autonomy_level) : Boolean(row.ai_generation_supported)).length;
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
    header: <P6PageHeader title={config.title} description={config.subtitle} helpAction={<PageHelp title={config.title} content={config.help}/>} />,
    kpis: catalogueReady && <P6KpiGrid><HrMetricCard icon={FolderKanban} label={config.agents ? copy.kpis.assistants.referenced : copy.kpis.documents.referenced} value={filteredRows.length} description={config.agents?copy.kpis.assistants.filteredScope:copy.kpis.documents.filteredScope} accent="indigo" /><HrMetricCard icon={CheckCircle2} label={config.agents?copy.kpis.assistants.active:copy.kpis.documents.files} value={catalogueCoverage} description={config.agents?copy.kpis.assistants.catalogueStatus:copy.kpis.documents.fileReference} accent="emerald" />{!config.agents&&<HrMetricCard icon={ShieldCheck} label={copy.kpis.documents.mandatory} value={mandatory} description={copy.kpis.documents.expectedControls} accent="amber" />}<HrMetricCard icon={Sparkles} label={config.agents?copy.kpis.assistants.autonomy:copy.kpis.documents.aiCompatible} value={aiReady} description={config.agents?copy.kpis.assistants.declaredAutonomy:copy.kpis.documents.declaredCompatibility} accent="sky" /></P6KpiGrid>,
    scope: catalogueReady && tab!=='review' && <P6FilterBar search={search} onSearch={setSearch} resultCount={filteredRows.length} totalCount={rows.length} active={filtersActive} onReset={resetFilters}>
      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200"><span className="mb-1 block">{copy.filters.module}</span><select aria-label={copy.filters.module} value={moduleKey} onChange={event=>setModuleKey(event.target.value)} className={`${hrSelectClassName} w-full`}><option value="">{copy.filters.allModules}</option>{modules.map(item=><option key={item} value={item}>{localizedModule(item)}</option>)}</select></label>
      {!config.agents&&<label className="block text-xs font-medium text-slate-700 dark:text-slate-200"><span className="mb-1 block">{copy.filters.phase}</span><select aria-label={copy.filters.phase} value={phase} onChange={event=>setPhase(event.target.value)} className={`${hrSelectClassName} w-full`}><option value="">{copy.filters.allPhases}</option>{phases.map(item=><option key={item} value={item}>{localizedPhase(item)}</option>)}</select></label>}
      {!config.agents&&<label className="block text-xs font-medium text-slate-700 dark:text-slate-200"><span className="mb-1 block">{copy.filters.format}</span><select aria-label={copy.filters.format} value={format} onChange={event=>setFormat(event.target.value)} className={`${hrSelectClassName} w-full`}><option value="">{copy.filters.allFormats}</option>{formats.map(item=><option key={item} value={item}>{item}</option>)}</select></label>}
    </P6FilterBar>,
    selector: catalogueReady && <P6WorkflowSelector<Tab> label={config.agents?copy.navigation.assistantSelector:copy.navigation.documentSelector} value={tab} onChange={ged_view=>{setReviewOpenError('');setWorkspace({ged_view});}} items={[{key:'pilotage',label:copy.navigation.tabs.pilotage},...(supportsReview?[{key:'review' as const,label:language==='EN'?'Review':'Revue'}]:[]),{key:'analyses',label:copy.navigation.tabs.analyses},{key:'alerts',label:copy.navigation.tabs.alerts}]}/>,
  }}>
    {config.agents && (!catalogueReady||tab === "pilotage") && <P6AssistantPreparation key={orgId} orgId={orgId} />}
    {!catalogueReady&&<P6EmptyState title={query.isPending?copy.states.loadingRegister:copy.states.unavailableRegister} description={query.isPending?copy.states.loadingDescription:copy.states.unavailableDescription} action={!query.isPending&&<P6Button onClick={()=>void query.refetch()}>{copy.actions.retry}</P6Button>}/>}
    {catalogueReady&&<>
    {selectionState==='unavailable'&&<P6CoverageNotice title={detailCopy.requestedUnavailable} tone="warning" action={<P6Button variant="secondary" onClick={()=>setWorkspace({ged_document:'',ged_version:''})}>{isReview?reviewCopy.back:detailCopy.clearRequested}</P6Button>}>{detailCopy.requestedUnavailableDescription}</P6CoverageNotice>}
    {!agents&&workspace.ged_document&&!selected&&<P6EmptyState title={copy.states.unavailableDocument} description={copy.states.unavailableDocumentDescription} action={<div className="flex flex-wrap justify-center gap-2"><P6Button onClick={()=>setSelected(null)}>{isReview?reviewCopy.back:copy.actions.backToRegister}</P6Button>{!isReview&&search&&<Link className={goldenSecondaryButtonClassName} href={documentPulseSearchHref(orgId,search)}>{detailCopy.backToPulse}</Link>}</div>}/>}

    {tab === "pilotage" && <section ref={tableRef}><HrSectionCard icon={config.agents ? Bot : FileText} title={config.title} description="" right={<div className="flex min-w-0 flex-wrap items-center gap-2"><ProjectVisualActions canCopy={filteredRows.length>0} targetRef={tableRef} fileName={`onepilot_${mode}`} label={config.title} betweenActions={<DataExportMenu data={filteredRows} columns={exportColumns} fileName={`onepilot_${mode}`} sheetName={config.title} disabled={!filteredRows.length}/>}/><P6ViewSwitcher value={view} onChange={setView} items={[{key:'table',label:copy.navigation.layouts.table},{key:'cards',label:copy.navigation.layouts.cards}]}/></div>}>
      {!filteredRows.length?<P6EmptyState title={copy.states.noResult} description={copy.states.noResultDescription}/>:view === "cards" ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{filteredRows.map((row) => <article key={row.id} onClick={() => setSelected(row)} className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-200 dark:border-slate-700 dark:bg-slate-900"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-wide text-indigo-600 dark:text-indigo-300">{row.code}</p><h3 className="mt-1 text-sm font-bold text-slate-950 dark:text-slate-100">{row.title || row.name}</h3></div><HrActionMenu labels={{ view: config.agents ? copy.actions.viewAssistant : copy.actions.viewDocument, edit: copy.actions.edit, archive: copy.actions.archive, restore: copy.actions.restore }} onView={() => setSelected(row)} /></div><p className="mt-3 line-clamp-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{row.description || copy.states.missingDescription}</p><div className="mt-4 flex items-center justify-between"><HrStatusBadge status={catalogueTone(row)} label={statusLabel(row)} /><span className="text-xs font-bold text-slate-500 dark:text-slate-400">{config.agents?categoryBadge(localizedModule(row.domain),row.domain,'business_domain'):<>{categoryBadge(localizedCategory(row.category),row.category,'document_category')} · {text(row.file_format).toUpperCase()}</>}</span></div></article>)}</div> : <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"><div data-visual-scroll className="max-h-[520px] overflow-auto"><table className={`${hrTableClassName} min-w-[1500px]`}><thead className={hrTableHeaderClassName}><tr>{columns.map((column, index) => <th key={column.key} className={`${index === 0 ? "sticky left-0 z-30 bg-slate-100 dark:bg-slate-800" : ""} min-w-40 text-left`}><HrColumnFilterMenu label={column.label} values={rows.map((row) => valueFor(row, column))} selected={columnFilters[column.key] || []} onChange={(values) => setColumnFilters((current) => ({ ...current, [column.key]: values }))} /></th>)}<th className="sticky right-0 z-30 min-w-36 bg-slate-100 text-right dark:bg-slate-800">{copy.columns.actions}</th></tr></thead><tbody>{filteredRows.map((row) => <tr key={row.id}>{columns.map((column, index) => <td key={column.key} className={index === 0 ? "sticky left-0 z-10 bg-white font-semibold text-slate-800 dark:bg-slate-900 dark:text-slate-100" : "font-normal"}>{column.key === "status" ? <HrStatusBadge status={catalogueTone(row)} label={statusLabel(row)} /> : ['module','domain','phase','category','format'].includes(column.key)?categoryBadge(valueFor(row,column),row[categoryFields[column.key]],categoryReferences[column.key]):valueFor(row,column)}</td>)}<td className="sticky right-0 bg-white text-right dark:bg-slate-900"><HrActionMenu labels={{ view: config.agents ? copy.actions.viewAssistant : copy.actions.viewDocument, edit: copy.actions.edit, archive: copy.actions.archive, restore: copy.actions.restore }} onView={() => setSelected(row)} /></td></tr>)}</tbody></table></div></section>}
    </HrSectionCard></section>}
    {tab === 'review' && <HrSectionCard icon={ShieldCheck} title={reviewCopy.title} description={reviewCopy.description}>
      {reviewQuery.isPending?<P6EmptyState title={reviewCopy.loading} description={reviewCopy.loadingDescription}/>:reviewQuery.isError?<P6EmptyState title={reviewCopy.unavailable} description={reviewQuery.error.message} action={<P6Button onClick={()=>void reviewQuery.refetch()}>{copy.actions.retry}</P6Button>}/>:!reviewQuery.data?.length?<P6EmptyState title={reviewCopy.empty} description={reviewCopy.emptyDescription}/>:<section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"><div data-visual-scroll className="overflow-auto"><table className={`${hrTableClassName} min-w-[720px]`}><thead className={hrTableHeaderClassName}><tr><th>{reviewCopy.reference}</th><th>{reviewCopy.document}</th><th>{reviewCopy.status}</th><th className="text-right">{reviewCopy.actions}</th></tr></thead><tbody>{reviewQuery.data.map(row=><tr key={row.id}><td className="font-semibold">{row.code}</td><td>{row.title}</td><td><HrStatusBadge status={statusTone(row.status)} label={localizedStatus(row.status)}/></td><td className="text-right"><P6Button variant="ghost" onClick={()=>openReviewRecord(row)}>{reviewCopy.open}</P6Button></td></tr>)}</tbody></table></div></section>}
      {reviewOpenError&&<p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{reviewOpenError}</p>}
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{reviewCopy.notice}</p>
    </HrSectionCard>}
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
    {selected && <P6Drawer title={selected.title || selected.name || selected.code} subtitle={selected.code} size="large" onClose={()=>setSelected(null)}><div className="space-y-5 p-5"><p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{selected.description || copy.states.missingDescription}</p><P6PropertyGrid items={[
 {label:copy.drawer.module,value:localizedModule(selected.module_key||selected.domain)},
 {label:config.agents?copy.drawer.autonomy:copy.drawer.phase,value:config.agents?copy.drawer.autonomyValues[text(selected.autonomy_level) as keyof typeof copy.drawer.autonomyValues]||copy.drawer.unknownFeminine:localizedPhase(selected.phase)},
 {label:config.agents?copy.drawer.trigger:copy.drawer.catalogueVersion,value:config.agents?copy.drawer.triggerValues[text(selected.trigger_type) as keyof typeof copy.drawer.triggerValues]||copy.drawer.unknownMasculine:selected.version||'—'},
 {label:copy.drawer.catalogueStatus,value:<HrStatusBadge status={catalogueTone(selected)} label={statusLabel(selected)}/>},
 ...(config.agents?[{label:copy.columns.assistants.owner,value:selected.owner_name||copy.drawer.unassigned},{label:copy.columns.assistants.successRate,value:formatAssistantMeasuredSuccessRate(selected.success_rate_percent,selected.last_run_at,language)}]:[]),
 ...(!config.agents?[{label:detailCopy.physicalFile,value:selected.fileReferenced?detailCopy.referenced:detailCopy.notReferenced},{label:detailCopy.publication,value:text(selected.status).toLowerCase()==='published'?detailCopy.published:detailCopy.notPublished},{label:detailCopy.downloadRight,value:exportAuthority.isPending?detailCopy.checking:exportAuthority.isError?masterCopy.authorityUnavailable:exportAuthority.data===true?detailCopy.allowed:detailCopy.denied}]:[]),
 ]}/>{!config.agents&&<div className="flex flex-wrap gap-2"><P6Button variant="secondary" onClick={()=>setSelected(null)}>{backToList}</P6Button>{!isReview&&search&&<Link className={goldenSecondaryButtonClassName} href={documentPulseSearchHref(orgId,search)}>{detailCopy.backToPulse}</Link>}</div>}{config.agents ? <P6EmptyState title={copy.states.conversationUnavailable} description={copy.states.conversationUnavailableDescription}/> : <><div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200"><strong>{copy.drawer.sourceReference}:</strong> {selected.code || copy.drawer.unknownFeminine}<br /><strong>{copy.drawer.format}:</strong> {text(selected.file_format).toUpperCase() || copy.drawer.unknownMasculine} · <strong>{copy.drawer.owner}:</strong> {selected.owner_name || copy.drawer.unassigned}</div><P6DocumentVersionHistory orgId={orgId} documentId={String(selected.id)} selectedVersionId={workspace.ged_version||null} onSelectVersion={ged_version=>setWorkspace({ged_version})}/>{workspace.ged_version&&<P6CoverageNotice title={copy.drawer.catalogueVersion}>{detailCopy.selectedVersionEvidence}</P6CoverageNotice>}{selected.fileReferenced ? <div className="space-y-2">
  <P6Button variant="primary" disabled={exportAuthority.data!==true||downloading} disabledReason={detailCopy.disabled} onClick={()=>void downloadMaster(String(selected.id))}><Download className="h-4 w-4" aria-hidden />{downloading?detailCopy.checkingDownload:masterCopy.label}</P6Button>
  {externalMaster?.documentId===String(selected.id)&&exportAuthority.data===true&&<a href={externalMaster.href} target="_blank" rel="noopener noreferrer" className={goldenSecondaryButtonClassName} onClick={()=>setExternalMaster(null)}>{masterCopy.openExternal}</a>}
  {downloadError&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{masterCopy[downloadError]}</p>}
 </div> : <P6CoverageNotice title={detailCopy.physicalFile} tone="warning">{detailCopy.missingMaster}</P6CoverageNotice>}</>}</div></P6Drawer>}
    </>}
  </P6PageShell></P6ExportPolicyProvider>;
}
