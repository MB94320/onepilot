'use client';
import {useState} from 'react';
import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {P6Accordion,P6Button,P6Drawer,P6EmptyState,P6KpiCard,P6KpiGrid,P6PropertyGrid,P6SectionCard,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {goldenInputClassName,goldenDatasetSelectClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {formatP6Date,formatP6DateTime,formatP6Percent} from '@/lib/p6-ui/formatters';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {projectRequirementSelection,readProjectRequirementSelection,requirementDeliverableHref,resolveProjectRequirement,resolveRequirementDeliverable} from '@/lib/projects/projectRequirementNavigation';
import {requirementCategories,requirementCriticalities,requirementTreatments,requirementConformities,requirementKpis,requirementGateLabel,type ProjectRequirement} from '@/lib/business/projectRequirements';
import {projectRequirementReadCopy,readProjectRequirementResponse} from '@/lib/projects/projectRequirementRead';
type Choice={id:string;label:string};
type Editor={value:Partial<ProjectRequirement>;initial:Partial<ProjectRequirement>};
const empty:Partial<ProjectRequirement>={title:'',description:'',acceptance_criteria:'',source_reference:'',category:'functional',criticality:'normal',company_response:'',treatment_status:'unprocessed',conformity:'unassessed',evidence_reference:'',project_comment:'',owner_resource_id:null,task_id:null,deliverable_id:null,gate_review_id:null};
export function ProjectRequirementsPanel({orgId,projectId,initialRequirementId=''}:{orgId:string;projectId:string;initialRequirementId?:string}) {
 const queryClient=useQueryClient();
 const english=useP6SelectorLanguage()==='EN';
 const tenant=useP6Tenant();
 const pathname=usePathname();
 const search=useSearchParams();
 const [,updateSelection]=useWorkspaceQuery(projectRequirementSelection);
 const [initialSelection,setInitialSelection]=useState(initialRequirementId);
 const selection=readProjectRequirementSelection(search,projectId,initialSelection);
 const setSelectedId=(id:string)=>{
  setInitialSelection('');
  updateSelection({projectRequirement:id,projectRequirementProject:id?projectId:''});
 };
 const url=`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/requirements`;
 const query=useQuery({queryKey:['project-requirements',orgId,projectId],retry:false,refetchOnMount:'always',
  queryFn:async({signal})=>readProjectRequirementResponse(await fetch(url,{signal,cache:'no-store'})),
 });
 const readCopy=projectRequirementReadCopy(query.error,english);
 const [draft,setEditor]=useState<{scope:string;record:Editor}|null>(null);const [reason,setReason]=useState('');
 const scope=`${orgId}/${projectId}`;
 const data=query.data;
 const canWrite=Boolean(query.isSuccess&&query.isFetchedAfterMount&&!query.isFetching&&data?.canWrite);
 const editor=canWrite&&draft?.scope===scope?draft.record:null;
 const selected=query.isSuccess&&query.isFetchedAfterMount?resolveProjectRequirement(selection.id,data?.requirements??[]):null;
 const value=editor?.value??selected;
 const kpi=requirementKpis(data?.requirements??[]);
 const person=(id:string|null|undefined)=>data?.people.find(row=>row.id===id)?.name??'Non renseigné';
 const lookup=(list:Choice[]|undefined,id:string|null|undefined)=>list?.find(row=>row.id===id)?.label??'Non lié';
 const sourceLocked=Boolean(value?.opportunity_id);
 function start(row?:ProjectRequirement){const initial=structuredClone(row??empty);setEditor({scope,record:{value:initial,initial:structuredClone(initial)}});setSelectedId('');setReason('');}
 function change(patch:Partial<ProjectRequirement>){setEditor(previous=>previous?.scope===scope?{...previous,record:{...previous.record,value:{...previous.record.value,...patch}}}:previous);}
 const dirty=Boolean(editor&&(JSON.stringify(editor.value)!==JSON.stringify(editor.initial)||reason.trim()));
 const valid=Boolean(reason.trim()&&(sourceLocked||(value?.title?.trim()&&value?.source_reference?.trim()&&value?.acceptance_criteria?.trim()))&&(!['compliant','not_applicable'].includes(value?.conformity??'')||(value?.company_response?.trim()&&value?.evidence_reference?.trim())));
 async function save() {
  if(!editor||!canWrite)throw Error(english?'Project write access could not be confirmed.':'Le droit d’écriture Projet n’a pas pu être confirmé.');
  const r=editor.value;
  const payload={...(r.id?{id:r.id,evaluationRevision:r.evaluation_revision}:{}),...(!r.opportunity_id?{title:r.title,description:r.description,acceptanceCriteria:r.acceptance_criteria,sourceReference:r.source_reference}:{}),category:r.category,criticality:r.criticality,companyResponse:r.company_response,treatmentStatus:r.treatment_status,conformity:r.conformity,evidenceReference:r.evidence_reference,comment:r.project_comment,ownerResourceId:r.owner_resource_id,taskId:r.task_id,deliverableId:r.deliverable_id,gateReviewId:r.gate_review_id};
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:crypto.randomUUID(),reason,payload})});
  const result=await response.json();if(!response.ok)throw Error(result.message);
  setEditor(null);setReason('');setSelectedId(result.result.id);await Promise.all([query.refetch(),queryClient.invalidateQueries({predicate:query=>['project-detail','project-governance'].includes(String(query.queryKey[0]))&&query.queryKey[2]===projectId})]);
 }
 function text(label:string,key:keyof ProjectRequirement,readonly=false,required=false) {
  return <label key={key} className="block space-y-1 text-sm"><span>{label}{required?' *':''}</span>{editor&&!readonly?<textarea className={goldenInputClassName} rows={2} value={String(value?.[key]??'')} required={required} maxLength={5000} onChange={event=>change({[key]:event.target.value})}/>:<p className="whitespace-pre-wrap">{String(value?.[key]??'')||'Non renseigné'}</p>}</label>;
 }
 function taxonomy(label:string,key:'category'|'criticality'|'treatment_status'|'conformity',choices:Record<string,string>) {
  return <label className="block space-y-1 text-sm"><span>{label}</span>{editor?<select className={goldenDatasetSelectClassName} value={value?.[key]} onChange={event=>change({[key]:event.target.value})}>{Object.entries(choices).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>:<P6SemanticBadge label={choices[value?.[key]??'']??'Non renseigné'}/>}</label>;
 }
 const linkedDelivery=value?resolveRequirementDeliverable(value,data?.deliverables??[]):null;
 const readableQuality=!tenant.loading&&!tenant.error&&!tenant.switching&&(tenant.active?.id===orgId||tenant.active?.slug===orgId)&&
  tenant.allowedModules.includes('projects')&&tenant.allowedModules.includes('quality');
 const deliveryHref=selected&&!editor&&!query.isFetching&&readableQuality
  ?requirementDeliverableHref(tenant.active?.slug??orgId,projectId,selected,data?.deliverables??[],pathname.endsWith('/qualite')?'quality':'project',search):null;
 const body=value?<div className="space-y-4">
  {sourceLocked?<p role="note" className="text-sm">Source AVV approuvée figée (révision {value.revision}). La réponse, l’évaluation, les preuves et les liens Projet restent modifiables selon vos droits, sans réécrire l’engagement initial.</p>:null}
  <P6Accordion title="Source et critères d’acceptation" defaultOpen>{text('Exigence','title',sourceLocked,true)}{text('Description','description',sourceLocked)}{text('Source client / paragraphe','source_reference',sourceLocked,true)}{text('Critères d’acceptation','acceptance_criteria',sourceLocked,true)}</P6Accordion>
  <div className="grid gap-3 sm:grid-cols-2">{taxonomy('Catégorie','category',requirementCategories)}{taxonomy('Criticité','criticality',requirementCriticalities)}{taxonomy('Prise en compte','treatment_status',requirementTreatments)}{taxonomy('Conformité','conformity',requirementConformities)}</div>
  {text('Réponse société','company_response')}{text('Preuve','evidence_reference')}{text('Commentaire / réserves','project_comment')}
  {editor?<div className="grid gap-3 sm:grid-cols-2">
   <P6SearchableSelect label="Responsable" value={value.owner_resource_id??''} options={[{value:'',label:'Non renseigné'},...(data?.people??[]).map(row=>({value:row.id,label:row.name}))]} onChange={id=>change({owner_resource_id:id||null})}/>
   <P6SearchableSelect label="Lien WBS" value={value.task_id??''} options={[{value:'',label:'Non lié'},...(data?.tasks??[]).map(row=>({value:row.id,label:row.label}))]} onChange={id=>change({task_id:id||null,deliverable_id:null,gate_review_id:null})}/>
   <P6SearchableSelect label="Livrable" value={value.deliverable_id??''} options={[{value:'',label:'Non lié'},...(data?.deliverables??[]).filter(row=>!value.task_id||row.task_id===value.task_id).map(row=>({value:row.id,label:row.label}))]} onChange={id=>change({deliverable_id:id||null,gate_review_id:null})}/>
   <P6SearchableSelect label="Gate / contrôle" value={value.gate_review_id??''} options={[{value:'',label:'Non lié'},...(data?.gates??[]).filter(row=>row.target_type==='project'||row.target_id===value.deliverable_id).map(row=>({value:row.id,label:requirementGateLabel(row.label)}))]} onChange={id=>change({gate_review_id:id||null})}/>
  </div>:<P6PropertyGrid columns={2} items={[{label:'Responsable',value:person(value.owner_resource_id)},{label:'WBS',value:lookup(data?.tasks,value.task_id)},{label:'Livrable',value:lookup(data?.deliverables,value.deliverable_id)},{label:'Gate / contrôle',value:requirementGateLabel(lookup(data?.gates,value.gate_review_id))},{label:'Évaluation',value:`Révision ${value.evaluation_revision}`},{label:'Auteur / date',value:`${value.updated_by} · ${formatP6DateTime(value.updated_at)}`}]}/>}
  {deliveryHref&&<Link href={deliveryHref} prefetch={false} className={goldenSecondaryButtonClassName}>{english?'Open linked deliverable':'Ouvrir le livrable lié'}</Link>}
  {selected?.deliverable_id&&!linkedDelivery&&<p role="status" className="text-sm">{english?'The linked deliverable could not be read in this project.':'Le livrable lié n’a pas pu être lu dans ce projet.'}</p>}
  {linkedDelivery?<P6PropertyGrid columns={2} items={[{label:'Transmission du livrable',value:linkedDelivery.validation==='SENT_TO_CLIENT'?'Transmis':'Non transmise'},{label:'Décision client du livrable',value:linkedDelivery.acceptance==='accepted'?`Accepté · ${formatP6Date(linkedDelivery.acceptance_date)}`:linkedDelivery.acceptance==='rejected'?'Refusé':linkedDelivery.acceptance==='accepted_with_reserve'?'Accepté avec réserves':'Aucune décision'},{label:'Preuve du livrable',value:linkedDelivery.evidence||'Non renseignée'}]}/>:null}
 </div>:null;
 return <P6SectionCard title="Exigences Projet — registre canonique" description="Les mêmes exigences AVV sont suivies jusqu’aux contrôles et à l’acceptation. Une conformité Projet ne vaut pas validation industrielle ou accord client.">
  {query.error?<P6EmptyState title={readCopy.title} description={readCopy.description} action={<>
    <P6Button loading={query.isFetching} onClick={()=>void query.refetch()}>{readCopy.retry}</P6Button>
    {selection.requested&&<P6Button onClick={()=>setSelectedId('')}>{readCopy.back}</P6Button>}
   </>}/>:!query.isFetchedAfterMount||query.isPending?<p role="status">{readCopy.loading}</p>:<>
   <P6KpiGrid><P6KpiCard label="Total" value={kpi.total}/><P6KpiCard label="Analysées" value={kpi.analyzed}/><P6KpiCard label="Conformes" value={kpi.compliant}/><P6KpiCard label="Critiques ouvertes" value={kpi.criticalOpen} tone={kpi.criticalOpen?'danger':'neutral'}/></P6KpiGrid>
   <P6PropertyGrid items={[{label:'Partielles',value:kpi.partial},{label:'Non conformes',value:kpi.nonCompliant},{label:'Non applicables',value:kpi.notApplicable},{label:'Non traitées',value:kpi.unprocessed},{label:'Taux de couverture',value:formatP6Percent(kpi.coverage)},{label:'Taux de conformité',value:formatP6Percent(kpi.conformity)}]}/>
   <p className="text-xs">Couverture = analysées / total. Conformité = conformes / total applicable ; non évaluées et partielles restent au dénominateur. Sans exigence applicable : non disponible, jamais zéro inventé.</p>
   <P6DataTable canExport={false} canCopy={false} label="Exigences et traçabilité" rows={data?.requirements??[]} toolbarActions={canWrite?<P6Button onClick={()=>start()}>Créer une exigence</P6Button>:null} columns={[
    {key:'code',label:'ID',value:row=>row.code},{key:'source',label:'Source / paragraphe',value:row=>row.source_reference},{key:'title',label:'Exigence client',value:row=>row.title},{key:'category',label:'Catégorie',value:row=>requirementCategories[row.category]},{key:'criticality',label:'Criticité',value:row=>requirementCriticalities[row.criticality],render:row=><P6SemanticBadge label={requirementCriticalities[row.criticality]} tone={row.criticality==='critical'?'danger':row.criticality==='major'?'warning':'neutral'}/>},
    {key:'response',label:'Réponse société',value:row=>row.company_response},{key:'treatment',label:'Prise en compte',value:row=>requirementTreatments[row.treatment_status]},{key:'conformity',label:'Conformité',value:row=>requirementConformities[row.conformity],render:row=><P6SemanticBadge label={requirementConformities[row.conformity]} tone={row.conformity==='compliant'?'success':row.conformity==='non_compliant'?'danger':row.conformity==='partial'?'warning':'neutral'}/>},{key:'evidence',label:'Preuve',value:row=>row.evidence_reference},{key:'owner',label:'Responsable',value:row=>person(row.owner_resource_id)},{key:'comment',label:'Commentaire',value:row=>row.project_comment},{key:'wbs',label:'WBS',value:row=>lookup(data?.tasks,row.task_id)},{key:'delivery',label:'Livrable',value:row=>lookup(data?.deliverables,row.deliverable_id)},{key:'gate',label:'Gate',value:row=>requirementGateLabel(lookup(data?.gates,row.gate_review_id))},
   ]} actions={row=><P6Button onClick={()=>setSelectedId(row.id)}>Voir</P6Button>}/>
  </>}
  {selection.requested&&!editor&&!selected&&query.isSuccess&&query.isFetchedAfterMount&&!query.isFetching&&<P6EmptyState
   title={english?'Requirement unavailable':'Exigence indisponible'}
   description={english?'The requirement is outside the current authorized Project register.':'L’exigence est indisponible dans le registre Projet autorisé.'}
   action={<P6Button onClick={()=>setSelectedId('')}>{english?'Back to requirements':'Retour aux exigences'}</P6Button>}/>}
  {(editor||selected)?<P6Drawer title={editor?(editor.value.id?'Modifier l’évaluation':'Créer une exigence'):selected!.title} subtitle={value?.code??'Exigence Projet'} onClose={()=>{setEditor(null);setSelectedId('');}} size="large" expandable>
   {editor?<P6BusinessForm dirty={dirty} valid={valid} onSave={save} onCancel={()=>setEditor(null)}>{body}<label className="block space-y-1 text-sm"><span>Motif *</span><input className={goldenInputClassName} required value={reason} maxLength={2000} onChange={event=>setReason(event.target.value)}/></label></P6BusinessForm>:<>{canWrite&&selected?<P6Button onClick={()=>start(selected)}>Modifier l’évaluation</P6Button>:<p role="note">Lecture seule selon vos droits ou l’état clôturé/archivé du projet.</p>}{body}</>}
  </P6Drawer>:null}
 </P6SectionCard>;
}
