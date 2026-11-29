'use client';
import {use,useMemo,useState,type MouseEvent} from 'react';
import {useSearchParams,useRouter} from 'next/navigation';
import Link from 'next/link';
import {ArrowLeft} from 'lucide-react';
import {useQuery} from '@tanstack/react-query';
import {P6PageShell,P6PageHeader,P6EmptyState,P6Button,P6KpiGroup,P6KpiCard,P6SectionCard,P6SemanticBadge,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {AuditExtractionPolicy} from './AuditExtractionPolicy';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {P6WorkflowSelector} from '@/components/p6/P6LocalSectionSelect';
import {HelpRegistry} from '@/lib/v18-core';
import {GoldenFilterPanel,goldenInputClassName,goldenSecondaryButtonClassName,useGoldenDiscardChanges} from '@/components/golden/GoldenPage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {QualityTargetAuditPanel} from './QualityTargetAuditPanel';
import {AuditRegistryRecordDrawer} from './AuditRegistryRecordDrawer';
import {AuditComplianceArrow} from './AuditComplianceBoard';
import {auditRegistryViews,auditRegistrySummary,auditRegistryThemeAnalysis,type AuditRegistryView,type AuditRegistryEntry} from '@/lib/projects/auditRegistry';
import {auditAssessmentLabels} from '@/lib/projects/auditAssessment';
import {auditNavigationState,confirmAuditNavigation} from '@/lib/projects/auditNavigation';
import {qualityReferenceLabel,qualityReferenceOptions,operationalStatusEntry} from '@/lib/business/taxonomies';
import {formatP6Date,formatP6DateTime,formatP6Percent} from '@/lib/p6-ui/formatters';
import {readAuditScope,auditScopeChange,clearAuditScope,auditWorkspaceQuery,auditProjectOrigin,auditReturnProjectId,auditUnavailableRegistryDetail,auditProjectHref,auditRegisterHref,auditActionsHref,auditNonconformitiesHref,auditEvidenceRegisterHref} from '@/lib/projects/auditWorkspaceNavigation';
type Registry={organizationId:string;projects:{id:string;code:string;name:string;canWrite:boolean}[];audits:AuditRegistryEntry[];canExport?:boolean};
class AuditRegistryReadError extends Error {constructor(readonly status:number,message:string,readonly code?:string){super(message);}}

const tone=(state:string)=>state==='conform'?'success':state==='partial'?'warning':['blocked','nonconform'].includes(state)?'danger':'neutral';
export default function QualityTargetWorkspace({params,authorizedProjectId}:{params:Promise<{orgId:string}>;authorizedProjectId:string|null}){
 const {orgId}=use(params),search=useSearchParams(),router=useRouter(),auditId=search.get('auditId');
 const {active:activeTenant,allowedModules}=useP6Tenant();
 const english=useP6SelectorLanguage()==='EN';
 const discard=useGoldenDiscardChanges();
 const scope=readAuditScope(search);
 const [creating,setCreating]=useState(false),[editing,setEditing]=useState<AuditRegistryEntry|null>(null);
 const [formRevision,setFormRevision]=useState(0);
 const pageView:AuditRegistryView=auditRegistryViews.find(v=>v.key===search.get('pageView'))?.key??(auditId?'audit':'summary');
 const registerHref=auditRegisterHref(orgId,search);
 const contextUrl=(values:Record<string,string>)=>`/${encodeURIComponent(orgId)}/qualite/audit?${auditWorkspaceQuery(new URLSearchParams(window.location.search),values)}`;
 const replaceContext=(values:Record<string,string>)=>window.history.replaceState(null,'',contextUrl(values));
 const formState=()=>auditNavigationState(document.querySelectorAll<HTMLFormElement>('[data-p6-audit-workspace] [data-p6-form], [data-p6-drawer] [data-p6-form]'));
 const guardNavigation=(navigate:()=>void)=>{
  void confirmAuditNavigation(formState,discard.request,discardDraft=>{
   if(discardDraft){
    setCreating(false);
    setEditing(null);
    setFormRevision(revision=>revision+1);
   }
   navigate();
  });
 };
 const guardReturn=(event:MouseEvent<HTMLAnchorElement>,href:string)=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  guardNavigation(()=>router.push(href));
 };
 const query=useQuery<Registry>({queryKey:['quality-target-workspace',orgId],retry:false,queryFn:async({signal})=>{
  const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/quality/audits?view=registry`,{signal,cache:'no-store'}),value=await response.json();
  if(!response.ok)throw new AuditRegistryReadError(response.status,value?.message??'Périmètre Audit indisponible.',value?.code);return value;
 }});
 const rows=useMemo(()=>(query.data?.audits??[]).filter(a=>(!scope.project||a.projectId===scope.project)&&(!scope.status||a.status===scope.status)&&(!scope.type||a.type===scope.type)&&(!scope.auditor||a.auditor===scope.auditor)&&(!scope.version||a.version===scope.version)&&(!scope.conformity||a.metrics.state===scope.conformity)&&(!scope.from||a.date>=scope.from)&&(!scope.to||a.date<=scope.to)&&(!scope.theme||a.themes.some(t=>t.name===scope.theme))&&(!scope.search||`${a.number} ${a.title} ${a.projectLabel} ${a.auditor}`.toLocaleLowerCase('fr').includes(scope.search.toLocaleLowerCase('fr')))),[query.data,scope]);
 const selected=auditId?rows.find(a=>a.id===auditId):rows.find(a=>a.themes.length>0)??rows[0],summary=auditRegistrySummary(rows);
 const tenantActive=Boolean(activeTenant&&query.data&&activeTenant.id===query.data.organizationId);
 const canOpenQuality=tenantActive&&allowedModules.includes('quality');
 const evidenceHref=selected&&canOpenQuality
  ?auditEvidenceRegisterHref(orgId,{auditId:selected.id,projectId:selected.projectId,search})
  :null;
 const canOpenProjects=tenantActive&&allowedModules.includes('projects');
 const detailPage=!['summary','register','analyses'].includes(pageView);
 const canOpenScopedEvidence=Boolean(activeTenant&&(activeTenant.id===orgId||activeTenant.slug===orgId)&&allowedModules.includes('quality'));
 const origins=search.getAll('originProjectId'),projects=search.getAll('projectId');
 const authorizedReturn=canOpenScopedEvidence
  ?auditReturnProjectId(orgId,auditProjectOrigin(origins,projects),authorizedProjectId,activeTenant,allowedModules)
  :null;
 const knownProject=selected&&canOpenQuality&&canOpenProjects&&query.data?.projects.some(project=>project.id===selected.projectId);
 const returnProjectId=origins.length||projects.length?authorizedReturn:detailPage&&knownProject?selected.projectId:null;
 const projectReturnHref=returnProjectId?auditProjectHref(orgId,returnProjectId,search):null;
 const schemaUnavailable=query.error instanceof AuditRegistryReadError&&query.error.status===503&&query.error.code==='SOURCE_SCHEMA_UNAVAILABLE';
 const scopedDetail=detailPage?auditUnavailableRegistryDetail(query.error instanceof AuditRegistryReadError?query.error.status:undefined,auditId,scope.project,authorizedReturn,canOpenScopedEvidence):null;
 const scopedEvidenceHref=scopedDetail&&search.getAll('auditId').length===1&&search.getAll('projectId').length===1
  ?auditEvidenceRegisterHref(orgId,{...scopedDetail,search})
  :null;
 const returnActions=(detailPage||projectReturnHref)&&<nav aria-label={english?'Audit navigation':'Navigation de l’audit'} className="flex flex-wrap items-center gap-2">
  {detailPage&&<Link href={registerHref} prefetch={false} onClick={event=>guardReturn(event,registerHref)} className={goldenSecondaryButtonClassName}><ArrowLeft size={16} aria-hidden/>{english?'Back to audit register':'Retour au registre'}</Link>}
  {projectReturnHref&&<Link href={projectReturnHref} prefetch={false} onClick={event=>guardReturn(event,projectReturnHref)} className={goldenSecondaryButtonClassName}><ArrowLeft size={16} aria-hidden/>{english?'Back to project':'Retour au projet'}</Link>}
 </nav>;
 const active=Object.values(scope).some(Boolean),change=(key:keyof typeof scope,value:string)=>guardNavigation(()=>replaceContext(auditScopeChange(key,value)));
 const navigate=(view:AuditRegistryView,id?:string)=>replaceContext({pageView:view,...((id??auditId)?{auditId:id??auditId!}:{})});
 const open=(row:AuditRegistryEntry)=>guardNavigation(()=>window.history.pushState(null,'',contextUrl({pageView:'audit',auditId:row.id,view:'',themeId:'',questionId:''})));
 const openTheme=(id:string,themeId:string)=>guardNavigation(()=>router.replace(contextUrl({pageView:'audit',auditId:id,view:'theme',themeId}),{scroll:false}));
 const showAuditDetail=(id:string,projectId:string,number?:string,readOnly=false)=><QualityTargetAuditPanel key={`${id}:${formRevision}`} organizationId={orgId} audit={{id,project_id:projectId,audit_number:number}} qualitySection={pageView==='summary'||pageView==='register'?'audit':pageView} initialView={search.get('view')??undefined} initialThemeId={search.get('themeId')??undefined} initialQuestionId={search.get('questionId')??undefined} guardNavigation={guardNavigation} readOnly={readOnly} onSaved={()=>void query.refetch()} onContextChange={(themeId,questionId,view)=>router.replace(contextUrl({pageView:['charts','actions','history','analyses'].includes(view??'')?view!:'audit',auditId:id,view:view??'theme',themeId,questionId:questionId??''}),{scroll:false})}/>;
 const allowedEdit=(row:AuditRegistryEntry)=>Boolean(query.data?.projects.find(p=>p.id===row.projectId)?.canWrite)&&!['validated','closed'].includes(row.stage);
 const recordTable=(label='Registre des audits')=><P6DataTable contextKey="audit-register" label={label} rows={rows} exportConfig={{fileName:'p6one-registre-audits'}} onSelect={open} columns={[
  {key:'number',label:'N° audit',value:a=>a.number,filter:{kind:'text'},cellClassName:'min-w-44 whitespace-nowrap'},
  {key:'title',label:'Intitulé',value:a=>a.title||'Non renseigné',filter:{kind:'text'},cellClassName:'min-w-52'},
  {key:'type',label:'Type',value:a=>qualityReferenceLabel('audit_type',a.type),filter:{kind:'status'}},
  {key:'project',label:'N° projet',value:a=>a.projectCode,filter:{kind:'text'},cellClassName:'min-w-44'},
  {key:'date',label:'Date',value:a=>a.date,filter:{kind:'date'},render:a=>formatP6Date(a.date),cellClassName:'min-w-28 whitespace-nowrap'},
  {key:'auditor',label:'Auditeur',value:a=>a.auditor,cellClassName:'min-w-40'},{key:'status',label:'Statut',value:a=>operationalStatusEntry(a.status,'project_audits').label,render:a=><P6SemanticBadge label={operationalStatusEntry(a.status,'project_audits').label} tone={operationalStatusEntry(a.status,'project_audits').tone}/>},
  {key:'conformity',label:'Conformité',value:a=>a.metrics.label,filter:{kind:'status'},render:a=><P6SemanticBadge label={a.metrics.label} tone={tone(a.metrics.state)}/>},
  {key:'score',label:'Score (%)',value:a=>a.metrics.score,filter:{kind:'number'},render:a=>a.metrics.score==null?'Non calculable':formatP6Percent(a.metrics.score)},
  {key:'historicalScore',label:'Score historique enregistré (%)',value:a=>a.historicalScore,filter:{kind:'number'},secondary:true,render:a=>a.historicalScore==null?'—':formatP6Percent(a.historicalScore)},
  {key:'version',label:'Version',value:a=>a.version},{key:'progress',label:'Avancement',value:a=>a.historical?'Résultat historique':`${a.metrics.answered}/${a.metrics.total}`},
  {key:'nc',label:'NC ouvertes',value:a=>a.openNcIds.length},{key:'actions',label:'Actions ouvertes',value:a=>a.openActionIds.length},
  {key:'updated',label:'Dernière mise à jour',value:a=>a.updatedAt,filter:{kind:'date'},render:a=>formatP6DateTime(a.updatedAt),cellClassName:'min-w-36 whitespace-nowrap'},
 ]} actions={a=><div className="flex gap-2"><P6Button onClick={()=>open(a)}>Ouvrir</P6Button>{allowedEdit(a)&&<P6Button onClick={()=>setEditing(a)}>Modifier</P6Button>}</div>}/>;
 const actionProjects=detailPage&&selected?[selected.projectId]:rows.map(row=>row.projectId);
 return <AuditExtractionPolicy orgId={orgId} projectIds={actionProjects}
  enabled={canOpenQuality&&!query.error} exportAllowed={query.data?.canExport===true}>
 <P6PageShell composition={{
  header: <P6PageHeader title="Audits · Quality Target" description="Piloter les audits du périmètre, traiter les constats et réévaluer sur preuves." help={HelpRegistry.get('quality')} actions={returnActions} primaryAction={<P6Button variant="primary" disabled={!query.data?.projects.some(p=>p.canWrite)} disabledReason={query.isPending?'Lecture des droits en cours.':query.error?'Périmètre indisponible : réessayez la lecture avant de créer un audit.':'Droits d’écriture Projet et Qualité requis dans un projet accessible.'} onClick={()=>setCreating(true)}>Créer un audit</P6Button>}/>,
  kpis: query.data&&!query.error&&<P6KpiGroup><P6KpiCard meaning="volume" label="Audits suivis" value={summary.total} description={`${summary.completed} terminés / validés`}/><P6KpiCard meaning="in_progress" label="En cours" value={summary.inProgress} tone={summary.inProgress?'warning':'neutral'} description={`${summary.incomplete} évaluations incomplètes`}/><P6KpiCard meaning="open_actions" label="Actions ouvertes" value={summary.actions} description={`${summary.ncs} NC ouvertes · objets uniques`}/><P6KpiCard meaning="review" label="Réévaluations attendues" value={summary.reevaluations} tone={summary.reevaluations?'warning':'neutral'} description={`${summary.unknown} résultats historiques / non évalués`}/></P6KpiGroup>,
  scope: query.data&&!query.error&&<GoldenFilterPanel title="Périmètre Qualité" summary={`${rows.length} résultat(s) sur ${query.data?.audits.length??0}`} active={active} onReset={()=>guardNavigation(()=>replaceContext(clearAuditScope()))}><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    <label className="text-sm sm:col-span-2">Rechercher<input className={goldenInputClassName} value={scope.search} onChange={e=>change('search',e.target.value)} placeholder="Audit, projet, auditeur…"/></label>
    <label className="text-sm">Projet<select className={goldenInputClassName} value={scope.project} onChange={e=>change('project',e.target.value)}><option value="">Tous les projets</option>{query.data?.projects.map(p=><option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></label>
    <label className="text-sm">Statut audit<select className={goldenInputClassName} value={scope.status} onChange={e=>change('status',e.target.value)}><option value="">Tous les statuts</option>{[...new Set(query.data?.audits.map(a=>a.status))].map(status=><option key={status} value={status}>{operationalStatusEntry(status,'project_audits').label}</option>)}</select></label>
    <label className="text-sm">Type<select className={goldenInputClassName} value={scope.type} onChange={e=>change('type',e.target.value)}><option value="">Tous les types</option>{qualityReferenceOptions('audit_type').map(t=><option key={t.value} value={t.value}>{qualityReferenceLabel('audit_type',t.value)}</option>)}</select></label>
    <label className="text-sm">Auditeur<select className={goldenInputClassName} value={scope.auditor} onChange={e=>change('auditor',e.target.value)}><option value="">Tous les auditeurs</option>{[...new Set(query.data?.audits.map(a=>a.auditor))].map(a=><option key={a}>{a}</option>)}</select></label>
    <label className="text-sm">Du<P6DateInput value={scope.from} onValueChange={value=>change('from',value)}/></label><label className="text-sm">Au<P6DateInput value={scope.to} onValueChange={value=>change('to',value)}/></label>
    <label className="text-sm">Conformité<select className={goldenInputClassName} value={scope.conformity} onChange={e=>change('conformity',e.target.value)}><option value="">Toutes les évaluations</option>{Object.entries(auditAssessmentLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label className="text-sm">Version<select className={goldenInputClassName} value={scope.version} onChange={e=>change('version',e.target.value)}><option value="">Toutes les versions</option>{[...new Set(query.data?.audits.map(a=>a.version))].map(v=><option key={v}>{v}</option>)}</select></label>
    <label className="text-sm sm:col-span-2">Thème<select className={goldenInputClassName} value={scope.theme} onChange={e=>change('theme',e.target.value)}><option value="">Tous les thèmes</option>{[...new Set(query.data?.audits.flatMap(a=>a.themes.map(t=>t.name)))].map(t=><option key={t}>{t}</option>)}</select></label>
   </div></GoldenFilterPanel>,
  selector: <P6WorkflowSelector label="Vue Qualité" value={pageView} items={auditRegistryViews} onChange={next=>{if(next!==pageView)guardNavigation(()=>navigate(next));}}/>,
 }}>
  {query.isPending?<P6EmptyState title={english?'Loading audit register':'Chargement du registre Audit'} description={english?'Reading audits and permissions.':'Lecture des audits et des autorisations.'}/>:query.error?<>
   <P6EmptyState title={english?'Audit register unavailable':'Registre Audit indisponible'} description={schemaUnavailable?(english?'The audit schema does not support the structured workflow. Historical summaries remain available in the Quality overview.':'Le schéma des audits est incompatible avec le workflow structuré. Les résumés historiques restent consultables dans la vue d’ensemble Qualité.'):scopedDetail?(english?'The project audit can be consulted separately if available.':'Le dossier du projet peut être consulté séparément s’il est disponible.'):(english?'The register could not be read in this scope.':'Le registre n’a pas pu être lu dans ce périmètre.')} action={<P6Button onClick={()=>void query.refetch()}>{english?'Retry register':'Réessayer le registre'}</P6Button>}/>
   {query.error instanceof AuditRegistryReadError&&query.error.status===503&&activeTenant&&(activeTenant.id===orgId||activeTenant.slug===orgId)&&allowedModules.includes('quality')&&<AuditComplianceArrow scores={{}} referenceOnly/>}
   {scopedEvidenceHref&&<Link href={scopedEvidenceHref} prefetch={false} onClick={event=>guardReturn(event,scopedEvidenceHref)} className={goldenSecondaryButtonClassName}>{english?'Browse the procedures and evidence register':'Consulter le registre des procédures et preuves'}</Link>}
   {scopedDetail&&showAuditDetail(scopedDetail.auditId,scopedDetail.projectId,undefined,true)}
  </>:<>
   {auditId&&!query.data?.audits.some(a=>a.id===auditId)&&<p role="alert" className="text-sm">L’audit demandé n’est pas accessible dans cette organisation.</p>}
   {auditId&&query.data?.audits.some(a=>a.id===auditId)&&!selected&&<p role="status" className="text-sm">L’audit ouvert est hors des filtres actifs. Réinitialisez le périmètre ou choisissez une ligne du registre.</p>}
   {pageView==='summary'&&<>
    {selected?.themes.length?<AuditComplianceArrow context={<span className="block text-xs leading-4 text-slate-500 dark:text-slate-400">{selected.number} · {selected.projectLabel} · évaluation identifiée, pas une moyenne portefeuille</span>} themeLabels={Object.fromEntries(selected.themes.map(t=>[t.arrowKey,t.name]))} scores={Object.fromEntries(selected.themes.map(t=>[t.arrowKey,t.metrics.score]))} assessments={Object.fromEntries(selected.themes.map(t=>[t.arrowKey,t.metrics]))} onThemeSelect={key=>{const theme=selected.themes.find(t=>t.arrowKey===key);if(theme)openTheme(selected.id,theme.id);}}/>:<P6EmptyState title="Chaîne non évaluée dans ce périmètre" description="Aucun référentiel capturé accessible ne permet d’afficher une chaîne. Aucun historique n’est reconstitué."/>}
    <P6SectionCard title="Synthèse du périmètre"><P6PropertyGrid items={[{label:'Conformes',value:summary.conform},{label:'Partiellement conformes',value:summary.partial},{label:'Non conformes',value:summary.nonconform},{label:'Incomplets',value:summary.incomplete}]}/><p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Aucun score moyen entre référentiels incompatibles. Les résultats historiques restent distincts des évaluations courantes.</p><div className="mt-3"><P6Button onClick={()=>guardNavigation(()=>navigate('register'))}>Ouvrir le registre multi-projets</P6Button></div></P6SectionCard>
   </>}
   {pageView==='register'&&recordTable()}
   {pageView==='analyses'&&<><p className="text-sm text-slate-500 dark:text-slate-400">Comparaison des thèmes capturés, par audit et version. Aucun score moyen entre référentiels. {rows.filter(a=>a.historical).length} audit(s) historique(s) sans résultat capturé, exclus de cette comparaison.</p><P6DataTable label="Analyse de conformité par thème" rows={auditRegistryThemeAnalysis(rows)} exportConfig={{fileName:'p6one-analyse-themes-audits'}} columns={[
    {key:'audit',label:'N° audit',value:r=>r.audit},{key:'projectCode',label:'N° projet',value:r=>r.projectCode},{key:'projectName',label:'Intitulé projet',value:r=>r.projectName,secondary:true},
    {key:'version',label:'Version',value:r=>r.version},{key:'domain',label:'Domaine',value:r=>r.domain},{key:'theme',label:'Thème',value:r=>r.theme},
    {key:'score',label:'Score (%)',value:r=>r.metrics.score,filter:{kind:'number'},render:r=>r.metrics.score==null?'Non calculable':formatP6Percent(r.metrics.score)},
    {key:'conformity',label:'Conformité',value:r=>r.metrics.label,render:r=><P6SemanticBadge label={r.metrics.label} tone={tone(r.metrics.state)}/>},
    {key:'progress',label:'Traitées / total',value:r=>`${r.metrics.answered}/${r.metrics.total}`},
    {key:'remaining',label:'Questions restantes',value:r=>r.metrics.unanswered},
    {key:'blockers',label:'Points bloquants',value:r=>Object.values(r.metrics.blockers).reduce((sum,ids)=>sum+ids.length,0)},
    {key:'reevaluations',label:'À réévaluer',value:r=>r.metrics.reevaluations},
   ]} actions={r=><P6Button onClick={()=>openTheme(r.auditId,r.themeId)}>Ouvrir le thème</P6Button>}/></>}
   {detailPage&&<>
    {selected?<>
     <nav aria-label={english?'Related audit records':'Objets liés à l’audit'} className="flex flex-wrap items-center gap-2">
      {canOpenQuality&&<Link href={auditNonconformitiesHref(orgId,selected.projectId)} prefetch={false} onClick={event=>guardReturn(event,auditNonconformitiesHref(orgId,selected.projectId))} className={goldenSecondaryButtonClassName}>{english?'Project non-conformities':'NC du projet'} ({selected.openNcIds.length})</Link>}
      {canOpenQuality&&<Link href={auditActionsHref(orgId,selected.projectId)} prefetch={false} onClick={event=>guardReturn(event,auditActionsHref(orgId,selected.projectId))} className={goldenSecondaryButtonClassName}>{english?'Project actions':'Actions du projet'} ({selected.openActionIds.length})</Link>}
      {evidenceHref&&<Link href={evidenceHref} prefetch={false} onClick={event=>guardReturn(event,evidenceHref)} className={goldenSecondaryButtonClassName}>{english?'Procedures & evidence':'Procédures & preuves Qualité'}</Link>}
      <p className="text-sm">{selected.number} · {selected.projectLabel}</p>
     </nav>
     {showAuditDetail(selected.id,selected.projectId,selected.number)}
    </>:<P6EmptyState title={english?'No audit in this scope':'Aucun audit dans ce périmètre'} description={english?'Open an audit from the register or adjust the filters.':'Ouvrez un audit depuis le registre ou ajustez les filtres.'}/>}
   </>}
  </>}
  {(creating||editing)&&query.data&&<AuditRegistryRecordDrawer key={editing?.id??'new'} orgId={orgId} projects={query.data.projects} editing={editing??undefined} onClose={()=>{setCreating(false);setEditing(null);}} onSaved={id=>{setCreating(false);setEditing(null);void query.refetch();if(id)navigate('audit',id);}}/>}
  {discard.confirmation}
 </P6PageShell></AuditExtractionPolicy>;
}
