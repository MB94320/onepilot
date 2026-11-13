'use client';
import {useState} from 'react';
import {createClient} from '@/lib/supabase/client';
import {P6Drawer} from '@/components/p6/P6Primitives';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {createPlanningRecord,parsePlanningRecord} from '@/lib/projects/planningRecord';
import {projectFieldOptions} from '@/lib/projects/projectFieldReferences';
type Choice={id:string;name:string};
export function ProjectDeliverableCreateForm({orgId,projectId,tasks,milestones,people,onClose,onSaved}:{orgId:string;projectId:string;tasks:(Choice&{due_date?:string;assignee_employee_id?:string})[];milestones:Choice[];people:Choice[];onClose:()=>void;onSaved:()=>void}){
 const [id]=useState(()=>crypto.randomUUID());const [code,setCode]=useState('');
 const initialDraft={name:'',description:'',planned_date:'',task_id:'',milestone_id:'',owner_employee_id:'',acceptance_criteria:'',deliverable_type:'document'};
 const [draft,setDraft]=useState(initialDraft);const [initial]=useState(()=>JSON.stringify(initialDraft));
 const change=(patch:Partial<typeof draft>)=>setDraft(old=>({...old,...patch}));
 async function save(){
  let reference=code;
  if(!reference){const result=await createClient().rpc('next_project_code',{target_organization_id:orgId,target_year:new Date().getFullYear(),code_prefix:'DEL'});if(result.error||typeof result.data!=='string')throw Error('Référence de livrable indisponible.');reference=result.data;setCode(reference);}
  await createPlanningRecord(orgId,projectId,parsePlanningRecord({table:'project_deliverables',recordId:id,patch:{...draft,code:reference,milestone_id:draft.milestone_id||null,owner_employee_id:draft.owner_employee_id||null}}));onSaved();onClose();
 }
 return <P6Drawer size="large" expandable title="Créer un livrable" subtitle="Planification ; les contrôles internes, l’envoi et l’acceptation restent des étapes distinctes" onClose={onClose}><P6BusinessForm dirty={JSON.stringify(draft)!==initial} valid={Boolean(draft.name.trim()&&draft.task_id&&draft.planned_date&&draft.acceptance_criteria.trim())} onCancel={onClose} onSave={save}>
  <P6SearchableSelect label="Tâche source *" value={draft.task_id} options={[{value:'',label:'Choisir une tâche'},...tasks.map(t=>({value:t.id,label:t.name}))]} onChange={task_id=>{const task=tasks.find(t=>t.id===task_id);change({task_id,planned_date:task?.due_date??'',owner_employee_id:task?.assignee_employee_id??''});}}/>
  <label className="block text-sm">Livrable *<input required value={draft.name} onChange={event=>change({name:event.target.value})} className={goldenInputClassName}/></label>
  <P6SearchableSelect label="Type de livrable" value={draft.deliverable_type} options={projectFieldOptions('project_deliverables','deliverable_type')??[]} onChange={deliverable_type=>change({deliverable_type})}/>
  <label className="block text-sm">Description<textarea value={draft.description} onChange={event=>change({description:event.target.value})} className={goldenInputClassName}/></label>
  <P6SearchableSelect label="Responsable" value={draft.owner_employee_id} options={[{value:'',label:'Non renseigné'},...people.map(p=>({value:p.id,label:p.name}))]} onChange={owner_employee_id=>change({owner_employee_id})}/>
  <label className="block text-sm">Date planifiée *<P6DateInput aria-label="Date planifiée du livrable" value={draft.planned_date} onValueChange={planned_date=>change({planned_date})}/></label>
  <P6SearchableSelect label="Jalon lié" value={draft.milestone_id} options={[{value:'',label:'Aucun jalon lié'},...milestones.map(m=>({value:m.id,label:m.name}))]} onChange={milestone_id=>change({milestone_id})}/>
  <label className="block text-sm">Critères d’acceptation *<textarea required rows={4} value={draft.acceptance_criteria} onChange={event=>change({acceptance_criteria:event.target.value})} className={goldenInputClassName}/></label>
 </P6BusinessForm></P6Drawer>;
}
