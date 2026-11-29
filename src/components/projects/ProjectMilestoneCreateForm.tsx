'use client';

import {useEffect,useRef,useState} from 'react';
import {createClient} from '@/lib/supabase/client';
import {P6Button,P6Drawer} from '@/components/p6/P6Primitives';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useP6CanonicalDirtyGuard} from '@/components/p6/useP6DirtyGuard';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {goldenInputClassName,useGoldenDiscardChanges} from '@/components/golden/GoldenPage';
import {isPlanningDate,planningMilestoneDraftIssue,planningMilestoneCreation,planningMilestoneReceipt,createPlanningRecord,PlanningRecordError,type PlanningMilestoneDraft} from '@/lib/projects/planningRecord';

const blankMilestone={name:'',description:'',planned_date:'',forecast_date:'',owner_employee_id:'',critical:false} satisfies PlanningMilestoneDraft;
type Attempt=Readonly<{record:ReturnType<typeof planningMilestoneCreation>;canRetry:boolean;code?:string;rejection?:string}>;

export function ProjectMilestoneCreateForm({organizationId,projectId,project,owners,canRead,canSave,onClose,onSaved}:{
 organizationId:string;projectId:string;project:{start_date?:unknown;end_date?:unknown};owners:{id:string;name:string}[];
 canRead:boolean;canSave:boolean;onClose:()=>void;onSaved:(row:Record<string,unknown>)=>void;
}){
 const english=useP6SelectorLanguage()==='EN';
 const [id]=useState(()=>crypto.randomUUID());
 const [draft,setDraft]=useState<PlanningMilestoneDraft>(blankMilestone);
 const [saving,setSaving]=useState(false);
 const [attempt,setAttempt]=useState<Attempt|null>(null);
 const inFlight=useRef(false);
 const readAuthority=useRef(false);
 const recoveryPanel=useRef<HTMLElement>(null);
 const recovering=Boolean(attempt);
 useEffect(()=>{readAuthority.current=canRead;return ()=>{readAuthority.current=false;};},[canRead,organizationId,projectId]);
 useEffect(()=>{if(recovering)recoveryPanel.current?.focus();},[recovering]);
 const text=(fr:string,en:string)=>english?en:fr;
 const dirty=Object.keys(draft).some(key=>draft[key as keyof PlanningMilestoneDraft]!==blankMilestone[key as keyof PlanningMilestoneDraft]);
 const {confirmation:navigationConfirmation}=useP6CanonicalDirtyGuard(recovering,recovering&&saving);
 const {request:confirmClose,confirmation:closeConfirmation}=useGoldenDiscardChanges({
  title:text('Fermer la vérification du jalon ?','Close milestone verification?'),
  description:text('Le jalon a peut-être été créé. Vérifiez le registre avant de recommencer. En fermant, vous perdez la reprise de cette tentative.','The milestone may have been created. Check the register before starting over. Closing loses the ability to resume this attempt.'),
  confirmLabel:text('Fermer la vérification','Close verification'),
 });
 const close=()=>{
  if(inFlight.current)return;
  if(!attempt){onClose();return;}
  void confirmClose().then(confirmed=>{if(confirmed&&!inFlight.current)onClose();});
 };
 const disabledReason=planningMilestoneDraftIssue(draft,project,owners,canRead&&canSave);
 const issueLabels:Record<string,string>={
  PLANNING_CREATE_DENIED:text('Le droit de création Projet est requis.','Project write permission is required.'),
  PLANNING_NAME_REQUIRED:text('Renseignez le nom du jalon.','Enter the milestone name.'),
  INVALID_PLANNING_DATE:text('Renseignez une date planifiée et, si nécessaire, une date prévisionnelle valides.','Enter a valid planned date and, if needed, a valid forecast date.'),
  PLANNING_DATE_OUTSIDE_PROJECT:text('La date planifiée doit rester dans la période du projet.','The planned date must fall within the project dates.'),
  PLANNING_OWNER_SCOPE_MISMATCH:text('Choisissez un responsable accessible.','Choose an accessible owner.'),
  NUMBERING_LIMIT_REACHED:text('Les 999 références de jalon de cette année ont été consommées.','All 999 milestone references for this year have been used.'),
  PLANNING_REFERENCE_UNAVAILABLE:text('La référence du jalon n’a pas pu être réservée.','The milestone reference could not be reserved.'),
  PLANNING_IDEMPOTENCY_CONFLICT:text('Le jalon enregistré ne correspond pas à cette saisie. Vérifiez le registre.','The saved milestone does not match these values. Check the register.'),
 };
 const refused=text('La création du jalon a été refusée. Vérifiez les champs et vos droits.','Milestone creation was refused. Check the fields and your permissions.');
 const change=(patch:Partial<PlanningMilestoneDraft>)=>setDraft(current=>({...current,...patch}));

 async function verify({record,code}:Attempt){
  if(!readAuthority.current)return false;
  const result=await createClient().from('project_milestones').select('*')
   .eq('id',record.recordId).eq('organization_id',organizationId).eq('project_id',projectId).is('archived_at',null).maybeSingle();
  const row=result.error?null:planningMilestoneReceipt(organizationId,projectId,record,result.data,code);
  if(!row||!readAuthority.current)return false;
  onSaved(row);
  onClose();
  return true;
 }

 async function verifyOnly(){
  if(!attempt||!canRead||inFlight.current)return;
  inFlight.current=true;setSaving(true);
  try{await verify(attempt);}catch{/* Keep the attempt available for another read. */}
  finally{inFlight.current=false;setSaving(false);}
 }

 async function save(){
  if(disabledReason||!readAuthority.current||inFlight.current||attempt&&!attempt.canRetry)return;
  inFlight.current=true;setSaving(true);
  try{
   const record=attempt?.record??planningMilestoneCreation(id,draft);
   let nextAttempt:Attempt={record,canRetry:false};
   try{
    const receipt=await createPlanningRecord(organizationId,projectId,record);
    nextAttempt={...nextAttempt,code:receipt.code};
   }catch(error){
    if(error instanceof PlanningRecordError&&error.uncertain)nextAttempt={record,canRetry:true};
    else if(!attempt)throw error;
    else nextAttempt={record,canRetry:false,rejection:error instanceof PlanningRecordError?error.code:'UNKNOWN'};
   }
   setAttempt(nextAttempt);
   try{await verify(nextAttempt);}catch{/* Keep the attempt available for another read. */}
  }catch(error){
   const code=error instanceof PlanningRecordError?error.code:error instanceof Error?error.message:'';
   throw Error(issueLabels[code]??refused);
  }finally{inFlight.current=false;setSaving(false);}
 }

 const planned=text('Date planifiée *','Planned date *');
 const forecast=text('Date prévisionnelle','Forecast date');
 const fields=<fieldset disabled={saving||Boolean(attempt)} className="min-w-0 space-y-4">
    <label className="block text-sm">{text('Nom du jalon *','Milestone name *')}<input required maxLength={300} value={draft.name} onChange={e=>change({name:e.target.value})} className={goldenInputClassName}/></label>
    <label className="block text-sm">{planned}<P6DateInput aria-label={planned} required value={draft.planned_date} min={isPlanningDate(project.start_date)?project.start_date:undefined} max={isPlanningDate(project.end_date)?project.end_date:undefined} onValueChange={planned_date=>change({planned_date})}/></label>
    <label className="block text-sm">{forecast}<P6DateInput aria-label={forecast} value={draft.forecast_date} onValueChange={forecast_date=>change({forecast_date})}/></label>
    <P6SearchableSelect label={text('Responsable','Owner')} value={draft.owner_employee_id}
     options={[{value:'',label:text('Non affecté','Unassigned')},...owners.map(owner=>({value:owner.id,label:owner.name}))]} onChange={owner_employee_id=>change({owner_employee_id})}/>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.critical} onChange={e=>change({critical:e.target.checked})}/>{text('Jalon critique','Critical milestone')}</label>
    <label className="block text-sm">Description<textarea rows={3} maxLength={20000} value={draft.description} onChange={e=>change({description:e.target.value})} className={goldenInputClassName}/></label>
   </fieldset>;
 return <P6Drawer title={text('Créer un jalon','Create a milestone')} size="standard" onClose={close}
  subtitle={text('Le jalon est ajouté au planning du projet courant.','The milestone is added to the current project schedule.')}>
  {attempt?<>
   {fields}
   <section ref={recoveryPanel} tabIndex={-1} className="space-y-3 text-sm" aria-label={text('Vérification du jalon','Milestone verification')} aria-busy={saving}>
    {attempt.code&&<p>{text('Référence reçue','Reference received')} · <strong>{attempt.code}</strong></p>}
    {saving?<p role="status">{text('Vérification auprès du registre des jalons…','Checking the milestone register…')}</p>
     :<p role="alert">{attempt.rejection?issueLabels[attempt.rejection]??refused:attempt.code
      ?text('La référence a été reçue, mais le registre ne confirme pas encore le jalon.','A reference was received, but the register has not confirmed the milestone yet.')
      :text('La réponse de création reste incertaine. Vérifiez le registre avant de créer un autre jalon.','The creation outcome is uncertain. Check the register before creating another milestone.')}</p>}
    {!canRead&&<p role="note">{text('La lecture de ce projet est requise pour vérifier le jalon.','Read access to this project is required to verify the milestone.')}</p>}
    {attempt.canRetry&&disabledReason&&canRead&&<p role="note">{issueLabels[disabledReason]}</p>}
    <div className="flex flex-wrap gap-2">
     <P6Button onClick={()=>void verifyOnly()} disabled={!canRead||saving}>{text('Vérifier le jalon enregistré','Verify the saved milestone')}</P6Button>
     {attempt.canRetry&&<P6Button onClick={()=>void save()} disabled={Boolean(disabledReason)||saving}>{text('Rejouer cette création','Retry this creation')}</P6Button>}
    </div>
   </section>
   {navigationConfirmation}{closeConfirmation}
  </>:<P6BusinessForm dirty={dirty} onSave={save} onCancel={close} valid={!disabledReason}
   disabledReason={disabledReason?issueLabels[disabledReason]:undefined} submitLabel={text('Créer le jalon','Create milestone')}>
   {fields}
  </P6BusinessForm>}
 </P6Drawer>;
}
