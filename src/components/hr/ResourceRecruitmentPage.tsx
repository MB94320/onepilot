'use client';
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {use} from 'react';
import {useQuery} from '@tanstack/react-query';
import {BriefcaseBusiness,Users,Clock3,AlertTriangle} from 'lucide-react';
import {Bar,BarChart,CartesianGrid,ResponsiveContainer} from 'recharts';
import {P6ChartTooltip as Tooltip,P6ChartXAxis as XAxis,P6ChartYAxis as YAxis} from '@/components/p6/P6ChartFormatting';
import {BusinessWorkflowNav} from '@/components/layout/BusinessLocalNav';
import PageTutorial from '@/components/ui/PageTutorial';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {P6KpiGrid,P6PageShell,P6PageHeader,P6ActionMenu,P6FilterBar,P6Button,P6EmptyState,P6EntityCard,P6Loading,P6PropertyGrid,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {P6Kanban} from '@/components/p6/P6Kanban';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {createClient} from '@/lib/supabase/client';
import {useAuth} from '@/lib/AuthContext';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {recruitmentAge,recruitmentAlerts,recruitmentHasRecordedTrial,recruitmentAnalytics,recruitmentStageTone,recruitmentScope,recruitmentOnboardingHandoff,recruitmentPipeline,recruitmentResourceHandoff,recruitmentSelection,recruitmentStageLabels,recruitmentTerminal,type RecruitmentRecord} from '@/lib/hr/resourceRecruitment';
import {ResourceDataTable} from './ResourceDataTable';
import {ResourceKpiCard} from './ResourceKpiCard';
import {ResourceChartCard} from './ResourceChartCard';
import {useResourceCapabilities} from './ResourceCapabilities';
import {referenceOptions} from '@/lib/p6-ui/referenceOptionLabel';
import {formatP6Date,p6MeasuredNumber} from '@/lib/p6-ui/formatters';
import {p6ChartColors} from '@/lib/p6-ui/chartStyle';
import {goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import {ResourceRecruitmentEditor} from './ResourceRecruitmentEditor';

type Reference={id:string;employee_id?:string;status?:string;archived_at?:string|null;title?:string;full_name?:string|null;employee_number?:string|null;start_date?:string|null;end_date?:string|null;probation_start_date?:string|null;probation_end_date?:string|null};
type ApplicationPresentation=RecruitmentRecord&{needTitle:unknown;manager:string|undefined;recruiter:string|undefined;age:number|null;alerts:string[]};
export type ResourceRecruitmentData={organization:{id:string;name:string};userId:string;requisitions:RecruitmentRecord[];applications:RecruitmentRecord[];employees:Reference[];contracts:Reference[];onboarding:Reference[];needs:Reference[]};
const db=createClient();
const label=(row:RecruitmentRecord)=>recruitmentStageLabels[String(row.stage??row.status)]??'État non disponible';
const text=(value:unknown)=>typeof value==='string'&&value.trim()?value:'Non renseigné';
async function loadData(reference:string,actor:string):Promise<ResourceRecruitmentData>{
 const user=await db.auth.getUser();if(user.error||user.data.user?.id!==actor)throw Error('Votre session n’est plus disponible. Reconnectez-vous normalement.');
 const base=db.from('organizations').select('id,name');const org=await (/^[a-f0-9-]{36}$/i.test(reference)?base.eq('id',reference):base.eq('slug',reference)).single();
 if(org.error||!org.data)throw Error('Le périmètre n’est pas accessible.');
 const rows=async<T extends {id:string}>(table:string,columns:string)=>resourcePagedCollection<T>(async(from,to)=>{const result=await db.from(table as never).select(columns,{count:'exact'}).eq('organization_id',org.data.id).order('id').range(from,to);return {data:result.data as unknown as T[]|null,count:result.count,error:result.error};},row=>row.id);
 const referenceData=async()=>{
  const result=await db.rpc('p6one_hr_recruitment_references' as never,{p_organization_id:org.data.id} as never);
  if(result.error){
   if(result.status!==404||result.error.code!=='PGRST202'||!/function\s+(?:public\.)?p6one_hr_recruitment_references\s*\(/i.test(result.error.message)){
    throw Error('Les références du recrutement ne sont pas accessibles dans votre périmètre.');
   }
   const [employees,contracts,onboarding]=await Promise.all([
    rows<Reference>('hr_employee_overview','id,full_name,employee_number'),
    rows<Reference>('hr_employee_contracts','id,employee_id,start_date,end_date,probation_start_date,probation_end_date,status'),
    rows<Reference>('hr_onboarding_plans','id,employee_id,start_date,end_date:target_end_date,status,archived_at'),
   ]);
   return {employees,contracts,onboarding};
  }
  const value=result.data as (Pick<ResourceRecruitmentData,'employees'|'contracts'|'onboarding'>&{organizationId:string})|null;
  if(value?.organizationId!==org.data.id||[value.employees,value.contracts,value.onboarding].some(items=>!Array.isArray(items)||items.some(item=>!item||typeof item.id!=='string'))){
   throw Error('Les références du recrutement n’ont pas pu être confirmées. Rechargez la page.');
  }
  return {employees:value.employees,contracts:value.contracts,onboarding:value.onboarding};
 };
 const [requisitions,applications,references,needs]=await Promise.all([
  rows<RecruitmentRecord>('hr_recruitment_requisitions','*'),rows<RecruitmentRecord>('hr_recruitment_applications','*'),
  referenceData(),rows<Reference>('project_staffing_needs','id,title'),
 ]);
 return {organization:org.data,userId:user.data.user.id,requisitions,applications,...references,needs};
}
export function ResourceRecruitmentPage({params}:{params:Promise<{orgId:string}>}){
 const {orgId}=use(params),cap=useResourceCapabilities();
 const {rawUser,isLoadingAuth}=useAuth();
 const actor=rawUser?.id;
 const [context,setContext]=useWorkspaceQuery({view:'applications',record:'',kind:'application',draft:'',resource:'',onboarding:'',scopeNeed:'all',scopeManager:'all',scopeRecruiter:'all',scopeStage:'all',scopeSearch:''},{scopeNeed:'recruit_need',scopeManager:'recruit_manager',scopeRecruiter:'recruit_recruiter',scopeStage:'recruit_stage',scopeSearch:'recruit_search',view:'recruit_view',record:'recruit_record',kind:'recruit_kind',draft:'recruit_draft',resource:'recruit_resource',onboarding:'recruit_onboarding'});
 const query=useQuery({queryKey:['rh-recruitment',orgId,actor],enabled:Boolean(actor),queryFn:()=>actor?loadData(orgId,actor):Promise.reject(Error('Votre session n’est plus disponible.'))});
 if(isLoadingAuth||query.isLoading)return <P6Loading label="Chargement du recrutement autorisé…"/>;
 if(query.error||!query.data)return <P6EmptyState title="Recrutement indisponible" description={query.error?.message??'Le périmètre complet n’est pas accessible.'} action={<P6Button onClick={()=>void query.refetch()}>Réessayer</P6Button>}/>;
 const data=query.data,today=new Date(),iso=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
 const people=new Map(data.employees.map(person=>[person.id,person.full_name??person.employee_number??'Ressource non renseignée'])),needs=new Map(data.requisitions.map(req=>[req.id,req]));
 const allApplications:ApplicationPresentation[]=data.applications.map(row=>({...row,needTitle:needs.get(String(row.requisition_id))?.title,manager:people.get(String(needs.get(String(row.requisition_id))?.manager_employee_id)),recruiter:people.get(String(needs.get(String(row.requisition_id))?.recruiter_employee_id)),age:recruitmentAge(row.created_at,today),alerts:recruitmentAlerts(row,iso)}));
 const scoped=recruitmentScope(data.requisitions,allApplications,{need:context.scopeNeed,manager:context.scopeManager,recruiter:context.scopeRecruiter,stage:context.scopeStage,search:context.scopeSearch}),applications=scoped.applications;
 const scopeActive=!!context.scopeSearch.trim()||[context.scopeNeed,context.scopeManager,context.scopeRecruiter,context.scopeStage].some(value=>value!=='all');
 const managers=[...new Set(data.requisitions.map(row=>String(row.manager_employee_id??'')).filter(Boolean))],recruiters=[...new Set(data.requisitions.map(row=>String(row.recruiter_employee_id??'')).filter(Boolean))];
 const active=applications.filter(row=>!recruitmentTerminal.has(String(row.stage))),alertRows=active.filter(row=>row.alerts.length),trialRows=applications.filter(recruitmentHasRecordedTrial);
 const kind=context.kind==='requisition'?'requisition':'application',records=kind==='requisition'?data.requisitions:data.applications,{selected,creating}=recruitmentSelection(records,context.record,context.draft);
 const open=(kind:'requisition'|'application',record:string)=>setContext({kind,record,draft:record==='new'?crypto.randomUUID():'',resource:'',onboarding:''});
 const {pipeline,sources,unknownStages}=recruitmentAnalytics(applications);
 const needOptions=referenceOptions(data.requisitions.map(item=>({id:item.id,name:String(item.title)})));
 const boardGroups=unknownStages.length?[...recruitmentPipeline,{key:'unknown',label:'Étape à qualifier',stages:unknownStages}]:recruitmentPipeline;
 return <P6PageShell composition={{
  header: <P6PageHeader title="Recrutement & parcours candidat" subtitle={'Besoins autorisés, évaluations distinctes et arrivée · '+data.organization.name} helpAction={<> <PageTutorial compact title="Piloter un recrutement" description="Le parcours enregistre les décisions humaines et leurs preuves ; aucune décision d’emploi ni identité n’est créée automatiquement." objectives={['Autoriser un besoin indépendamment.','Séparer préqualification, entretiens métier, RH et décision.','Rattacher les ressources et contrats canoniques.']} steps={[{title:'Préparer',description:'Créer le besoin et sa fiche de poste puis obtenir une approbation indépendante.'},{title:'Évaluer',description:'Consigner les entretiens, leurs comptes rendus et les acteurs distincts.'},{title:'Accompagner',description:'Tracer la proposition, sa réponse et les liens Contrat / Onboarding / Essai.'}]}/> </>} actions={<><P6Button disabled={!cap.canWrite} onClick={()=>open('requisition','new')}>Nouveau besoin</P6Button><P6Button variant="primary" disabled={!cap.canWrite||!data.requisitions.some(row=>row.status==='open')} onClick={()=>open('application','new')}>Nouvelle candidature</P6Button></>}/>,
  form: (creating||selected)&&<ResourceRecruitmentEditor key={kind+'-'+(selected?.id??context.draft)+'-'+(selected?.version??'new')}
   kind={kind} row={selected} requestId={context.draft} handoffResourceId={context.resource} handoffOnboardingId={context.onboarding} data={data}
   onResourceCreated={async employeeId=>{
    setContext({resource:employeeId});const result=await query.refetch();
    if(result.error||!result.data)throw Error('La ressource est créée ; rechargez le dossier pour relire son contrat.');
    return recruitmentResourceHandoff(result.data.employees,result.data.contracts,employeeId);
   }}
   onOnboardingCreated={async(planId,employeeId)=>{
    setContext({onboarding:planId});const result=await query.refetch();
    if(result.error||!result.data)throw Error('Le plan est enregistré ; rechargez le dossier pour le relire.');
    return recruitmentOnboardingHandoff(result.data.onboarding,planId,employeeId);
   }}
   onClose={()=>setContext({record:'',draft:'',resource:'',onboarding:''})}
   onSaved={async savedId=>{
    const result=await query.refetch();if(result.error)throw Error('La relecture n’a pas abouti.');
    setContext({kind,record:savedId,draft:'',resource:'',onboarding:'',view:kind==='application'?'applications':'requisitions'});
   }}/>,
  kpis: <P6KpiGrid><ResourceKpiCard label="Besoins ouverts" value={scoped.requisitions.filter(row=>row.status==='open').length} description="Approuvés puis ouverts." icon={BriefcaseBusiness}/><ResourceKpiCard label="Candidatures en cours" value={active.length} description="Hors parcours terminés." icon={Users}/><ResourceKpiCard label="Actions à traiter" meaning="review" value={alertRows.length} description="Action manquante ou échue." icon={AlertTriangle}/><ResourceKpiCard label="Essais en cours" value={trialRows.filter(row=>row.stage==='trial').length} description="Rattachés aux contrats." icon={Clock3}/></P6KpiGrid>,
  scope: <P6FilterBar search={context.scopeSearch} onSearch={scopeSearch=>setContext({scopeSearch})} resultCount={context.view==='requisitions'?scoped.requisitions.length:context.view==='trials'?trialRows.length:context.view==='alerts'?alertRows.length:applications.length} totalCount={context.view==='requisitions'?data.requisitions.length:context.view==='trials'?allApplications.filter(recruitmentHasRecordedTrial).length:context.view==='alerts'?allApplications.filter(row=>!recruitmentTerminal.has(String(row.stage))&&row.alerts.length).length:data.applications.length} active={scopeActive} onReset={()=>setContext({scopeNeed:'all',scopeManager:'all',scopeRecruiter:'all',scopeStage:'all',scopeSearch:''})}>
   <select aria-label="Besoin du recrutement" className={goldenDatasetSelectClassName} value={context.scopeNeed} onChange={e=>setContext({scopeNeed:e.target.value})}><option value="all">Tous les besoins</option>{needOptions.map(row=><option key={row.id} value={row.id}>{row.label}</option>)}</select>
   <select aria-label="Manager du recrutement" className={goldenDatasetSelectClassName} value={context.scopeManager} onChange={e=>setContext({scopeManager:e.target.value})}><option value="all">Tous les managers</option>{managers.map(id=><option key={id} value={id}>{people.get(id)??'Ressource non renseignée'}</option>)}</select>
   <select aria-label="Recruteur du périmètre" className={goldenDatasetSelectClassName} value={context.scopeRecruiter} onChange={e=>setContext({scopeRecruiter:e.target.value})}><option value="all">Tous les recruteurs</option>{recruiters.map(id=><option key={id} value={id}>{people.get(id)??'Ressource non renseignée'}</option>)}</select>
   <select aria-label="Étape du recrutement" className={goldenDatasetSelectClassName} value={context.scopeStage} onChange={e=>setContext({scopeStage:e.target.value})}><option value="all">Toutes les étapes</option>{[...new Set(data.applications.map(row=>String(row.stage)))].map(stage=><option key={stage} value={stage}>{recruitmentStageLabels[stage]??'Étape non renseignée ou historique'}</option>)}</select>
  </P6FilterBar>,
  selector: <div className="space-y-3">
   <BusinessWorkflowNav/>
   <P6WorkflowSelector presentation="segmented" label="Espace Recrutement" value={context.view} onChange={view=>setContext({view})} items={[{key:'applications',label:'Candidatures'},{key:'requisitions',label:'Besoins & postes'},{key:'trials',label:'Périodes d’essai'},{key:'analytics',label:'Analyses'},{key:'alerts',label:'À traiter'}]}/>
  </div>,
 }}>
  {context.view==='requisitions'?<ResourceDataTable label="Besoins de recrutement" rows={scoped.requisitions} contextKey="rh-recruitment-needs" onSelect={row=>open('requisition',row.id)} columns={[{key:'title',label:'Poste',value:row=>text(row.title)},{key:'status',label:'Statut',value:label,render:row=><P6SemanticBadge label={label(row)} tone={recruitmentStageTone(row.stage??row.status)}/>},{key:'manager',label:'Manager',value:row=>people.get(String(row.manager_employee_id))??'Non renseigné'},{key:'recruiter',label:'Recruteur',value:row=>people.get(String(row.recruiter_employee_id))??'Non renseigné'},{key:'rounds',label:'Entretiens métier',value:row=>p6MeasuredNumber(row.technical_rounds),filter:{kind:'number'}},{key:'staffing',label:'Besoin Staffing lié',value:row=>data.needs.find(need=>need.id===row.staffing_need_id)?.title??null,secondary:true},{key:'job',label:'Fiche de poste',value:row=>text(row.job_description),secondary:true}]} actions={row=><P6ActionMenu label={text(row.title)} onView={()=>open('requisition',row.id)}/>} exportConfig={{fileName:'rh-recrutement-besoins'}}/>:
   context.view==='analytics'&&!applications.length?<P6EmptyState title="Aucune candidature dans ce périmètre" description="Aucun dossier ne correspond aux filtres actifs. Ajustez le périmètre pour consulter les analyses."/>:context.view==='analytics'?<P6ChartGrid>{[{title:'Répartition du pipeline',rows:pipeline},{title:'Origine des candidatures',rows:sources}].map(chart=><ResourceChartCard key={chart.title} title={chart.title} description="Comptage des dossiers du périmètre sélectionné, dans l’organisation active ; aucun taux de sélection supposé." config={{type:'bar',data:chart.rows,nameKey:'name',series:[{key:'value',label:'Dossiers',color:p6ChartColors.indigo}],}} pointLabel="catégorie(s)"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart.rows}><CartesianGrid stroke="var(--p6-table-border)" vertical={false}/><XAxis dataKey="name"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="value" name="Dossiers" fill={p6ChartColors.indigo}/></BarChart></ResponsiveContainer></ResourceChartCard>)}</P6ChartGrid>:
   <ResourceDataTable label={context.view==='trials'?'Périodes d’essai liées':context.view==='alerts'?'Recrutement à traiter':'Candidatures'} rows={context.view==='trials'?trialRows:context.view==='alerts'?alertRows:applications} contextKey={'rh-recruitment-'+context.view} onSelect={row=>open('application',row.id)} minWidthClassName="min-w-[1600px]" stickyActions
    columns={[{key:'need',label:'Réf besoin / poste',value:row=>text(row.needTitle)},{key:'candidate',label:'Candidat',value:row=>text(row.candidate_name)},{key:'source',label:'Source',value:row=>text(row.source)},{key:'stage',label:'Étape',value:label,render:row=><P6SemanticBadge label={label(row)} tone={recruitmentStageTone(row.stage??row.status)}/>},{key:'recruiter',label:'Recruteur',value:row=>row.recruiter},{key:'manager',label:'Manager',value:row=>row.manager},{key:'contact',label:'Dernier contact',value:row=>row.last_contact_on as string|null,filter:{kind:'date'},secondary:true},{key:'action',label:'Prochaine action',value:row=>text(row.next_action)},{key:'due',label:'Date prochaine action',value:row=>row.next_action_on as string|null,filter:{kind:'date'}},{key:'available',label:'Disponibilité déclarée',value:row=>row.available_from as string|null,filter:{kind:'date'},secondary:true},{key:'location',label:'Localisation',value:row=>row.location as string|null,secondary:true},{key:'decision',label:'Décision',value:row=>({go:'GO',nogo:'NOGO',reserve:'Réserve'} as Record<string,string>)[String(row.decision)]??null,secondary:true},{key:'age',label:'Âge dossier (j)',value:row=>row.age,filter:{kind:'number'},secondary:true},{key:'trial',label:'Fin essai · contrat',value:row=>row.trial_end_on as string|null,filter:{kind:'date'},secondary:context.view!=='trials'},{key:'alerts',label:'Alertes',value:row=>row.alerts.join(' · ')||null,secondary:true}]}
    actions={row=><P6ActionMenu label={text(row.candidate_name)} onView={()=>open('application',row.id)}/>}
    renderCard={row=><article className="min-w-0 space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700"><div className="flex justify-between gap-2"><h3 className="text-sm font-semibold">{text(row.candidate_name)}</h3><P6ActionMenu label={text(row.candidate_name)} onView={()=>open('application',row.id)}/></div><p className="text-xs">{text(row.needTitle)}</p><P6SemanticBadge label={label(row)} tone={recruitmentStageTone(row.stage??row.status)}/><p className="text-xs">{text(row.next_action)} · {formatP6Date(row.next_action_on as string|null)}</p>{row.alerts.length>0&&<p className="text-xs text-amber-700 dark:text-amber-300">{row.alerts.join(' · ')}</p>}</article>}
    renderBoard={rows=><div className="min-w-0 overflow-x-auto p-3"><P6Kanban label="Parcours des candidatures" columns={boardGroups.map(group=>({key:group.key,label:group.label,rows:rows.filter(row=>group.stages.includes(String(row.stage)))}))} renderCard={row=><P6EntityCard title={text(row.candidate_name)} description={text(row.needTitle)} onView={()=>open('application',row.id)}><P6SemanticBadge label={label(row)} tone={recruitmentStageTone(row.stage??row.status)}/><P6PropertyGrid columns={2} items={[{label:'Prochaine action',value:text(row.next_action)},{label:'Échéance',value:formatP6Date(row.next_action_on as string|null)},{label:'Recruteur',value:text(row.recruiter)}]}/>{row.alerts.length>0&&<p className="text-xs text-amber-700 dark:text-amber-300">{row.alerts.join(' · ')}</p>}</P6EntityCard>}/></div>}
    exportConfig={{fileName:'rh-recrutement-candidatures'}} legend="Données confidentielles : permission Ressources/ADMIN et READ requises ; les transitions utilisent les décisions serveur. READ ne donne aucun droit d’export."/>}
  {context.record&&!creating&&!selected&&<P6EmptyState title="Dossier inaccessible" description="Le dossier demandé n’est pas disponible dans votre périmètre autorisé." action={<P6Button onClick={()=>setContext({record:''})}>Revenir au registre</P6Button>}/>}
 </P6PageShell>;
}
