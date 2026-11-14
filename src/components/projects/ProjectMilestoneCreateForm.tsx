'use client';

import {useEffect,useRef,useState} from 'react';
import {createClient} from '@/lib/supabase/client';
import {P6Button,P6Drawer} from '@/components/p6/P6Primitives';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useP6CanonicalDirtyGuard} from '@/components/p6/useP6DirtyGuard';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {isPlanningDate,planningMilestoneDraftIssue,planningMilestoneCreation,planningMilestoneReceipt,createPlanningRecord,PlanningRecordError,type PlanningMilestoneDraft} from '@/lib/projects/planningRecord';

const blankMilestone={name:'',description:'',planned_date:'',forecast_date:'',owner_employee_id:'',critical:false} satisfies PlanningMilestoneDraft;
type Attempt=Readonly<{record:ReturnType<typeof planningMilestoneCreation>;canRetry:boolean}>;

export function ProjectMilestoneCreateForm({organizationId,projectId,project,owners,canRead,canSave,onClose,onSaved}:{
 organizationId:string;projectId:string;project:{start_date?:unknown;end_date?:unknown};owners:{id:string;name:string}[];
 canRead:boolean;canSave:boolean;onClose:()=>void;onSaved:(row:Record<string,unknown>)=>void;
}){
 const english=useP6SelectorLanguage()==='EN';
 const [id]=useState(()=>crypto.randomUUID());
 const [draft,setDraft]=useState<PlanningMilestoneDraft>(blankMilestone);
 const [saving,setSaving]=useState(false);
 const [attempt,setAttempt]=useState<Attempt|null>(null);
 const [verificationError,setVerificationError]=useState(false);
 const reference=useRef('');
 const inFlight=useRef(false);
 const readAuthority=useRef(false);
 useEffect(()=>{readAuthority.current=canRead;return ()=>{readAuthority.current=false;};},[canRead,organizationId,projectId]);
 const text=(fr:string,en:string)=>english?en:fr;
 const dirty=Boolean(attempt)||Object.keys(draft).some(key=>draft[key as keyof PlanningMilestoneDraft]!==blankMilestone[key as keyof PlanningMilestoneDraft]);
 const {canDiscard,confirmation}=useP6CanonicalDirtyGuard(dirty,saving);
 const close=()=>{if(!inFlight.current)void canDiscard().then(confirmed=>{if(confirmed&&!inFlight.current)onClose();});};
 const disabledReason=planningMilestoneDraftIssue(draft,project,owners,canRead&&canSave);
 const issueLabels:Record<string,string>={
  PLANNING_CREATE_DENIED:text('Le droit de création Projet est requis.','Project write permission is required.'),
  PLANNING_NAME_REQUIRED:text('Renseignez le nom du jalon.','Enter the milestone name.'),
  INVALID_PLANNING_DATE:text('Renseignez une date planifiée et, si nécessaire, une date prévisionnelle valides.','Enter a valid planned date and, if needed, a valid forecast date.'),
  PLANNING_DATE_OUTSIDE_PROJECT:text('La date planifiée doit rester dans la période du projet.','The planned date must fall within the project dates.'),
  PLANNING_OWNER_SCOPE_MISMATCH:text('Choisissez un responsable accessible.','Choose an accessible owner.'),
  PLANNING_REFERENCE_UNAVAILABLE:text('La référence du jalon n’a pas pu être réservée.','The milestone reference could not be reserved.'),
  PLANNING_IDEMPOTENCY_CONFLICT:text('Le jalon enregistré ne correspond pas à cette saisie. Vérifiez le registre.','The saved milestone does not match these values. Check the register.'),
 };
 const cannotVerify=text('Création non confirmée. Vérifiez ce jalon avant toute nouvelle création.','Creation is unconfirmed. Check this milestone before creating another.');
 const change=(patch:Partial<PlanningMilestoneDraft>)=>setDraft(current=>({...current,...patch}));

 async function verify(record:Attempt['record']){
  const result=await createClient().from('project_milestones').select('*')
   .eq('id',record.recordId).eq('organization_id',organizationId).eq('project_id',projectId).is('archived_at',null).maybeSingle();
  const row=result.error?null:planningMilestoneReceipt(organizationId,projectId,record,result.data);
  if(!row||!readAuthority.current)return false;
  onSaved(row);
  onClose();
  return true;
 }

 async function verifyOnly(){
  if(!attempt||!canRead||inFlight.current)return;
  inFlight.current=true;setSaving(true);setVerificationError(false);
  try{if(!(await verify(attempt.record)))setVerificationError(true);}
  catch{setVerificationError(true);}
  finally{inFlight.current=false;setSaving(false);}
 }

 async function save(){
  if(disabledReason||!readAuthority.current||inFlight.current||attempt&&!attempt.canRetry)return;
  inFlight.current=true;setSaving(true);setVerificationError(false);
  try{
   if(!reference.current){
    const result=await createClient().rpc('next_project_code',{
     target_organization_id:organizationId,target_year:new Date().getFullYear(),code_prefix:'J',
    });
    if(result.error||typeof result.data!=='string'||!result.data.trim())throw Error('PLANNING_REFERENCE_UNAVAILABLE');
    reference.current=result.data;
   }
   const record=attempt?.record??planningMilestoneCreation(id,reference.current,draft);
   let canRetry=false;
   try{await createPlanningRecord(organizationId,projectId,record);}
   catch(error){
    if(error instanceof PlanningRecordError&&error.uncertain)canRetry=true;
    else if(!attempt)throw error;
   }
   setAttempt({record,canRetry});
   let confirmed=false;
   try{confirmed=await verify(record);}catch{confirmed=false;}
   if(!confirmed)setVerificationError(true);
  }catch(error){
   const code=error instanceof PlanningRecordError?error.code:error instanceof Error?error.message:'';
   throw Error(issueLabels[code]??text('La création du jalon a été refusée. Vérifiez les champs et vos droits.','Milestone creation was refused. Check the fields and your permissions.'));
  }finally{inFlight.current=false;setSaving(false);}
 }

 const planned=text('Date planifiée *','Planned date *');
 const forecast=text('Date prévisionnelle','Forecast date');
 return <P6Drawer title={text('Créer un jalon','Create a milestone')} size="standard" onClose={close}
  subtitle={text('Le jalon est ajouté au planning du projet courant.','The milestone is added to the current project schedule.')}>
  <P6BusinessForm dirty={dirty} onSave={save} onCancel={()=>{if(!inFlight.current)onClose();}} valid={!disabledReason&&(!attempt||attempt.canRetry)}
   disabledReason={disabledReason?issueLabels[disabledReason]:undefined}
   submitLabel={attempt?text('Rejouer cette création','Retry this creation'):text('Créer le jalon','Create milestone')}>
   <fieldset disabled={saving||Boolean(attempt)} className="min-w-0 space-y-4">
    <label className="block text-sm">{text('Nom du jalon *','Milestone name *')}<input required maxLength={300} value={draft.name} onChange={e=>change({name:e.target.value})} className={goldenInputClassName}/></label>
    <label className="block text-sm">{planned}<P6DateInput aria-label={planned} required value={draft.planned_date} min={isPlanningDate(project.start_date)?project.start_date:undefined} max={isPlanningDate(project.end_date)?project.end_date:undefined} onValueChange={planned_date=>change({planned_date})}/></label>
    <label className="block text-sm">{forecast}<P6DateInput aria-label={forecast} value={draft.forecast_date} onValueChange={forecast_date=>change({forecast_date})}/></label>
    <P6SearchableSelect label={text('Responsable','Owner')} value={draft.owner_employee_id}
     options={[{value:'',label:text('Non affecté','Unassigned')},...owners.map(owner=>({value:owner.id,label:owner.name}))]} onChange={owner_employee_id=>change({owner_employee_id})}/>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.critical} onChange={e=>change({critical:e.target.checked})}/>{text('Jalon critique','Critical milestone')}</label>
    <label className="block text-sm">Description<textarea rows={3} maxLength={20000} value={draft.description} onChange={e=>change({description:e.target.value})} className={goldenInputClassName}/></label>
   </fieldset>
   {attempt&&<P6Button onClick={()=>void verifyOnly()} disabled={!canRead||saving}>{text('Vérifier le jalon enregistré','Verify the saved milestone')}</P6Button>}
   {verificationError&&<p role="alert" className="text-sm">{cannotVerify}</p>}
  </P6BusinessForm>
  {confirmation}
 </P6Drawer>;
}
