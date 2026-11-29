"use client";

import { useRef, useState } from "react";
import Link from 'next/link';
import { UnconfirmedPlanningMutation, deliverableMutationMatches, mutateProjectRecord } from "@/lib/projects/projectMutations";
import {P6Button} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {deliverableFormEn,qualityDeliverableStatusLabel} from '@/components/quality/qualityDeliverablesCopy';
import {deliverableReadDecision} from '@/lib/projects/deliverableReadDecision';
import {DELIVERY_WORKFLOW_FIELDS} from '@/lib/projects/projectMutationContract';
import {milestoneDateIssue,planningDateOutsideProject} from '@/lib/projects/planningRecord';
import { GoldenDrawer, goldenInputClassName } from "@/components/golden/GoldenPage";
import { GoldenFormActions, GoldenFormError } from "@/components/golden/GoldenForms";
import { GoldenFormSection } from "@/components/golden/GoldenPage";
import {useP6CanonicalDirtyGuard} from "@/components/p6/useP6DirtyGuard";
import {P6DateInput} from "@/components/p6/P6DateInput";
import {useQuery} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {P6SemanticBadge} from '@/components/p6/P6BusinessBadge';
import {projectFieldOptions} from '@/lib/projects/projectFieldReferences';
import {projectStatusSemantic} from '@/lib/projects/projectSemantics';
import {groupBusinessFormFields} from '@/lib/p6-ui/formSections';
import {qualityReferenceOptions,qualityReferenceLabel,qualityFieldReferences,riskStrategyOptions,riskScore,riskCriticalityEntry,semanticEntry,type QualityReference} from '@/lib/business/taxonomies';

