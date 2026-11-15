'use client';
import {useEffect,useRef,useState} from 'react';
import {createClient} from '@/lib/supabase/client';
import {P6Button,P6Drawer} from '@/components/p6/P6Primitives';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useP6CanonicalDirtyGuard} from '@/components/p6/useP6DirtyGuard';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useAuth} from '@/lib/AuthContext';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {createPlanningRecord,PlanningRecordError,planningDeliverableChangeSource,planningDeliverableCreation,planningDeliverableDraft,planningDeliverableDraftIssue,planningDeliverableReceipt,planningRecordError,type PlanningDeliverableChoice,type PlanningDeliverableDraft,type PlanningDeliverableOverrides} from '@/lib/projects/planningRecord';
import {projectFieldOptions} from '@/lib/projects/projectFieldReferences';

type DeliveryAttempt={draft:PlanningDeliverableDraft;overrides:PlanningDeliverableOverrides;code?:string;refused?:boolean};

const enTypes:Record<string,string>={document:'Document',report:'Report',software:'Software',hardware:'Hardware',service:'Service',other:'Other'};

export function ProjectDeliverableCreateForm({orgId,projectId,tasks,milestones,people,initialTaskId,initialMilestoneId,canSave=true,onClose,onSaved}:{
 orgId:string;projectId:string;tasks:PlanningDeliverableChoice[];milestones:PlanningDeliverableChoice[];people:PlanningDeliverableChoice[];
 initialTaskId?:string;initialMilestoneId?:string;canSave?:boolean;onClose:()=>void;onSaved:(id:string)=>void;
}){
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const tenant=useP6Tenant(),actorId=useAuth().rawUser?.id;
 const [identity]=useState(()=>({orgId,projectId,actorId,id:crypto.randomUUID()}));
 const {id}=identity;
 const canRead=Boolean(actorId&&actorId===identity.actorId&&orgId===identity.orgId&&projectId===identity.projectId&&
  !tenant.loading&&!tenant.error&&!tenant.switching&&tenant.active?.id===orgId&&tenant.allowedModules.includes('projects'));
 const readAuthority=useRef(false);
 useEffect(()=>{readAuthority.current=canRead;return ()=>{readAuthority.current=false;};},[canRead]);
 const submissionInFlight=useRef(false);
 const overrides=useRef<PlanningDeliverableOverrides>({});
 const [initial]=useState(()=>planningDeliverableDraft(tasks,milestones,people,initialTaskId,initialMilestoneId));
 const [draft,setDraft]=useState(initial);
 const [saving,setSaving]=useState(false);
 const [unconfirmed,setUnconfirmed]=useState<DeliveryAttempt|null>(null);
 const [verificationError,setVerificationError]=useState('');
 const [dateReset,setDateReset]=useState(0);
 const dirty=unconfirmed!==null||JSON.stringify(draft)!==JSON.stringify(initial);
 const {canDiscard,confirmation}=useP6CanonicalDirtyGuard(dirty,saving);
 const change=(patch:Partial<PlanningDeliverableDraft>)=>setDraft(old=>({...old,...patch}));
 function updateSource(source:Partial<Pick<PlanningDeliverableDraft,'task_id'|'milestone_id'>>){
  const manuallyEntered={...overrides.current};
  setDraft(current=>planningDeliverableChangeSource(current,source,{tasks,milestones,people},manuallyEntered));
 }
 const attemptChanged=!!unconfirmed&&JSON.stringify(draft)!==JSON.stringify(unconfirmed.draft);
 const issue=attemptChanged?'PLANNING_RESTORE_ATTEMPT':planningDeliverableDraftIssue(draft,{tasks,milestones,people,initialTaskId,initialMilestoneId,canSave:canSave&&canRead});
 const awaitingRead=Boolean(unconfirmed?.code||unconfirmed?.refused);
 const issueLabel=issue?planningRecordError(issue,english):undefined;
 const readUnavailable=text('Le livrable n’a pas pu être confirmé dans le registre. Relisez la fiche avant de créer un autre livrable.','The deliverable could not be confirmed in the register. Read the record again before creating another deliverable.');
 async function verifyAttempt(attempt:DeliveryAttempt){
  if(!readAuthority.current)return false;
  const command=planningDeliverableCreation(id,attempt.draft);
  const result=await createClient().from('project_deliverables').select('*')
   .eq('organization_id',orgId).eq('project_id',projectId).eq('id',id).is('archived_at',null).maybeSingle();
  const stored=result.error?null:planningDeliverableReceipt(orgId,projectId,command,result.data,attempt.code);
  if(!stored||!readAuthority.current)return false;
  onSaved(id);
  onClose();
  return true;
 }
 async function verifyOnly(){
  if(!unconfirmed||!readAuthority.current||submissionInFlight.current)return;
  submissionInFlight.current=true;setSaving(true);setVerificationError('');
  try{if(!await verifyAttempt(unconfirmed))setVerificationError(readUnavailable);}
  catch{setVerificationError(readUnavailable);}
  finally{submissionInFlight.current=false;setSaving(false);}
 }
 async function save(){
  if(awaitingRead||!readAuthority.current)return;
  if(issue||submissionInFlight.current)return;
  submissionInFlight.current=true;
  setSaving(true);setVerificationError('');
  const attempt=unconfirmed??{draft,overrides:{...overrides.current}};
  try{
   let next:DeliveryAttempt;
   try{
    const receipt=await createPlanningRecord(orgId,projectId,planningDeliverableCreation(id,attempt.draft));
    next={...attempt,code:receipt.code};
   }catch(error){
    if(error instanceof PlanningRecordError&&error.uncertain)next=attempt;
    else if(unconfirmed)next={...attempt,refused:true};
    else throw Error(planningRecordError(error instanceof PlanningRecordError?error.code:error instanceof Error?error.message:'PLANNING_CREATE_UNCONFIRMED',english));
   }
   if(!readAuthority.current)return;
   setUnconfirmed(next);
   try{if(!await verifyAttempt(next))setVerificationError(readUnavailable);}
   catch{setVerificationError(readUnavailable);}
  }finally{submissionInFlight.current=false;setSaving(false);}
 }
 return <P6Drawer size="large" expandable title={text('Créer un livrable','Create a deliverable')}
  subtitle={text('Les contrôles internes, l’envoi et la décision client suivent leur propre circuit.','Internal controls, submission and the customer decision have their own workflow.')}
  onClose={()=>void canDiscard().then(result=>{if(result&&!submissionInFlight.current)onClose();})}>
  <P6BusinessForm dirty={dirty} valid={!issue&&!awaitingRead} disabledReason={issueLabel} onCancel={onClose} onSave={save}>
  <fieldset disabled={saving||awaitingRead} className="min-w-0 space-y-4">
  {attemptChanged&&unconfirmed&&<P6Button onClick={()=>{
   overrides.current={...unconfirmed.overrides};
   setDraft(unconfirmed.draft);
   setDateReset(value=>value+1);
  }}>{text('Rétablir la saisie envoyée','Restore submitted values')}</P6Button>}
  <P6SearchableSelect label={text('Tâche source *','Source task *')} value={draft.task_id} disabled={Boolean(initialTaskId)||saving} options={[{value:'',label:text('Choisir une tâche','Select a task')},...tasks.map(t=>({value:t.id,label:t.name}))]} onChange={task_id=>updateSource({task_id})}/>
  <label className="block text-sm">{text('Livrable *','Deliverable *')}<input required maxLength={300} value={draft.name} onChange={event=>change({name:event.target.value})} className={goldenInputClassName}/></label>
  <P6SearchableSelect label={text('Type de livrable','Deliverable type')} value={draft.deliverable_type} options={(projectFieldOptions('project_deliverables','deliverable_type')??[]).map(item=>({...item,label:english?enTypes[item.value]??item.value:item.label}))} onChange={deliverable_type=>change({deliverable_type})}/>
  <label className="block text-sm">Description<textarea value={draft.description} onChange={event=>change({description:event.target.value})} className={goldenInputClassName}/></label>
  <P6SearchableSelect label={text('Responsable','Owner')} value={draft.owner_employee_id} options={[{value:'',label:text('Non renseigné','Not provided')},...people.map(p=>({value:p.id,label:p.name}))]} onChange={owner_employee_id=>{overrides.current.owner_employee_id=true;change({owner_employee_id});}}/>
  <label className="block text-sm">{text('Date planifiée *','Planned date *')}<P6DateInput aria-label={text('Date planifiée du livrable','Deliverable planned date')} value={draft.planned_date} resetKey={dateReset} onValueChange={planned_date=>{overrides.current.planned_date=true;change({planned_date});}}/></label>
  <P6SearchableSelect label={text('Jalon lié','Linked milestone')} value={draft.milestone_id} disabled={Boolean(initialMilestoneId)||saving} options={[{value:'',label:text('Aucun jalon lié','No linked milestone')},...milestones.map(m=>({value:m.id,label:m.name}))]} onChange={milestone_id=>updateSource({milestone_id})}/>
  <label className="block text-sm">{text('Critères d’acceptation *','Acceptance criteria *')}<textarea required rows={4} value={draft.acceptance_criteria} onChange={event=>change({acceptance_criteria:event.target.value})} className={goldenInputClassName}/></label>
  </fieldset>
  </P6BusinessForm>
  {canRead&&unconfirmed&&<section className="mt-3 space-y-2" aria-busy={saving} aria-label={text('Vérification du livrable','Deliverable verification')}>
   {unconfirmed.code&&<p className="text-sm">{text('Référence attribuée','Assigned reference')} · <strong>{unconfirmed.code}</strong></p>}
   {verificationError&&<p role="alert" className="text-sm">{verificationError}</p>}
   <P6Button type="button" disabled={saving} onClick={()=>void verifyOnly()}>{text('Relire le livrable','Read the deliverable again')}</P6Button>
  </section>}
  {confirmation}
 </P6Drawer>;
}
