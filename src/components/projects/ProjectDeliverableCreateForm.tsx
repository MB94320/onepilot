'use client';
import {useRef,useState} from 'react';
import {createClient} from '@/lib/supabase/client';
import {P6Button,P6Drawer} from '@/components/p6/P6Primitives';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useP6CanonicalDirtyGuard} from '@/components/p6/useP6DirtyGuard';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {createPlanningRecord,PlanningRecordError,parsePlanningRecord,planningDeliverableChangeSource,planningDeliverableDraft,planningDeliverableDraftIssue,planningRecordError,type PlanningDeliverableChoice,type PlanningDeliverableDraft,type PlanningDeliverableOverrides} from '@/lib/projects/planningRecord';
import {projectFieldOptions} from '@/lib/projects/projectFieldReferences';

const enTypes:Record<string,string>={document:'Document',report:'Report',software:'Software',hardware:'Hardware',service:'Service',other:'Other'};

export function ProjectDeliverableCreateForm({orgId,projectId,tasks,milestones,people,initialTaskId,initialMilestoneId,canSave=true,onClose,onSaved}:{
 orgId:string;projectId:string;tasks:PlanningDeliverableChoice[];milestones:PlanningDeliverableChoice[];people:PlanningDeliverableChoice[];
 initialTaskId?:string;initialMilestoneId?:string;canSave?:boolean;onClose:()=>void;onSaved:(id:string)=>void;
}){
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const [id]=useState(()=>crypto.randomUUID());
 const code=useRef('');
 const submissionInFlight=useRef(false);
 const overrides=useRef<PlanningDeliverableOverrides>({});
 const [initial]=useState(()=>planningDeliverableDraft(tasks,milestones,people,initialTaskId,initialMilestoneId));
 const [draft,setDraft]=useState(initial);
 const [saving,setSaving]=useState(false);
 const [unconfirmed,setUnconfirmed]=useState<{draft:PlanningDeliverableDraft;overrides:PlanningDeliverableOverrides}|null>(null);
 const [dateReset,setDateReset]=useState(0);
 const dirty=unconfirmed!==null||JSON.stringify(draft)!==JSON.stringify(initial);
 const {canDiscard,confirmation}=useP6CanonicalDirtyGuard(dirty,saving);
 const change=(patch:Partial<PlanningDeliverableDraft>)=>setDraft(old=>({...old,...patch}));
 function updateSource(source:Partial<Pick<PlanningDeliverableDraft,'task_id'|'milestone_id'>>){
  const manuallyEntered={...overrides.current};
  setDraft(current=>planningDeliverableChangeSource(current,source,{tasks,milestones,people},manuallyEntered));
 }
 const attemptChanged=!!unconfirmed&&JSON.stringify(draft)!==JSON.stringify(unconfirmed.draft);
 const issue=attemptChanged?'PLANNING_RESTORE_ATTEMPT':planningDeliverableDraftIssue(draft,{tasks,milestones,people,initialTaskId,initialMilestoneId,canSave});
 const issueLabel=issue?planningRecordError(issue,english):undefined;
 async function save(){
  if(issue||submissionInFlight.current)return;
  submissionInFlight.current=true;
  setSaving(true);
  try{
   if(!code.current){
    const result=await createClient().rpc('next_project_code',{target_organization_id:orgId,target_year:new Date().getFullYear(),code_prefix:'DEL'});
    if(result.error||typeof result.data!=='string'||!result.data.trim())throw Error('PLANNING_REFERENCE_UNAVAILABLE');
    code.current=result.data;
   }
   const record=await createPlanningRecord(orgId,projectId,parsePlanningRecord({table:'project_deliverables',recordId:id,
    patch:{...draft,name:draft.name.trim(),code:code.current,milestone_id:draft.milestone_id||null,owner_employee_id:draft.owner_employee_id||null}}));
   onSaved(record.recordId);
   onClose();
  }catch(error){
   if(error instanceof PlanningRecordError&&error.uncertain){
    const attempt={draft,overrides:{...overrides.current}};
    setUnconfirmed(previous=>previous??attempt);
   }
   throw Error(planningRecordError(error instanceof PlanningRecordError?error.code:error instanceof Error?error.message:'PLANNING_CREATE_UNCONFIRMED',english));
  }finally{submissionInFlight.current=false;setSaving(false);}
 }
 return <P6Drawer size="large" expandable title={text('Créer un livrable','Create a deliverable')}
  subtitle={text('Les contrôles internes, l’envoi et la décision client suivent leur propre circuit.','Internal controls, submission and the customer decision have their own workflow.')}
  onClose={()=>void canDiscard().then(result=>{if(result)onClose();})}>
  <P6BusinessForm dirty={dirty} valid={!issue} disabledReason={issueLabel} onCancel={onClose} onSave={save}>
  <fieldset disabled={saving} className="min-w-0 space-y-4">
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
  </P6BusinessForm>{confirmation}
 </P6Drawer>;
}
