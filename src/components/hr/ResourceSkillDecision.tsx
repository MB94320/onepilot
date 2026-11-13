'use client';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useRef,useState} from 'react';
import {createClient} from '@/lib/supabase/client';
import {P6PropertyGrid,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {ResourceFormShell} from './ResourceFormShell';
import {resourceSkillValidation,resourceSkillLevel} from '@/lib/hr/resourceSkills';
import {goldenInputClassName,goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import {useResourceCapabilities} from './ResourceCapabilities';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {resourceSkillDecision,type SkillDecision} from '@/lib/hr/resourceSkillDecision';
type Row={id:string;employee_id:string;updated_at:string;current_level:unknown;initial_level?:unknown;target_level?:unknown;archived_at?:unknown;validation_status?:unknown;evidence?:unknown;skill_name?:unknown;self_assessed_level?:number|null;valid_until?:string|null};
export function ResourceSkillDecision({organizationId,row,onClose,onSaved}:{organizationId:string;row:Row;onClose:()=>void;onSaved:()=>Promise<unknown>}){
 const cap=useResourceCapabilities(),[decision,setDecision]=useState<SkillDecision|''>(''),[evidence,setEvidence]=useState(String(row.evidence??'')),[comment,setComment]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false);
 const [level,setLevel]=useState(resourceSkillLevel(row.current_level)?.toString()??''),[validUntil,setValidUntil]=useState(row.valid_until??'');
 const pending=useRef(false),[committed,setCommitted]=useState(false),[uncertain,setUncertain]=useState(false);
 const permitted=cap.canWrite&&(decision==='manager_validated'?cap.canValidate===true:decision==='hr_validated'?cap.canApprove===true:false);
 async function save(){
  if(!permitted||pending.current||committed||uncertain)return;
  pending.current=true;
  setError('');setSaving(true);
  let submitted=false;
  try{
   const command=resourceSkillDecision(row,decision as SkillDecision,evidence,comment,level===''?null:Number(level),validUntil||null);
   submitted=true;
   const result=await createClient().rpc('p6one_hr_save_skills' as never,{p_organization_id:organizationId,p_employee_id:row.employee_id,p_entries:[command]} as never);
   if(result.error&&!/^[A-Z0-9]{5}$/.test(result.error.code)){setUncertain(true);setError('Réponse de sauvegarde incertaine. Fermez puis relisez l’évaluation serveur avant toute nouvelle décision.');return;}
   if(result.error){setError(result.error.message==='RH_SKILL_CONCURRENT_UPDATE'?'L’évaluation a changé. Fermez cette fiche et rechargez-la.':result.error.message==='RH_SKILL_INDEPENDENT_EVIDENCED_VALIDATION_REQUIRED'?'La validation exige un évaluateur indépendant relié à une ressource de cette organisation, ainsi qu’une preuve.':'La validation a été refusée. Aucun succès n’est enregistré ; vérifiez votre autorité et la preuve.');return;}
   setCommitted(true);
   try{await onSaved();onClose();}catch{setError('Validation enregistrée. La relecture n’a pas abouti ; fermez puis rechargez l’évaluation, sans soumettre une seconde décision.');}
  }catch{setUncertain(submitted);setError(submitted?'Réponse de sauvegarde incertaine. Fermez puis relisez l’évaluation serveur avant toute nouvelle décision.':'Vérifiez le niveau explicite, la date, la preuve et la justification. Aucune décision n’a été envoyée.');}
  finally{pending.current=false;setSaving(false);}
 }
 return <ResourceFormShell title="Valider une compétence" description={String(row.skill_name??'Évaluation canonique')} onClose={onClose} onSubmit={event=>{event.preventDefault();return save();}} dirty={!committed&&(!!decision||evidence!==String(row.evidence??'')||!!comment||level!==(resourceSkillLevel(row.current_level)?.toString()??'')||validUntil!==(row.valid_until??''))} busy={saving} valid={permitted&&!committed&&!uncertain&&!!evidence.trim()&&!!comment.trim()&&level!==''} submitLabel="Enregistrer la validation" disabledReason={committed?'Décision déjà enregistrée.':uncertain?'Relisez le serveur avant une nouvelle décision.':!decision?'Choisissez une validation indépendante.':!permitted?'Une autorité indépendante est requise.':'Renseignez un niveau, la preuve et la justification.'}>
 <fieldset disabled={committed||uncertain} className="min-w-0 space-y-4"><P6PropertyGrid items={[{label:'Niveau initial',value:row.initial_level==null?'Non renseigné':String(row.initial_level)},{label:'Niveau actuel',value:row.current_level==null?'Non renseigné':String(row.current_level)},{label:'Niveau cible',value:row.target_level==null?'Non renseigné':String(row.target_level)},{label:'État actuel',value:<P6SemanticBadge label={resourceSkillValidation(row).label} tone={resourceSkillValidation(row).tone}/>}]}/>
 <p className="text-xs text-slate-600 dark:text-slate-300">Le serveur vérifie l’autorité et interdit l’auto-validation. Choisissez explicitement le niveau à valider ; la déclaration {row.self_assessed_level==null?'non renseignée':'N'+row.self_assessed_level} reste distincte. L’évaluateur, la date et l’audit sont enregistrés côté serveur.</p>
 <label className="block text-sm">Niveau validé<select className={goldenDatasetSelectClassName+' mt-1 w-full'} value={level} onChange={event=>setLevel(event.target.value)} disabled={saving}><option value="" disabled>Choisir un niveau</option>{[0,1,2,3,4].map(n=><option key={n} value={n}>N{n}</option>)}</select></label>
 <label className="block text-sm">Valide jusqu’au <span className="text-xs text-slate-500">(facultatif, aucune durée implicite)</span><P6DateInput aria-label="Fin de validité de la compétence"  className={goldenInputClassName+' mt-1 w-full'} value={validUntil} onValueChange={value=>setValidUntil(value)} disabled={saving}/></label>
 <label className="block text-sm">Validation<select className={goldenDatasetSelectClassName+' mt-1 w-full'} value={decision} onChange={event=>setDecision(event.target.value as SkillDecision|'')} disabled={saving}><option value="">Choisir une validation</option>{cap.canValidate&&<option value="manager_validated">Validation manager indépendante</option>}{cap.canApprove&&<option value="hr_validated">Validation RH indépendante</option>}</select></label>
 <label className="block text-sm">Preuve<textarea className={goldenInputClassName+' mt-1 min-h-24 w-full'} value={evidence} onChange={event=>setEvidence(event.target.value)} disabled={saving}/></label>
 <label className="block text-sm">Justification de la décision<textarea className={goldenInputClassName+' mt-1 min-h-20 w-full'} value={comment} onChange={event=>setComment(event.target.value)} disabled={saving}/></label>
 {error&&<p role="alert" className="rounded border border-rose-300 p-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
 <details className="text-xs"><summary className="cursor-pointer font-medium">Historique serveur de l’évaluation</summary><ResourceAuditPanel organizationId={organizationId} employeeId={row.employee_id} entityId={row.id}/></details>
 </fieldset></ResourceFormShell>;
}
