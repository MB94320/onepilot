'use client';
import {useState} from 'react';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {qualityReferenceOptions} from '@/lib/business/taxonomies';
import {P6SectionCard} from '@/components/p6/P6Primitives';
import {auditMetadataStatusOptions} from '@/lib/projects/auditMetadataPolicy';
export type AuditMetadataValues={project_id:string;audit_type:string;date1:string;employee_id:string;owner_name:string;status:string;comment:string;auditor_name?:string;audit_title?:string;audit_scope?:string;auditee_employee_ids?:string[];external_auditees?:string};
type Choice={id:string;label:string};
export function AuditMetadataForm({initial,editing,checklistStarted,projects,employees,onSave,onCancel,onProjectChange,contextReady=true}:{initial:AuditMetadataValues;editing:boolean;checklistStarted:boolean;projects:Choice[];employees:Choice[];onSave:(value:AuditMetadataValues)=>Promise<void>;onCancel:()=>void;onProjectChange?:(id:string)=>void;contextReady?:boolean}){
 const [values,setValues]=useState(initial);
 const dirty=JSON.stringify(values)!==JSON.stringify(initial);
 const update=(key:keyof AuditMetadataValues,value:string)=>setValues(current=>({...current,[key]:value}));
 const valid=Boolean(contextReady&&values.project_id&&values.date1&&values.owner_name.trim()&&(!('auditor_name'in initial)||values.auditor_name?.trim())&&qualityReferenceOptions('audit_type').some(option=>option.value===values.audit_type));
 return <P6BusinessForm dirty={dirty} valid={valid} onCancel={onCancel} onSave={()=>onSave(values)}>
  <P6SectionCard title="Identification et pilotage"><div className="grid min-w-0 gap-4 sm:grid-cols-2">
   {'audit_title'in initial&&<label className="text-sm sm:col-span-2">Objet de l’audit<input className={goldenInputClassName} maxLength={240} value={values.audit_title??''} onChange={e=>update('audit_title',e.target.value)}/></label>}
   <label className="text-sm">Projet / dossier *<select required disabled={editing} className={goldenInputClassName} value={values.project_id} onChange={e=>{setValues(current=>({...current,project_id:e.target.value,employee_id:'',owner_name:'',auditee_employee_ids:[]}));onProjectChange?.(e.target.value);}}><option value="">Choisir un projet autorisé</option>{projects.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
   <label className="text-sm">Type d’audit *<select required disabled={checklistStarted} className={goldenInputClassName} value={values.audit_type} onChange={e=>update('audit_type',e.target.value)}>{qualityReferenceOptions('audit_type').map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
   <label className="text-sm">Date de l’audit *<P6DateInput required value={values.date1} onValueChange={value=>update('date1',value)}/></label>
   <label className="text-sm">Statut<select disabled={!editing||initial.status==='completed'} className={goldenInputClassName} value={!editing?'planned':values.status} onChange={e=>update('status',e.target.value)}>{(initial.status==='completed'?[{value:'completed',label:'Terminé · résultat historique'}]:auditMetadataStatusOptions).map(({value,label})=><option key={value} value={value}>{label}</option>)}</select>{!editing?<span className="text-xs text-slate-500 dark:text-slate-400">Créé au statut Planifié. Le cycle d’audit pilote ensuite les validations et la clôture.</span>:initial.status==='completed'?<span className="text-xs text-slate-500 dark:text-slate-400">Statut historique conservé ; modifier les métadonnées ne réécrit pas le résultat.</span>:null}</label>
  </div></P6SectionCard>
  <P6SectionCard title="Responsabilités et auditeurs"><div className="grid min-w-0 gap-4 sm:grid-cols-2">
   <label className="text-sm">Responsable interne<select className={goldenInputClassName} value={values.employee_id} onChange={e=>{const employee=employees.find(item=>item.id===e.target.value);setValues(current=>({...current,employee_id:e.target.value,owner_name:employee?.label??current.owner_name}));}}><option value="">Responsable externe / non référencé</option>{employees.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
   <label className="text-sm">Nom du responsable *<input required className={goldenInputClassName} value={values.owner_name} onChange={e=>setValues(current=>({...current,owner_name:e.target.value,employee_id:''}))}/></label>
   {'auditor_name'in initial&&<label className="text-sm">Auditeur / auditrice *<input required className={goldenInputClassName} value={values.auditor_name??''} onChange={e=>update('auditor_name',e.target.value)}/><span className="text-xs text-slate-500 dark:text-slate-400">L’auditeur est distinct du responsable interne. Un auditeur externe peut être nommé explicitement.</span></label>}
  </div></P6SectionCard>
  {'audit_scope'in initial&&<P6SectionCard title="Périmètre et audités"><label className="block text-sm">Périmètre / référentiel complémentaire<textarea className={goldenInputClassName} rows={3} value={values.audit_scope??''} onChange={e=>update('audit_scope',e.target.value)}/></label><label className="block text-sm">Ressources auditées<select multiple className={goldenInputClassName} value={values.auditee_employee_ids??[]} onChange={e=>setValues(current=>({...current,auditee_employee_ids:Array.from(e.target.selectedOptions,option=>option.value)}))}>{employees.map(person=><option key={person.id} value={person.id}>{person.label}</option>)}</select><span className="text-xs text-slate-500 dark:text-slate-400">Sélection multiple parmi les ressources accessibles.</span></label><label className="block text-sm">Audités externes / contexte<textarea className={goldenInputClassName} rows={2} value={values.external_auditees??''} onChange={e=>update('external_auditees',e.target.value)}/></label></P6SectionCard>}
  {editing&&<p className="text-xs text-slate-500 dark:text-slate-400">Le projet est conservé pour préserver les réponses et actions liées.{checklistStarted?' Le type est figé après démarrage de la checklist : créez un nouvel audit pour un autre périmètre.':''}</p>}
  <label className="block text-sm">Commentaires<textarea className={goldenInputClassName} rows={3} value={values.comment} onChange={e=>update('comment',e.target.value)}/></label>
  <p className="text-xs text-slate-500 dark:text-slate-400">Le score, la comparaison et la décision proviennent de la checklist. Enregistrer les métadonnées ne les réécrit pas et ne clôture aucune action.</p>
  {!valid&&<p className="text-xs text-slate-500 dark:text-slate-400">Renseignez le projet, la date et le responsable pour enregistrer.</p>}
 </P6BusinessForm>;
}
