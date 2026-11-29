'use client';
import {useId,useState} from 'react';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {qualityReferenceOptions} from '@/lib/business/taxonomies';
import {P6SectionCard} from '@/components/p6/P6Primitives';
import {auditMetadataStatusOptions} from '@/lib/projects/auditMetadataPolicy';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
export type AuditMetadataValues={project_id:string;audit_type:string;date1:string;employee_id:string;owner_name:string;status:string;comment:string;auditor_name?:string;audit_title?:string;audit_scope?:string;auditee_employee_ids?:string[];external_auditees?:string};
type Choice={id:string;label:string};
type AuditMetadataDraftSource={values:AuditMetadataValues;revision?:string};
const englishAuditTypes:Readonly<Record<string,string>>={avv:'Pre-sales',delivery:'Project delivery',closure:'Closeout',internal:'Internal',client:'Client'};
const englishAuditStatuses:Readonly<Record<string,string>>={planned:'Planned',in_progress:'In progress',blocked:'Blocked',cancelled:'Cancelled',completed:'Completed · historical result'};
export function AuditMetadataForm({initial:initialValues,initialRevision,editing,checklistStarted,projects,employees,onSave,onCancel,onProjectChange,contextReady=true}:{initial:AuditMetadataValues;initialRevision?:string;editing:boolean;checklistStarted:boolean;projects:Choice[];employees:Choice[];onSave:(value:AuditMetadataValues,source:AuditMetadataDraftSource)=>Promise<void>;onCancel:()=>void;onProjectChange?:(id:string)=>void;contextReady?:boolean}){
 // A background refetch may update the displayed permissions, but the draft
 // keeps the metadata and revision it was opened against.
 const [source]=useState<AuditMetadataDraftSource>(()=>({values:initialValues,revision:initialRevision}));
 const initial=source.values;
 const [values,setValues]=useState(initial);
 const language=useP6SelectorLanguage(),id=useId();
 const english=language==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const statusHint=!editing?text('Créé au statut Planifié. Le cycle d’audit pilote ensuite les validations et la clôture.','New audits start as Planned. The audit workflow handles approvals and closure.')
  :initial.status==='completed'?text('Le statut et le résultat historiques sont conservés.','The historical status and result are preserved.'):null;
 const hasAuditor='auditor_name'in initial;
 const dirty=JSON.stringify(values)!==JSON.stringify(initial);
 const update=(key:keyof AuditMetadataValues,value:string)=>setValues(current=>({...current,[key]:value}));
 const valid=Boolean(contextReady&&values.project_id&&values.date1&&values.owner_name.trim()&&(!hasAuditor||values.auditor_name?.trim())&&qualityReferenceOptions('audit_type').some(option=>option.value===values.audit_type));
 return <P6BusinessForm dirty={dirty} valid={valid} onCancel={onCancel} onSave={()=>onSave(values,source)}>
  <P6SectionCard title={text('Identification et pilotage','Audit details')}><div className="grid min-w-0 gap-4 sm:grid-cols-2">
   {'audit_title'in initial&&<label className="text-sm sm:col-span-2">{text('Objet de l’audit','Audit title')}<input className={goldenInputClassName} maxLength={240} value={values.audit_title??''} onChange={e=>update('audit_title',e.target.value)}/></label>}
   <label className="text-sm">{text('Projet / dossier','Project / record')} *<select required disabled={editing} className={goldenInputClassName} value={values.project_id} onChange={e=>{setValues(current=>({...current,project_id:e.target.value,employee_id:'',owner_name:'',auditee_employee_ids:[]}));onProjectChange?.(e.target.value);}}><option value="">{text('Choisir un projet autorisé','Choose an authorized project')}</option>{projects.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
   <label className="text-sm">{text('Type d’audit','Audit type')} *<select required disabled={checklistStarted} className={goldenInputClassName} value={values.audit_type} onChange={e=>update('audit_type',e.target.value)}>{qualityReferenceOptions('audit_type').map(item=><option key={item.value} value={item.value}>{english?(englishAuditTypes[item.value]??item.label):item.label}</option>)}</select></label>
   <label className="text-sm">{text('Date de l’audit','Audit date')} *<P6DateInput required value={values.date1} onValueChange={value=>update('date1',value)}/></label>
   <div><label className="block text-sm">{text('Statut','Status')}<select disabled={!editing||initial.status==='completed'} aria-describedby={statusHint?id+'-status':undefined} className={goldenInputClassName} value={!editing?'planned':values.status} onChange={e=>update('status',e.target.value)}>{(initial.status==='completed'?[{value:'completed',label:'Terminé · résultat historique'}]:auditMetadataStatusOptions).map(({value,label})=><option key={value} value={value}>{english?(englishAuditStatuses[value]??label):label}</option>)}</select></label>
    {statusHint&&<p id={id+'-status'} className="text-xs text-slate-500 dark:text-slate-400">{statusHint}</p>}
   </div>
  </div></P6SectionCard>
  <P6SectionCard title={text('Responsabilités et auditeurs','Owners and auditors')}><div className="grid min-w-0 gap-4 sm:grid-cols-2">
   <label className="text-sm">{text('Responsable interne','Internal owner')}<select className={goldenInputClassName} value={values.employee_id} onChange={e=>{const employee=employees.find(item=>item.id===e.target.value);setValues(current=>({...current,employee_id:e.target.value,owner_name:employee?.label??current.owner_name}));}}><option value="">{text('Responsable externe / non référencé','External or unlisted owner')}</option>{employees.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
   <label className="text-sm">{text('Nom du responsable','Owner name')} *<input required className={goldenInputClassName} value={values.owner_name} onChange={e=>setValues(current=>({...current,owner_name:e.target.value,employee_id:''}))}/></label>
   {hasAuditor&&<div><label className="block text-sm">{text('Auditeur / auditrice','Auditor')} *<input required aria-describedby={id+'-auditor'} className={goldenInputClassName} value={values.auditor_name??''} onChange={e=>update('auditor_name',e.target.value)}/></label>
    <p id={id+'-auditor'} className="text-xs text-slate-500 dark:text-slate-400">{text('L’auditeur est distinct du responsable interne. Un auditeur externe peut être nommé.','The auditor is separate from the internal owner. You may name an external auditor.')}</p>
   </div>}
  </div></P6SectionCard>
  {'audit_scope'in initial&&<P6SectionCard title={text('Périmètre et audités','Scope and auditees')}><label className="block text-sm">{text('Périmètre / référentiel complémentaire','Scope / additional standard')}<textarea className={goldenInputClassName} rows={3} value={values.audit_scope??''} onChange={e=>update('audit_scope',e.target.value)}/></label><label className="block text-sm">{text('Ressources auditées','Audited staff')}<select multiple aria-describedby={id+'-auditees'} className={goldenInputClassName} value={values.auditee_employee_ids??[]} onChange={e=>setValues(current=>({...current,auditee_employee_ids:Array.from(e.target.selectedOptions,option=>option.value)}))}>{employees.map(person=><option key={person.id} value={person.id}>{person.label}</option>)}</select></label><p id={id+'-auditees'} className="text-xs text-slate-500 dark:text-slate-400">{text('Vous pouvez sélectionner plusieurs ressources accessibles.','You can select more than one accessible staff member.')}</p><label className="block text-sm">{text('Audités externes / contexte','External auditees / context')}<textarea className={goldenInputClassName} rows={2} value={values.external_auditees??''} onChange={e=>update('external_auditees',e.target.value)}/></label></P6SectionCard>}
  {editing&&<p className="text-xs text-slate-500 dark:text-slate-400">{text('Le projet est conservé pour préserver les réponses et actions liées.','The project stays linked to preserve its responses and actions.')} {checklistStarted&&text('Le type est figé dès que la checklist commence. Créez un autre audit si le périmètre change.','The audit type locks once the checklist starts. Create another audit if the scope changes.')}</p>}
  <label className="block text-sm">{text('Commentaires','Comments')}<textarea className={goldenInputClassName} rows={3} value={values.comment} onChange={e=>update('comment',e.target.value)}/></label>
  <p className="text-xs text-slate-500 dark:text-slate-400">{text('La checklist détermine le score et la décision. Enregistrer ces informations laisse le résultat et les actions dans leur état actuel.','The checklist determines the score and decision. Saving these details preserves the result and action status.')}</p>
  {!valid&&<p className="text-xs text-slate-500 dark:text-slate-400">{!values.project_id?text('Choisissez un projet autorisé pour commencer.','Choose an authorized project to begin.'):
    !contextReady?text('Les droits d’écriture sur le projet doivent être confirmés.','Write access to the project must be confirmed before saving.'):
    hasAuditor?text('Renseignez le projet, la date, le responsable et l’auditeur.','Enter the project, date, owner and auditor.'):
    text('Renseignez le projet, la date et le responsable.','Enter the project, date and owner.')}</p>}
 </P6BusinessForm>;
}