type Field = { key: string; label: string; type?: "number" | "date" | "textarea"; options?: string[]; min?: number; max?: number;reference?:QualityReference;readonly?:string };
const field = (key: string, label: string, extra: Omit<Field,"key"|"label"> = {}): Field => ({key,label,...extra});
function businessReadonlyLabel(key:string,value:string){if(!value)return 'Non renseigné';return key==='quality_status'||key==='acceptance_decision'?semanticEntry(value)?.label??projectStatusSemantic(value).label:value;}
const identity = [field("code","Référence",{readonly:'Référence déjà attribuée : elle reste immuable. Modifiez les données métier sans renuméroter l’objet.'}),field("description","Description",{type:"textarea"})];
const owner = [field("owner_name","Responsable")];
const lifecycle = [field("status","Statut")];
const actionFields = [field("title","Action"),...identity,...owner,...lifecycle,field("priority","Priorité",{options:["low","normal","high","critical"]}),field("action_category","Type d’action"),field("origin_type","Origine"),field("origin_reference","Référence d’origine"),field("contributors_text","Contributeurs"),field("opened_at","Ouverture",{type:"date"}),field("due_date","Échéance",{type:"date"}),field("replanned_due_date","Échéance replanifiée",{type:"date"}),field("actual_completion_date","Clôture réelle",{type:"date"}),field("progress_percent","Avancement (%)",{type:"number",min:0,max:100}),...[["expected_result","Résultat attendu"],["actual_result","Résultat obtenu"],["impact","Impact"],["root_cause","Cause racine"],["proof_reference","Preuve"],["effectiveness_status","Statut d’efficacité"],["effectiveness_comment","Commentaire d’efficacité"],["closure_comment","Commentaire de clôture"],["comments","Commentaires"]].map(([key,label])=>field(key,label,{type:"textarea"})),field("effectiveness_review_date","Revue d’efficacité",{type:"date"})];
export const projectEditableFields = {
  project_actions: actionFields,
  project_milestones: [field("name","Jalon"),...identity,...owner,...lifecycle,field("milestone_type","Type"),field("planned_date","Date planifiée",{type:"date"}),field("forecast_date","Date prévisionnelle",{type:"date"}),field("actual_date","Date réelle",{type:"date"})],
  project_deliverables: [field("name","Livrable"),...identity,...owner,...lifecycle,field("deliverable_type","Type"),field("quality_status","Statut qualité"),...[["planned_date","Planifié"],["replanned_date","Replanifié"],["actual_delivery_date","Livré"],["accepted_date","Accepté"]].map(([key,label])=>field(key,label,{type:"date"})),...[["acceptance_criteria","Critères d’acceptation"],["acceptance_decision","Décision d’acceptation"],["acceptance_comment","Commentaire d’acceptation"],["approver_name","Approbateur"],["evidence_url","Preuve"],["rejection_reason","Motif de rejet"]].map(([key,label])=>field(key,label,{type:"textarea"}))],
  project_risks: [field("title","Risque"),...identity,...owner,...lifecycle,field("category","Catégorie"),field("risk_type","Type"),field("probability","Probabilité",{type:"number",min:1,max:4}),field("impact","Impact",{type:"number",min:1,max:4}),field("residual_probability","Probabilité résiduelle",{type:"number",min:1,max:4}),field("residual_impact","Impact résiduel",{type:"number",min:1,max:4}),field("revenue_impact_amount","Impact chiffre d’affaires (€)",{type:"number"}),field("cost_impact_amount","Impact coût (€)",{type:"number"}),field("schedule_impact_days","Impact délai (jours)",{type:"number"}),field("response_strategy","Stratégie"),field("review_date","Prochaine revue",{type:"date"}),field("trigger_condition","Condition de déclenchement",{type:"textarea"}),field("mitigation_plan","Plan de réduction",{type:"textarea"}),field("contingency_plan","Plan de contingence",{type:"textarea"})],
  project_nonconformities: [field("title","Non-conformité"),...identity,...owner,...lifecycle,field("nonconformity_type","Type"),field("severity","Gravité"),field("detected_at","Détectée le",{type:"date"}),field("due_date","Échéance",{type:"date"}),field("closed_at","Clôturée le",{type:"date"}),field("recurrence_count","Récurrence",{type:"number",min:0}),field("analysis_method","Méthode d’analyse"),field("impact_description","Impact",{type:"textarea"}),field("containment_action","Action conservatoire",{type:"textarea"}),field("root_cause","Cause racine",{type:"textarea"}),field("correction_action","Correction",{type:"textarea"}),field("corrective_action","Action corrective",{type:"textarea"}),field("preventive_action","Action préventive",{type:"textarea"}),field("effectiveness_status","Statut d’efficacité"),field("effectiveness_date","Contrôle d’efficacité",{type:"date"}),field("effectiveness_comment","Commentaire d’efficacité",{type:"textarea"}),field("evidence_url","Preuve",{type:"textarea"})],
  project_task_assignments: [field("resource_name","Ressource"),field("assignment_role","Rôle"),field("assignment_status","Statut d’affectation"),field("start_date","Début",{type:"date"}),field("end_date","Fin",{type:"date"}),field("allocation_percent","Allocation (1 = 100 %)",{type:"number",min:0,max:2}),field("planned_hours","Charge prévue (h)",{type:"number",min:0}),field("actual_hours","Charge réelle (h)",{type:"number",min:0}),field("planned_hourly_cost","Coût horaire prévu",{type:"number",min:0}),field("actual_hourly_cost","Coût horaire réel",{type:"number",min:0})],
  project_audit_responses: [field("answer","Résultat",{options:["yes","no","na"]}),field("score","Score (%)",{type:"number",min:0,max:100}),field("comment","Commentaire",{type:"textarea"}),field("evidence_reference","Référence de preuve",{type:"textarea"})],
} satisfies Record<string,Field[]>;
export type ProjectEditableTable = keyof typeof projectEditableFields;

function governedField(table:ProjectEditableTable,item:Field,current:unknown):Field {const reference=qualityFieldReferences[table]?.[item.key],projectOptions=projectFieldOptions(table,item.key,current);return reference?{...item,reference,options:qualityReferenceOptions(reference).map(option=>option.value)}:projectOptions?{...item,options:projectOptions.map(option=>option.value)}:item;}

