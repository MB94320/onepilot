'use client';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useRef,useState} from 'react';
import {P6SemanticBadge} from '@/components/p6/P6Primitives';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {ResourceFormShell} from './ResourceFormShell';
import {ResourceOnboardingSteps,type ResourceOnboardingStep} from './ResourceOnboardingSteps';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {useResourceCapabilities} from './ResourceCapabilities';
import {hrInputClassName,hrSelectClassName} from './HrReferenceUi';
import {createClient} from '@/lib/supabase/client';
import {resourceTutoringError} from '@/lib/hr/resourceTutoring';
import {resourceOnboardingCellIssues} from '@/lib/hr/resourceOnboardingCellIssues';
type Person={id:string;full_name?:string|null;employee_number?:string|null};
type Row=Record<string,unknown>;
type Step=ResourceOnboardingStep;
const db=createClient();
const labels:Record<string,string>={draft:'Brouillon',prepared:'Préparé',in_progress:'En cours',delayed:'En retard',completed:'Terminé',cancelled:'Annulé'};
const decisionLabels:Record<string,string>={to_do:'À valider',validated:'Validé',rejected:'Refusé'};
const record=(value:unknown):Row=>value&&typeof value==='object'?value as Row:{};
export function HrOnboardingForm({organizationId,employees,row,initialEmployeeId,onClose,onSaved}:{organizationId:string;employees:Person[];row?:Row|null;initialEmployeeId?:string;onClose:()=>void;onSaved:(id:string)=>void|Promise<void>}){
 const cap=useResourceCapabilities(),[id]=useState(String(row?.id??crypto.randomUUID()));
 const [person,setPerson]=useState(String(row?.employee_id??(employees.some(person=>person.id===initialEmployeeId)?initialEmployeeId:''))),[manager,setManager]=useState(String(row?.manager_employee_id??'')),[recruiter,setRecruiter]=useState(String(row?.recruiter_employee_id??''));
 const [start,setStart]=useState(String(row?.start_date??'')),[end,setEnd]=useState(String(row?.target_end_date??'')),[status,setStatus]=useState(String(row?.status??'draft'));
 const [risk,setRisk]=useState(String(row?.risk_level??'normal')),[notes,setNotes]=useState(String(row?.notes??'')),[riskComment,setRiskComment]=useState(String(row?.onboarding_risk_comment??''));
 const [managerDecision,setManagerDecision]=useState(String(row?.manager_validation_status??'to_do')),[hrDecision,setHrDecision]=useState(String(row?.hr_validation_status??'to_do')),[probation,setProbation]=useState(String(row?.probation_validation_status??'to_do')),[reason,setReason]=useState(String(row?.onboarding_decision_note??''));
 const [steps,setSteps]=useState<Step[]>(()=>Array.isArray(row?.checklist_items)?row.checklist_items.map(value=>{const item=record(value);return {...item,id:String(item.id??crypto.randomUUID()),label:String(item.label??''),status:({OK:'done',NOK:'todo',NA:'not_applicable'} as Record<string,string>)[String(item.status)]??String(item.status??'todo'),owner_employee_id:String(item.owner_employee_id??''),due_date:String(item.due_date??''),note:String(item.note??''),proof_reference:String(item.proof_reference??''),requires_proof:item.requires_proof===true};}):[]);
 const [originalSteps]=useState(steps);
 const [saving,setSaving]=useState(false),[error,setError]=useState(''),[committed,setCommitted]=useState(false),[section,setSection]=useState<'context'|'steps'|'decisions'>(row?'steps':'context');
 const pending=useRef(false);
 const snapshot=JSON.stringify({person,manager,recruiter,start,end,status,risk,notes,riskComment,managerDecision,hrDecision,probation,reason,steps});
 const [initial]=useState(snapshot),dirty=!committed&&snapshot!==initial;
 const frozen=row?.status==='completed',disabled=!cap.canWrite||frozen||saving||committed;
 const tutoringError=steps.map(step=>resourceTutoringError(step.tutoring)).find(Boolean);
 const stepIssues=steps.some(step=>Object.keys(resourceOnboardingCellIssues(step,start,end,new Date().toLocaleDateString('en-CA'))).length>0);
 const valid=!!person&&!!manager&&!!start&&!!end&&end>=start&&!tutoringError&&!stepIssues;
 const input=hrInputClassName+' w-full',select=hrSelectClassName+' w-full';
 const people=employees.map(p=><option key={p.id} value={p.id}>{p.full_name??p.employee_number??p.id}</option>);
 async function save(e:React.FormEvent){
  e.preventDefault();if(disabled||pending.current||!dirty)return;
  if(tutoringError){setError(tutoringError);return;}
  if(!person||!manager||!start||!end||end<start||stepIssues){setError('Corrigez les cellules signalées dans la matrice. La ressource, le responsable et la période du plan restent obligatoires.');return;}
  pending.current=true;setSaving(true);setError('');let confirmed=false;
  try{
   const result=await db.rpc('p6one_hr_save_onboarding' as never,{p_organization_id:organizationId,p_id:id,p_expected_updated_at:row?.updated_at??null,p_values:{employee_id:person,manager_employee_id:manager,recruiter_employee_id:recruiter||null,start_date:start,target_end_date:end,status,risk_level:risk,notes:notes||null,checklist_items:steps,manager_validation_status:managerDecision,hr_validation_status:hrDecision,probation_validation_status:probation,onboarding_decision_note:reason||null,onboarding_risk_comment:riskComment||null}} as never);
   if(result.error&&!/^[A-Z0-9]{5}$/.test(result.error.code)){setCommitted(true);setError('La réponse de sauvegarde est incertaine. Fermez puis rechargez le plan avant toute nouvelle saisie.');return;}
   if(result.error){setError(result.error.message.includes('CONCURRENT')?'Le plan a changé depuis son ouverture. Rouvrez-le avant de sauvegarder.':/AUTHORITY|DENIED/.test(result.error.message)?'La décision nécessite une autorité habilitée, indépendante de la personne concernée, et un motif.':result.error.message.includes('CLOSURE')?'La clôture nécessite des étapes applicables terminées, leurs responsables et échéances, ainsi que les validations manager et RH.':'Le plan n’a pas été enregistré. Vérifiez la période, les étapes et leurs preuves ; aucune validation n’est supposée.');return;}
   if(result.data!==id){
    setCommitted(true);
    setError('La sauvegarde n’est pas confirmée. Fermez puis rechargez le plan avant toute nouvelle saisie.');
    return;
   }
   confirmed=true;setCommitted(true);await onSaved(id);onClose();
  }catch{setCommitted(true);setError(confirmed?'Le plan est enregistré, mais la relecture est indisponible. Fermez puis rechargez-le.':'La sauvegarde n’est pas confirmée. Fermez puis rechargez le plan avant toute nouvelle saisie.');}finally{pending.current=false;setSaving(false);}
 }
 return <ResourceFormShell title={row?'Plan d’intégration':'Nouveau plan d’intégration'} description="Ressource canonique · étapes opérationnelles · décisions indépendantes · audit serveur" onClose={onClose} onSubmit={save} dirty={dirty} busy={saving} valid={valid&&dirty&&!disabled} submitLabel="Enregistrer" disabledReason={committed?'Fermez puis rechargez le plan.':frozen?'Plan terminé : version protégée.':!cap.canWrite?'Modification non autorisée.':!dirty?'Aucune modification à enregistrer.':'Renseignez la ressource, le responsable, la période et les étapes applicables.'} context={row?<ResourceAuditPanel organizationId={organizationId} employeeId={String(row.employee_id)} entityId={id}/>:undefined}>
   {(error||tutoringError)&&<p role="alert" className="rounded-lg border border-rose-300 p-3 text-sm text-rose-700 dark:text-rose-300">{error||tutoringError}</p>}
   {row&&<div className="flex flex-wrap gap-2"><P6SemanticBadge label={'Manager : '+(decisionLabels[String(row.manager_validation_status)]??'Non renseigné')}/><P6SemanticBadge label={'RH : '+(decisionLabels[String(row.hr_validation_status)]??'Non renseigné')}/></div>}
   <P6WorkflowSelector presentation="segmented" label="Rubriques du plan d’intégration" value={section} onChange={setSection} items={[{key:'context',label:'Contexte'},{key:'steps',label:'Matrice des étapes'},{key:'decisions',label:'Décisions'}]}/>
   <fieldset disabled={disabled} className={section==='context'?'grid gap-4 sm:grid-cols-2':'hidden'}><legend className="mb-3 text-sm font-semibold">Ressource et période</legend>
    <label className="text-sm">Ressource<select aria-label="Ressource du plan" required disabled={!!row} value={person} onChange={e=>setPerson(e.target.value)} className={select}><option value="">Sélectionner</option>{people}</select></label>
    <label className="text-sm">Responsable du plan<select aria-label="Responsable du plan" required value={manager} onChange={e=>setManager(e.target.value)} className={select}><option value="">Sélectionner</option>{people}</select></label>
    <label className="text-sm">Référent recrutement<select aria-label="Référent recrutement" value={recruiter} onChange={e=>setRecruiter(e.target.value)} className={select}><option value="">Non renseigné</option>{people}</select></label>
    <label className="text-sm">Statut<select aria-label="Statut du plan" value={status} onChange={e=>setStatus(e.target.value)} className={select}>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label className="text-sm">Début<P6DateInput aria-label="Début du plan" required  value={start} onValueChange={value=>setStart(value)} className={input}/></label>
    <label className="text-sm">Fin cible<P6DateInput aria-label="Fin cible du plan" required  value={end} onValueChange={value=>setEnd(value)} className={input}/></label>
    <label className="text-sm">Risque<select aria-label="Risque du plan" value={risk} onChange={e=>setRisk(e.target.value)} className={select}><option value="normal">Courant</option><option value="watch">À surveiller</option><option value="high">Élevé</option></select></label>
    <label className="text-sm">Contexte du risque<textarea aria-label="Contexte du risque" value={riskComment} onChange={e=>setRiskComment(e.target.value)} className={input+' min-h-20'}/></label>
    <label className="text-sm sm:col-span-2">Notes<textarea aria-label="Notes du plan" value={notes} onChange={e=>setNotes(e.target.value)} className={input+' min-h-20'}/></label>
   </fieldset>
   {section==='steps'&&<ResourceOnboardingSteps organizationId={organizationId} employeeId={person} steps={steps} originalSteps={originalSteps} onChange={setSteps} employees={employees} disabled={disabled} start={start} end={end} planValidation={dirty?'À contrôler après sauvegarde':row?.manager_validation_status==='validated'&&row?.hr_validation_status==='validated'?'Manager et RH enregistrées':'Manager / RH à valider'}/>}
   {!row&&section==='decisions'&&<p className="text-sm text-slate-600 dark:text-slate-300">Enregistrez d’abord le plan. Les décisions manager et RH suivent ensuite leurs contrôles serveur indépendants.</p>}
   {row&&<fieldset disabled={disabled} className={section==='decisions'?'grid gap-4 sm:grid-cols-2':'hidden'}><legend className="mb-3 text-sm font-semibold">Décisions enregistrées côté serveur</legend>
    <label className="text-sm">Décision manager<select aria-label="Décision manager" disabled={!cap.canValidate} className={select} value={managerDecision} onChange={e=>setManagerDecision(e.target.value)}>{[['to_do','À réaliser'],['validated','Validée'],['rejected','Refusée']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="text-sm">Décision RH<select aria-label="Décision RH" disabled={!cap.canApprove} className={select} value={hrDecision} onChange={e=>setHrDecision(e.target.value)}>{[['to_do','À réaliser'],['validated','Validée'],['rejected','Refusée']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="text-sm">Décision période d’essai<select aria-label="Décision période d’essai" disabled={!cap.canApprove} className={select} value={probation} onChange={e=>setProbation(e.target.value)}>{[['to_do','Non traitée'],['validated','Validée'],['rejected','Refusée']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="text-sm">Motif de décision<textarea aria-label="Motif de décision du plan" className={input+' min-h-20'} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   </fieldset>}
 </ResourceFormShell>;
}
