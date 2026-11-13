'use client';
import {P6Progress} from '@/components/p6/P6Progress';
import {p6ProgressValue} from '@/lib/p6-ui/cellPresentation';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {P6ActionMenu,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {useResourceCapabilities} from './ResourceCapabilities';
import {resourceReviewMeasures} from '@/lib/hr/resourceReviewMeasures';
type Row=Record<string,unknown>&{id:string};
const statuses:Record<string,string>={draft:'Brouillon',prepared:'Préparé',in_progress:'En cours',sent_to_manager:'Transmis au manager',manager_approved:'Validé manager',hr_provisional:'Validé RH',completed:'Terminé',delayed:'En retard',cancelled:'Annulé',archived:'Archivé'};
const text=(v:unknown)=>v===null||v===undefined||v===''?'Non renseigné':String(v);
const steps=(row:Row)=>Array.isArray(row.checklist_items)?row.checklist_items.filter(item=>item&&typeof item==='object') as Record<string,unknown>[]:[];
export function ResourceOperationalRegister({kind,rows,onOpen,onArchive,onRestore}:{kind:'onboarding'|'reviews';rows:Record<string,unknown>[];onOpen:(row:Row)=>void;onArchive:(row:Row)=>void;onRestore:(row:Row)=>void}){
 const cap=useResourceCapabilities(),data:Row[]=rows.map(row=>({...row,id:String(row.id)})),onboarding=kind==='onboarding';
 const status=(row:Row)=>row.archived_at?'Archivé':statuses[String(row.status)]??text(row.status);
 const progress=(row:Row)=>steps(row).some(s=>!['NA','not_applicable'].includes(String(s.status)))?text(row.progress_percent)+' %':'Non calculable';
 const actions=(row:Row)=><P6ActionMenu label={text(row.full_name??row.employee_number)} onView={()=>onOpen(row)} onEdit={cap.canWrite&&row.status!=='completed'?()=>onOpen(row):undefined} archived={!!row.archived_at} onArchive={cap.canWrite&&cap.canApprove?()=>onArchive(row):undefined} onReactivate={cap.canWrite&&cap.canApprove?()=>onRestore(row):undefined}/>;
 return <P6DataTable<Row> label={onboarding?'Plans d’intégration':'Registre des entretiens'} rows={data} contextKey={'rh-'+kind} canCopy={cap.canExport} canExport={cap.canExport}
  legend={onboarding?'Progression issue des étapes applicables ; 100 % ne vaut pas validation manager/RH ni clôture. Responsables et échéances utilisent les identifiants canoniques.':'Préparation, validation manager et validation RH sont distinctes. Aucune évaluation ne modifie automatiquement une compétence.'}
  exportConfig={{fileName:'rh-'+kind,columns:[
   {key:'id',label:'ID canonique',value:r=>r.id},
   {key:'resource',label:'Ressource',value:r=>text(r.full_name??r.employee_number)},
   {key:'status',label:'Statut',value:status},
   {key:'manager',label:'Responsable',value:r=>text(r.manager_name)},
   ...(onboarding?[
    {key:'start',label:'Début',value:(r:Row)=>text(r.start_date)},
    {key:'end',label:'Fin cible',value:(r:Row)=>text(r.target_end_date)},
    {key:'progress',label:'Progression',value:progress},
    {key:'steps',label:'Étapes et preuves',value:(r:Row)=>JSON.stringify(r.checklist_items??[])},
    {key:'notes',label:'Notes',value:(r:Row)=>text(r.notes)}
   ]:[
    {key:'cycle',label:'Cycle',value:(r:Row)=>text(r.cycle_name)},
    {key:'from',label:'Début période',value:(r:Row)=>text(r.period_start)},
    {key:'to',label:'Fin période',value:(r:Row)=>text(r.period_end)},
    {key:'date',label:'Date entretien',value:(r:Row)=>text(r.interview_date)},
    {key:'objectives',label:'Objectifs définis',value:(r:Row)=>text(r.objective_count)},
    {key:'done',label:'Objectifs atteints validés',value:(r:Row)=>text(resourceReviewMeasures(r).completed)},
    {key:'rating',label:'Note validée',value:(r:Row)=>text(resourceReviewMeasures(r).rating)},
    {key:'self',label:'Commentaire personne',value:(r:Row)=>text(r.employee_comment)},
    {key:'managerComment',label:'Commentaire manager',value:(r:Row)=>text(r.manager_comment)},
    {key:'details',label:'Préparation et items',value:(r:Row)=>JSON.stringify(r.review_details??{})}
   ]),
   {key:'managerProof',label:'Validation manager',value:r=>text(onboarding?r.manager_validation_status:r.manager_validated_at)},
   {key:'hrProof',label:'Validation RH',value:r=>text(onboarding?r.hr_validation_status:r.hr_validated_at)}
  ]}}
  columns={[
   {key:'person',label:'Ressource',value:r=>text(r.full_name??r.employee_number),filter:{kind:'text'}},
   {key:'status',label:'Statut',value:status,render:r=><P6SemanticBadge semanticValue={r.archived_at?'archived':String(r.status??'')} label={status(r)} detail={r.status==='hr_provisional'?'Validation RH provisoire ; clôture distincte à enregistrer.':undefined}/>,filter:{kind:'text'}},
   {key:'manager',label:'Responsable',value:r=>text(r.manager_name),filter:{kind:'text'}},
   ...(onboarding?[
    {key:'from',label:'Début',value:(r:Row)=>text(r.start_date)},
    {key:'to',label:'Fin cible',value:(r:Row)=>text(r.target_end_date)},
    {key:'progress',label:'Progression',value:progress},
    {key:'risk',label:'Risque',value:(r:Row)=>({normal:'Courant',watch:'À surveiller',high:'Élevé'} as Record<string,string>)[String(r.risk_level)]??'Non renseigné',secondary:true},
    {key:'steps',label:'Étapes',value:(r:Row)=>steps(r).length,secondary:true},
   ]:[
    {key:'cycle',label:'Cycle',value:(r:Row)=>text(r.cycle_name)},
    {key:'period',label:'Période',value:(r:Row)=>text(r.period_start)+' → '+text(r.period_end),secondary:true},
    {key:'date',label:'Entretien',value:(r:Row)=>text(r.interview_date)},
    {key:'count',label:'Objectifs définis',value:(r:Row)=>r.objective_count as number|null},
    {key:'done',label:'Objectifs atteints validés',value:(r:Row)=>resourceReviewMeasures(r).completed,secondary:true},
    {key:'rating',label:'Note validée (0–5)',value:(r:Row)=>resourceReviewMeasures(r).rating,render:(r:Row)=>text(resourceReviewMeasures(r).rating),secondary:true},
   ]),
   {key:'managerProof',label:'Validation manager',value:r=>(onboarding?r.manager_validation_status==='validated':!!r.manager_validated_at)?'Enregistrée':'Non enregistrée',secondary:true},
   {key:'hrProof',label:'Validation RH',value:r=>(onboarding?r.hr_validation_status==='validated':!!r.hr_validated_at)?'Enregistrée':'Non enregistrée',secondary:true},
  ]}
  actions={actions}
  renderCard={row=><article className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700"><div className="flex items-start justify-between gap-2"><h3 className="text-sm font-semibold">{text(row.full_name??row.employee_number)}</h3>{actions(row)}</div><P6SemanticBadge semanticValue={row.archived_at?'archived':String(row.status??'')} label={status(row)} detail={row.status==='hr_provisional'?'Validation RH provisoire ; clôture distincte à enregistrer.':undefined}/><dl className="grid grid-cols-2 gap-3 text-sm"><div><dt>Responsable</dt><dd>{text(row.manager_name)}</dd></div><div><dt>{onboarding?'Progression':'Date d’entretien'}</dt><dd>{onboarding?<P6Progress value={p6ProgressValue({key:'progress',label:'Progression'},progress(row))}/>:formatP6Date(String(row.interview_date??''))}</dd></div><div className="col-span-2"><dt>Période</dt><dd>{onboarding?formatP6Date(String(row.start_date??''))+' → '+formatP6Date(String(row.target_end_date??'')):formatP6Date(String(row.period_start??''))+' → '+formatP6Date(String(row.period_end??''))}</dd></div></dl></article>}
 />;
}