/** Only declared business columns are mutable. Tenant, project and object identity are immutable. */
export default function ProjectEntityForm({table,row,organizationId,projectId,projectWindow,canSave,onClose,onSaved,onVerifiedDeliverable,onVerifiedMilestone,auditResponseHref}: Readonly<{
 table:ProjectEditableTable;row:Record<string,unknown>;organizationId:string;projectId:string;canSave:boolean;onClose:()=>void;onSaved:()=>void;
 projectWindow?:{start_date?:unknown;end_date?:unknown};
 onVerifiedDeliverable?:(row:Record<string,unknown>)=>void;
 onVerifiedMilestone?:(row:Record<string,unknown>)=>void;
 auditResponseHref?:string|null;
}>) {
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const [changes,setChanges]=useState<Record<string,string>>({});
 const [error,setError]=useState(""); const [saving,setSaving]=useState(false);
 const inFlight=useRef(false);
 const [versionConflict,setVersionConflict]=useState(false);
 const [unconfirmed,setUnconfirmed]=useState<Parameters<typeof deliverableMutationMatches>[0]|null>(null);
 const deliveryEnglish=table==='project_deliverables'&&english?deliverableFormEn:null;
 const versioned=table==='project_deliverables'||table==='project_milestones';
 const cannotVerify=table==='project_milestones'
  ?text('La mise à jour du jalon n’a pas pu être vérifiée. Relisez cette fiche avant toute nouvelle modification.','The milestone update could not be verified. Check the stored record before making further changes.')
  :text('La mise à jour du livrable n’a pas pu être vérifiée. Relisez cette fiche avant toute nouvelle modification.','The deliverable update could not be verified. Check the stored record before making further changes.');
 const fieldsLocked=saving||Boolean(unconfirmed)||versionConflict;
 const deliveryControlled=new Set<string>(DELIVERY_WORKFLOW_FIELDS);
 const fields:Field[]=projectEditableFields[table].map(item=>{const governed=governedField(table,item,changes[item.key]??row[item.key]);if(deliveryEnglish){
   const label=deliveryEnglish.fields[item.key as keyof typeof deliveryEnglish.fields]??item.label;
   return {...governed,label,readonly:item.key==='code'?deliveryEnglish.referenceLocked:
    deliveryControlled.has(item.key)?item.key==='quality_status'?deliveryEnglish.qualityLocked:deliveryEnglish.workflowLocked:governed.readonly};
   }
   return table==='project_deliverables'&&deliveryControlled.has(item.key)?{...governed,...(item.key==='quality_status'?{label:'Ancien statut qualité (historique)'}:{}),readonly:item.key==='quality_status'?'Valeur historique, distincte des contrôles internes courants. Consultez Livrables · contrôles pour l’état réel.':'Piloté par les contrôles, la transmission et la décision client historisée. Utilisez Livrables · contrôles.'}:governed;});
 const governedOwner=['project_risks','project_milestones','project_deliverables'].includes(table);
 const people=useQuery<{people:{id:string;name:string}[]}>({queryKey:['project-staffing',organizationId,projectId],enabled:governedOwner,retry:false,queryFn:async({signal})=>{const response=await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/staffing`,{signal,cache:'no-store'});if(!response.ok)throw Error('Référentiel des ressources indisponible.');return response.json();}});
 const planningLinks=useQuery({queryKey:['project-deliverable-links',organizationId,projectId],enabled:table==='project_deliverables',retry:false,queryFn:async()=>{
  const db=createClient();
  const [tasks,milestones]=await Promise.all([
   db.from('project_tasks').select('id,name').eq('organization_id',organizationId).eq('project_id',projectId).is('archived_at',null),
   db.from('project_milestones').select('id,name').eq('organization_id',organizationId).eq('project_id',projectId).is('archived_at',null),
  ]);
  if(tasks.error||milestones.error)throw Error('Les liens WBS et jalons ne sont pas accessibles sous les droits courants.');
  return {tasks:tasks.data??[],milestones:milestones.data??[]};
 }});
 const riskType=changes.risk_type??String(row.risk_type??'threat');
 const dirty=fields.some(item=>item.key in changes && changes[item.key]!==String(row[item.key]??""))||['owner_employee_id',...(table==='project_deliverables'?['task_id','milestone_id']:[])].some(key=>key in changes&&changes[key]!==String(row[key]??''));
 const {canDiscard,confirmation}=useP6CanonicalDirtyGuard(dirty,saving);
 const cancel=()=>{if(!inFlight.current)void canDiscard().then(allowed=>{if(allowed&&!inFlight.current)onClose();});};
 async function verifyPlanningRecord(attempt:Parameters<typeof deliverableMutationMatches>[0]){
  if(table!=='project_deliverables'&&table!=='project_milestones')return;
  const {data:stored,error}=await createClient().from(table).select('*')
   .eq('organization_id',organizationId).eq('project_id',projectId).eq('id',attempt.recordId).is('archived_at',null).maybeSingle();
  if(error||!stored||!deliverableMutationMatches(attempt,stored)){
   setUnconfirmed(attempt);
   setError(cannotVerify);
   return;
  }
  if(table==='project_milestones')onVerifiedMilestone?.(stored);
  else onVerifiedDeliverable?.(stored);
  onSaved();
  onClose();
 }
 async function retryVerification(){
  if(!unconfirmed||!canSave||inFlight.current)return;
  inFlight.current=true;
  setSaving(true);
  try{await verifyPlanningRecord(unconfirmed);}
  catch{setError(cannotVerify);}
  finally{inFlight.current=false;setSaving(false);}
 }
 async function save(){
  if(inFlight.current||unconfirmed||versionConflict)return;
  if(!canSave || !row.id || row.organization_id!==organizationId || row.project_id!==projectId){setError(text("Action non autorisée pour ce projet.","This action is not allowed for this project."));return;}
  if(versioned&&(row.archived_at!=null||typeof row.updated_at!=='string'||!Number.isFinite(Date.parse(row.updated_at)))){
   setError(table==='project_milestones'
    ?text('Rechargez le jalon pour vérifier sa version avant de le modifier.','Reload the milestone to verify its version before editing.')
    :text('Rechargez le livrable pour vérifier sa version avant de le modifier.','Reload the deliverable to verify its version before editing.'));
   return;
  }
  const patch:Record<string,string|number|null>={};
  for(const item of fields){if(!(item.key in changes)||changes[item.key]===String(row[item.key]??''))continue;const value=changes[item.key];
   if(item.readonly||item.key==='owner_name'&&governedOwner)continue;
   if(value===''&&['residual_probability','residual_impact','response_strategy','effectiveness_status'].includes(item.key)){patch[item.key]=null;continue;}
   if(item.type==="number" && value!==""){const number=Number(value);if(!Number.isFinite(number)||(item.min!=null&&number<item.min)||(item.max!=null&&number>item.max)){setError(deliveryEnglish?`Invalid value for ${item.label}.`:`Valeur invalide : ${item.label}.`);return;}patch[item.key]=number;}
   else if(item.options && !item.options.includes(value)){setError(deliveryEnglish?`Invalid value for ${item.label}.`:`Valeur invalide : ${item.label}.`);return;}
   else patch[item.key]=value || null;
  }
  if(governedOwner&&'owner_employee_id' in changes&&changes.owner_employee_id!==String(row.owner_employee_id??'')){
   const owner=people.data?.people.find(person=>person.id===changes.owner_employee_id);
   if(changes.owner_employee_id&&(!owner||people.isFetching||people.isError)){
    setError(text('Choisissez un responsable accessible dans ce projet.','Choose an accessible owner for this project.'));
    return;
   }
   patch.owner_employee_id=changes.owner_employee_id||null;
   patch.owner_name=owner?.name??null;
  }
  if(table==='project_deliverables')for(const key of ['task_id','milestone_id'] as const){
   if(!(key in changes)||changes[key]===String(row[key]??''))continue;
   const value=changes[key],choices=key==='task_id'?planningLinks.data?.tasks:planningLinks.data?.milestones;
   if(!choices||planningLinks.isFetching||planningLinks.isError||value&&!choices.some(choice=>choice.id===value)||!value&&key==='task_id'){
    setError(text('Choisissez une tâche et, si nécessaire, un jalon autorisés dans ce projet.','Choose an authorized task and, if needed, a milestone in this project.'));
    return;
   }
   patch[key]=value||null;
  }
  if(table==='project_milestones'){
   const invalid=milestoneDateIssue(patch);
   if(invalid){
    const label=invalid==='planned_date'?text('date planifiée','planned date')
     :invalid==='forecast_date'?text('date prévisionnelle','forecast date'):text('date réelle','actual date');
    setError(text(`Renseignez une ${label} valide.`,`Enter a valid ${label}.`));
    return;
   }
   if(projectWindow&&typeof patch.planned_date==='string'&&planningDateOutsideProject(patch.planned_date,projectWindow)){
    setError(text('La date planifiée doit rester dans la période du projet.','The planned date must fall within the project dates.'));
    return;
   }
  }
  if(!Object.keys(patch).length){onClose();return;}
  inFlight.current=true;
  setSaving(true);setError("");
  const attempt={organizationId,projectId,recordId:String(row.id),previousUpdatedAt:row.updated_at,patch};
  try{
   try{await mutateProjectRecord({orgId:organizationId,projectId,recordId:String(row.id),table,operation:"modify",patch,
    ...(versioned&&typeof row.updated_at==='string'?{expectedUpdatedAt:row.updated_at}:{})});}
   catch(cause){if(!(cause instanceof UnconfirmedPlanningMutation))throw cause;}
   if(versioned){
    setUnconfirmed(attempt);
    try{await verifyPlanningRecord(attempt);}
    catch{setError(cannotVerify);}
   }else{onSaved();onClose();}
  }catch(cause){
   const code=cause instanceof Error?cause.message:'';
   const milestoneVersionError=code==='MILESTONE_VERSION_CONFLICT'||code==='MILESTONE_VERSION_REQUIRED';
   if(milestoneVersionError)setVersionConflict(true);
   setError(milestoneVersionError?text('Le jalon a changé ou sa version n’est plus vérifiable. Fermez puis rouvrez la fiche avant de modifier à nouveau.','The milestone has changed or its version is no longer verifiable. Close and reopen it before editing again.'):
    code&&!english?code:text('Enregistrement refusé. Vérifiez les champs et vos droits.','The update was refused. Check the fields and your permissions.'));
  }finally{inFlight.current=false;setSaving(false);}
 }
 if (table === 'project_audit_responses') {
  return <GoldenDrawer size="large" expandable title={text("Questionnaire d’audit", "Audit questionnaire")} onClose={cancel}>
    <p className="text-sm">{text("Ouvrez le questionnaire pour consulter la réponse, ses preuves et l’historique des révisions.", "Open the questionnaire to review the response, its evidence and its revision history.")}</p>
    {auditResponseHref
      ? <Link className="mt-4 inline-flex text-sm font-semibold text-indigo-700 underline dark:text-indigo-300" href={auditResponseHref} prefetch={false}>{text("Ouvrir la question source", "Open source question")}</Link>
      : <p className="mt-3 text-sm">{text("La question source est indisponible dans le périmètre courant.", "The source question is unavailable in the current scope.")}</p>}
  </GoldenDrawer>;
 }
 return <GoldenDrawer size="large" expandable title={`${deliveryEnglish?.edit??'Modifier'} · ${String(row.code || row.resource_name || row.question_code || (deliveryEnglish?'Project record':"Objet du projet"))}`} onClose={cancel} footer={<GoldenFormActions onCancel={cancel} onSave={()=>void save()} saving={saving} disabled={!canSave||!dirty||Boolean(unconfirmed)||versionConflict} saveLabel={text('Enregistrer','Save')} disabledReason={unconfirmed?cannotVerify:versionConflict?error:!canSave?text('Droit de modification de ce Projet requis.','Project write permission is required.'):!dirty?text('Aucune modification à enregistrer.','No changes to save.'):undefined}
 secondaryActions={unconfirmed&&<P6Button onClick={()=>void retryVerification()} disabled={!canSave||saving}>{table==='project_milestones'?text('Vérifier le jalon enregistré','Verify the stored milestone'):text('Vérifier le livrable enregistré','Verify the stored deliverable')}</P6Button>}/>}>
  <p className="text-xs text-slate-500">{deliveryEnglish?.scope??'L’identité et le projet restent conservés. Seuls les champs modifiés sont enregistrés ; les changements ne réécrivent pas la baseline validée.'}</p>
  {table==='project_milestones'&&<p className="text-xs">{text('La date planifiée est obligatoire et doit rester dans la période du projet. Les dates prévisionnelle et réelle peuvent la dépasser.','The planned date is required and must fall within the project dates. Forecast and actual dates may fall outside that period.')}</p>}
  {error && <GoldenFormError>{error}</GoldenFormError>}
  {table==='project_deliverables'&&<GoldenFormSection title={deliveryEnglish?.links??"Liens WBS et jalon"}>
   {(['task_id','milestone_id'] as const).map(key=>{const choices=key==='task_id'?planningLinks.data?.tasks:planningLinks.data?.milestones;return <P6SearchableSelect key={key} label={key==='task_id'?(deliveryEnglish?.task??'Tâche WBS source'):(deliveryEnglish?.milestone??'Jalon lié')} value={changes[key]??String(row[key]??'')} options={[...(key==='milestone_id'?[{value:'',label:deliveryEnglish?.noMilestone??'Aucun jalon lié'}]:[]),...(choices??[]).map(choice=>({value:choice.id,label:choice.name}))]} disabled={!canSave||saving||planningLinks.isPending||Boolean(planningLinks.error)||fieldsLocked} onChange={value=>setChanges(current=>({...current,[key]:value}))}/>;})}
   {planningLinks.error&&<p role="alert" className="text-sm">{deliveryEnglish?.linksUnavailable??planningLinks.error.message}</p>}
   <p className="text-xs text-slate-500">{deliveryEnglish?.linkScope??'Références existantes du même projet uniquement. Aucun livrable, jalon ou lot n’est recopié.'}</p>
  </GoldenFormSection>}
  {table==='project_risks'&&<div className="grid gap-3 sm:grid-cols-2">{[['Risque brut — avant traitement','probability','impact'],['Risque résiduel — après traitement','residual_probability','residual_impact']].map(([title,p,i])=>{const score=riskScore(changes[p]??row[p],changes[i]??row[i]);const criticality=riskCriticalityEntry(score);return <section key={title}><h3 className="mb-2 text-sm font-semibold">{title}</h3><P6SemanticBadge label={`${criticality.label}${score==null?'':` · ${score}/16`}`} tone={criticality.tone}/><p className="mt-1 text-xs text-slate-500">{score==null?'Évaluation non renseignée ; aucune valeur faible présumée.':'Criticité calculée depuis probabilité × impact.'}</p></section>;})}</div>}
{groupBusinessFormFields(fields).map(group=><GoldenFormSection key={group.key} title={deliveryEnglish?.sections[group.key]??group.title}>{group.fields.map(item=>{const value=changes[item.key]??String(row[item.key]??"");const options=item.key==='response_strategy'?riskStrategyOptions(riskType).map(option=>option.value):item.options;const props={value,disabled:!canSave||fieldsLocked||Boolean(item.readonly),onChange:(event:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>)=>setChanges(current=>({...current,[item.key]:event.target.value})),className:goldenInputClassName};if(item.key==='owner_name'&&governedOwner)return <div key={item.key}><P6SearchableSelect label={table==='project_risks'?'Propriétaire du risque':deliveryEnglish?'Owner':'Responsable'} value={changes.owner_employee_id??String(row.owner_employee_id??'')} disabled={!canSave||fieldsLocked||people.isPending||Boolean(people.error)} options={[{value:'',label:deliveryEnglish?'Unassigned':'Non affecté'},...(people.data?.people??[]).map(person=>({value:person.id,label:person.name}))]} onChange={owner_employee_id=>setChanges(current=>({...current,owner_employee_id}))}/>{!row.owner_employee_id&&Boolean(row.owner_name)&&<p className="text-xs">{deliveryEnglish?.historicalOwner??'Propriétaire historique'} · {String(row.owner_name)}</p>}{people.error&&<p role="alert" className="text-xs">{deliveryEnglish?.ownersUnavailable??people.error.message}</p>}</div>;return <label key={item.key} className="space-y-1 text-sm text-slate-700 dark:text-slate-200"><span>{item.label}</span>{options?<select {...props}>{(!options.includes(value)||item.key.startsWith('residual_'))&&<option value={options.includes(value)?'':value}>{!value?(deliveryEnglish?'Not provided':'Non renseigné'):deliveryEnglish?deliveryEnglish.historicalLabel:item.reference?qualityReferenceLabel(item.reference,value):'Valeur historique à requalifier'}</option>}{options.map(option=><option key={option} value={option}>{deliveryEnglish?item.key==='status'?qualityDeliverableStatusLabel(option,true):deliveryEnglish.types[option as keyof typeof deliveryEnglish.types]??deliveryEnglish.historicalLabel:item.reference?qualityReferenceLabel(item.reference,option):projectFieldOptions(table,item.key,value)?.find(choice=>choice.value===option)?.label??(({yes:"Conforme",no:"Non conforme",na:"Non applicable",low:"Faible",normal:"Moyenne",high:"Haute",critical:"Critique"} as Record<string,string>)[option]||'Valeur à requalifier')}</option>)}</select>:item.readonly&&['quality_status','acceptance_decision'].includes(item.key)?<p>{deliveryEnglish?(item.key==='acceptance_decision'?deliverableReadDecision(row,'en').clientDecision.label:!value?'Not provided':deliveryEnglish.historicalLabel):businessReadonlyLabel(item.key,value)}</p>:item.type==="date"?<P6DateInput aria-label={item.label} value={value.slice(0,10)} required={table==='project_milestones'&&item.key==='planned_date'&&Object.hasOwn(changes,item.key)}
  disabled={!canSave||fieldsLocked||Boolean(item.readonly)} onValueChange={date=>setChanges(current=>({...current,[item.key]:date}))}/>:item.type==="textarea"?<textarea {...props} className={goldenInputClassName+" min-h-24 py-2"}/>:<input {...props} type={item.type||"text"} min={item.min} max={item.max} step="any"/>}{item.readonly&&<p className="text-xs">{item.readonly}</p>}</label>;})}</GoldenFormSection>)}
 {confirmation}</GoldenDrawer>;
}
