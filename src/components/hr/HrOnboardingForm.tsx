'use client';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {resourceOnboardingChanges,resourceOnboardingDecisionConfirmed} from '@/lib/hr/resourceOnboardingDecision';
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
import {resourceOnboardingClosure} from '@/lib/hr/resourceOnboarding';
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
 const english=useP6SelectorLanguage()==='EN';
 const t=(fr:string,en:string)=>english?en:fr;
 const [person,setPerson]=useState(String(row?.employee_id??(employees.some(person=>person.id===initialEmployeeId)?initialEmployeeId:''))),[manager,setManager]=useState(String(row?.manager_employee_id??'')),[recruiter,setRecruiter]=useState(String(row?.recruiter_employee_id??''));
 const [start,setStart]=useState(String(row?.start_date??'')),[end,setEnd]=useState(String(row?.target_end_date??'')),[status,setStatus]=useState(String(row?.status??'draft'));
 const [risk,setRisk]=useState(String(row?.risk_level??'normal')),[notes,setNotes]=useState(String(row?.notes??'')),[riskComment,setRiskComment]=useState(String(row?.onboarding_risk_comment??''));
 const [managerDecision,setManagerDecision]=useState(String(row?.manager_validation_status??'to_do')),[hrDecision,setHrDecision]=useState(String(row?.hr_validation_status??'to_do')),[probation,setProbation]=useState(String(row?.probation_validation_status??'to_do')),[reason,setReason]=useState('');
 const [steps,setSteps]=useState<Step[]>(()=>Array.isArray(row?.checklist_items)?row.checklist_items.map(value=>{const item=record(value);return {...item,id:String(item.id??crypto.randomUUID()),label:String(item.label??''),status:({OK:'done',NOK:'todo',NA:'not_applicable'} as Record<string,string>)[String(item.status)]??String(item.status??'todo'),owner_employee_id:String(item.owner_employee_id??''),due_date:String(item.due_date??''),note:String(item.note??''),proof_reference:String(item.proof_reference??''),requires_proof:item.requires_proof===true};}):[]);
 const [originalSteps]=useState(steps);
 const [saving,setSaving]=useState(false),[error,setError]=useState(''),[committed,setCommitted]=useState(false),[section,setSection]=useState<'context'|'steps'|'decisions'>(row?'steps':'context');
 const pending=useRef(false);
 const values={
  employee_id:person,manager_employee_id:manager,recruiter_employee_id:recruiter||null,start_date:start,target_end_date:end,
  status,risk_level:risk,notes:notes||null,checklist_items:steps,manager_validation_status:managerDecision,
  hr_validation_status:hrDecision,probation_validation_status:probation,onboarding_decision_note:reason||null,onboarding_risk_comment:riskComment||null,
 };
 const [initial]=useState(values);
 const {patch,decisionChanged,structureChanged,issue}=resourceOnboardingChanges(initial,values);
 const decisionIssue=issue==='structure-changed'
  ?t('Enregistrez le plan avant de rendre une décision.','Save the plan before making a decision.')
  :issue==='reason-required'?t('Renseignez le motif de la décision.','Enter the reason for the decision.'):null;
 const dirty=!committed&&Object.keys(patch).length>0;
 const frozen=row?.status==='completed'||Boolean(row?.archived_at),disabled=!cap.canWrite||frozen||saving||committed;
 const editingStructure=!row||structureChanged;
 const tutoringError=editingStructure?steps.map(step=>resourceTutoringError(step.tutoring)).find(Boolean):null;
 const stepIssues=editingStructure&&steps.some(step=>Object.keys(resourceOnboardingCellIssues(step,start,end,new Date().toLocaleDateString('en-CA'))).length>0);
 const closure=resourceOnboardingClosure(steps,{
  saved:!!row,structureChanged,employeeId:person,managerId:manager,
  managerDecision,hrDecision,
 });
 const closureBlocked=status==='completed'&&!closure.ready;
 const closureMessage=t('Terminez les étapes et enregistrez les validations requises avant de clôturer.','Complete the steps and save the required approvals before closing.');
 const closureItems=[
  closure.applicable===0&&t('Renseigner au moins une étape applicable.','Add at least one applicable step.'),
  closure.unfinished>0&&t('Étapes applicables à terminer : ','Applicable steps to complete: ')+closure.unfinished,
  closure.unassigned>0&&t('Étapes applicables sans responsable : ','Applicable steps without an owner: ')+closure.unassigned,
  closure.undated>0&&t('Étapes applicables sans échéance valide : ','Applicable steps without a valid due date: ')+closure.undated,
  closure.unproven>0&&t('Preuves obligatoires manquantes : ','Missing required evidence: ')+closure.unproven,
  closure.pendingTutoring>0&&t('Tutorats à valider : ','Tutoring reviews to complete: ')+closure.pendingTutoring,
  closure.managerMissing&&t('Désigner un responsable distinct de la ressource.','Assign a manager distinct from the employee.'),
  closure.planNeedsSaving&&t('Enregistrer le plan sans le clôturer. Les modifications de la matrice, du responsable ou de la période réinitialisent les décisions.','Save the plan without closing it. Changes to the checklist, manager or dates reset its approvals.'),
  closure.managerPending&&t('Enregistrer la validation manager.','Save the manager approval.'),
  closure.hrPending&&t('Enregistrer la validation RH.','Save the HR approval.'),
 ].filter(Boolean);
 const valid=!!person&&!!manager&&!!start&&!!end&&end>=start&&!tutoringError&&!stepIssues&&!decisionIssue&&!closureBlocked;
 const input=hrInputClassName+' w-full',select=hrSelectClassName+' w-full';
 const people=employees.map(p=><option key={p.id} value={p.id}>{p.full_name??p.employee_number??p.id}</option>);
 const existingReference=(field:'employee_id'|'manager_employee_id'|'recruiter_employee_id',label:unknown,fallback:string)=>{
  const reference=row?.[field];
  if(typeof reference!=='string'||!reference||employees.some(person=>person.id===reference))return null;
  return <option value={reference}>{typeof label==='string'&&label.trim()?label:fallback}</option>;
 };
 async function save(e:React.FormEvent){
  e.preventDefault();if(disabled||pending.current||!dirty)return;
  if(decisionIssue||tutoringError||closureBlocked){setError(decisionIssue||tutoringError||closureMessage);return;}
  if(!person||!manager||!start||!end||end<start||stepIssues){setError('Corrigez les cellules signalées dans la matrice. La ressource, le responsable et la période du plan restent obligatoires.');return;}
  pending.current=true;setSaving(true);setError('');let confirmed=false;
  try{
   const expectedVersion=typeof row?.updated_at==='string'?row.updated_at:null;
   const result=await db.rpc('p6one_hr_save_onboarding' as never,{
    p_organization_id:organizationId,p_id:id,p_expected_updated_at:expectedVersion,p_values:row?patch:values,
   } as never);
   if(result.error&&!/^[A-Z0-9]{5}$/.test(result.error.code)){setCommitted(true);setError('La réponse de sauvegarde est incertaine. Fermez puis rechargez le plan avant toute nouvelle saisie.');return;}
   if(result.error){setError(result.error.message.includes('CONCURRENT')?'Le plan a changé depuis son ouverture. Rouvrez-le avant de sauvegarder.':/AUTHORITY|DENIED/.test(result.error.message)?'La décision nécessite une autorité habilitée, indépendante de la personne concernée, et un motif.':result.error.message.includes('CLOSURE')?'La clôture nécessite des étapes applicables terminées, leurs responsables et échéances, ainsi que les validations manager et RH.':'Le plan n’a pas été enregistré. Vérifiez la période, les étapes et leurs preuves ; aucune validation n’est supposée.');return;}
   if(result.data!==id){
    setCommitted(true);
    setError('La sauvegarde n’est pas confirmée. Fermez puis rechargez le plan avant toute nouvelle saisie.');
    return;
   }
   if(decisionChanged){
    const readback=await db.from('hr_onboarding_plans')
     .select('id,employee_id,organization_id,updated_at,manager_validation_status,hr_validation_status,probation_validation_status,onboarding_decision_note')
     .eq('organization_id',organizationId).eq('id',id).maybeSingle();
    if(readback.error||!resourceOnboardingDecisionConfirmed({organizationId,employeeId:person,id,expectedVersion},patch,readback.data)){
     setCommitted(true);
     setError(t('La décision n’a pas pu être confirmée. Rechargez le plan avant de réessayer.','The decision could not be confirmed. Reload the plan before trying again.'));
     return;
    }
   }
   confirmed=true;setCommitted(true);await onSaved(id);onClose();
  }catch{setCommitted(true);setError(confirmed?'Le plan est enregistré, mais la relecture est indisponible. Fermez puis rechargez-le.':'La sauvegarde n’est pas confirmée. Fermez puis rechargez le plan avant toute nouvelle saisie.');}finally{pending.current=false;setSaving(false);}
 }
 return <ResourceFormShell title={row?'Plan d’intégration':'Nouveau plan d’intégration'} description="Ressource canonique · étapes opérationnelles · décisions indépendantes · audit serveur" onClose={onClose} onSubmit={save} dirty={dirty} busy={saving} valid={valid&&dirty&&!disabled} submitLabel="Enregistrer" disabledReason={committed?'Fermez puis rechargez le plan.':frozen?t('Version du plan protégée.','This version of the plan is protected.'):!cap.canWrite?'Modification non autorisée.':!dirty?'Aucune modification à enregistrer.':decisionIssue??(closureBlocked?closureMessage:null)??'Renseignez la ressource, le responsable, la période et les étapes applicables.'} context={row?<ResourceAuditPanel organizationId={organizationId} employeeId={String(row.employee_id)} entityId={id}/>:undefined}>
   {(error||tutoringError)&&<p role="alert" className="rounded-lg border border-rose-300 p-3 text-sm text-rose-700 dark:text-rose-300">{error||tutoringError}</p>}
   {row&&<div className="flex flex-wrap gap-2"><P6SemanticBadge label={'Manager : '+(decisionLabels[String(row.manager_validation_status)]??'Non renseigné')}/><P6SemanticBadge label={'RH : '+(decisionLabels[String(row.hr_validation_status)]??'Non renseigné')}/><P6SemanticBadge label={t('Essai','Probation')+' · '+(decisionLabels[String(row.probation_validation_status)]??t('Non renseigné','Not provided'))}/></div>}
   <P6WorkflowSelector presentation="segmented" label="Rubriques du plan d’intégration" value={section} onChange={setSection} items={[{key:'context',label:'Contexte'},{key:'steps',label:'Matrice des étapes'},{key:'decisions',label:'Décisions'}]}/>
   <fieldset disabled={disabled||decisionChanged} className={section==='context'?'grid gap-4 sm:grid-cols-2':'hidden'}><legend className="mb-3 text-sm font-semibold">Ressource et période</legend>
    <label className="text-sm">Ressource<select aria-label="Ressource du plan" required disabled={!!row} value={person} onChange={e=>setPerson(e.target.value)} className={select}><option value="">Sélectionner</option>{existingReference('employee_id',row?.full_name,t('Ressource enregistrée','Saved employee'))}{people}</select></label>
    <label className="text-sm">Responsable du plan<select aria-label="Responsable du plan" required value={manager} onChange={e=>setManager(e.target.value)} className={select}><option value="">Sélectionner</option>{existingReference('manager_employee_id',row?.manager_name,t('Responsable enregistré','Saved manager'))}{people}</select></label>
    <label className="text-sm">Référent recrutement<select aria-label="Référent recrutement" value={recruiter} onChange={e=>setRecruiter(e.target.value)} className={select}><option value="">Non renseigné</option>{existingReference('recruiter_employee_id',null,t('Référent enregistré','Saved recruiter'))}{people}</select></label>
    <label className="text-sm">Statut<select aria-label="Statut du plan" value={status} onChange={e=>setStatus(e.target.value)} className={select}>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    {closureBlocked&&<div role="status" className="text-sm text-slate-700 sm:col-span-2 dark:text-slate-200">
     <p className="font-medium">{closureMessage}</p>
     <ul className="list-disc space-y-1 pl-5">{closureItems.map(item=><li key={String(item)}>{item}</li>)}</ul>
    </div>}
    <label className="text-sm">Début<P6DateInput aria-label="Début du plan" required  value={start} onValueChange={value=>setStart(value)} className={input}/></label>
    <label className="text-sm">Fin cible<P6DateInput aria-label="Fin cible du plan" required  value={end} onValueChange={value=>setEnd(value)} className={input}/></label>
    <label className="text-sm">Risque<select aria-label="Risque du plan" value={risk} onChange={e=>setRisk(e.target.value)} className={select}><option value="normal">Courant</option><option value="watch">À surveiller</option><option value="high">Élevé</option></select></label>
    <label className="text-sm">Contexte du risque<textarea aria-label="Contexte du risque" value={riskComment} onChange={e=>setRiskComment(e.target.value)} className={input+' min-h-20'}/></label>
    <label className="text-sm sm:col-span-2">Notes<textarea aria-label="Notes du plan" value={notes} onChange={e=>setNotes(e.target.value)} className={input+' min-h-20'}/></label>
   </fieldset>
   {section==='steps'&&<ResourceOnboardingSteps organizationId={organizationId} employeeId={person} steps={steps} originalSteps={originalSteps} onChange={setSteps} employees={employees} disabled={disabled||decisionChanged} start={start} end={end} planValidation={dirty?'À contrôler après sauvegarde':row?.manager_validation_status==='validated'&&row?.hr_validation_status==='validated'?'Manager et RH enregistrées':'Manager / RH à valider'}/>}
   {!row&&section==='decisions'&&<p className="text-sm text-slate-600 dark:text-slate-300">Enregistrez d’abord le plan. Les décisions manager et RH suivent ensuite leurs contrôles serveur indépendants.</p>}
   {row&&section==='decisions'&&structureChanged&&<p role="status" className="text-sm">{t('Enregistrez les modifications du plan avant de rendre une décision.','Save the plan changes before making a decision.')}</p>}
   {row&&<fieldset disabled={disabled||structureChanged} className={section==='decisions'?'grid gap-4 sm:grid-cols-2':'hidden'}><legend className="mb-3 text-sm font-semibold">Décisions enregistrées côté serveur</legend>
    <label className="text-sm">Décision manager<select aria-label="Décision manager" disabled={!cap.canValidate} className={select} value={managerDecision} onChange={e=>setManagerDecision(e.target.value)}>{[['to_do','À réaliser'],['validated','Validée'],['rejected','Refusée']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="text-sm">Décision RH<select aria-label="Décision RH" disabled={!cap.canApprove} className={select} value={hrDecision} onChange={e=>setHrDecision(e.target.value)}>{[['to_do','À réaliser'],['validated','Validée'],['rejected','Refusée']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="text-sm">Décision période d’essai<select aria-label="Décision période d’essai" disabled={!cap.canApprove} className={select} value={probation} onChange={e=>setProbation(e.target.value)}>{[['to_do','Non traitée'],['validated','Validée'],['rejected','Refusée']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="text-sm">Motif de décision<textarea aria-label="Motif de décision du plan" required={decisionChanged} disabled={!decisionChanged||!(cap.canValidate||cap.canApprove)} className={input+' min-h-20'} value={decisionChanged?reason:String(row.onboarding_decision_note??'')} onChange={e=>setReason(e.target.value)}/></label>
   </fieldset>}
 </ResourceFormShell>;
}
