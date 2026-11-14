'use client';
import {P6Accordion,P6EmptyState,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {projectBaselineSchedule,type BaselineSchedule} from './projectBaselineSchedule';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {formatP6Currency,formatP6Date,formatP6DateTime,formatP6Number} from '@/lib/p6-ui/formatters';
import {gateDecisionLabel} from '@/lib/business/gates';
import {projectStatusSemantic} from '@/lib/projects/projectSemantics';
import {P6RecordStatusBadge} from '@/components/p6/P6BusinessBadge';
export type BaselineSnapshotData=BaselineSchedule & {schemaVersion?:number;capturedAt?:string;
 budget?:{currency:string;budget:number|null;sold:number|null;baselineBudget:number|null};
 launchReview?:{id:string;decision:string|null;decidedAt:string|null};
 staffing?:{id:string;resourceId:string;taskId:string|null;hours:number|null;allocation:number|null;startDate:string|null;endDate:string|null;status:string}[];
 financePeriods?:{id:string;start:string;forecastSales:number|null;forecastCost:number|null;forecastInvoice:number|null;invoiced:number|null;actualCost:number|null}[];
 actions?:{id:string;code:string;title:string;status:string;ownerId:string|null;dueDate:string|null}[];
};
/** Read-only evidence of canonical source records, never a second editable master. */
export function ProjectBaselineSnapshot({snapshot,people,canExport=false}:{snapshot:BaselineSnapshotData;people:{id:string;name:string}[];canExport?:boolean}){
 const english=useP6SelectorLanguage()==='EN';
 const locale=english?'en':'fr';
 const t=(fr:string,en:string)=>english?en:fr;
 const missing=t('Non renseigné','Not provided');
 const sourceMissing=t('Section absente de cet instantané.','This section was not captured in the snapshot.');
 const empty=t('Aucun objet dans cette section de l’instantané.','This snapshot section contains no records.');
 const code=t('Référence','Reference');
 const milestone=t('Jalon','Milestone');
 const date=(value:string|null|undefined)=>formatP6Date(value,{locale,fallback:missing});
 const hours=(value:number|null|undefined)=>typeof value==='number'&&Number.isFinite(value)
  ? `${formatP6Number(value,{locale,precision:1})} h` : missing;
 const schedule=projectBaselineSchedule(snapshot,{notLinked:t('Non rattaché','Not linked'),missingReference:t('Référence absente de l’instantané','Reference missing from snapshot')});
 const currency=snapshot.budget?.currency??'EUR';
 const person=(id:string|null)=>people.find(p=>p.id===id)?.name??id??'Non renseigné';
 const task=(id:string|null)=>{const item=snapshot.tasks?.find(t=>t.id===id);return item?`${item.wbs||item.code} · ${item.name}`:id??'Non rattaché';};
 if(snapshot.schemaVersion!==2)return <p className="text-xs">Snapshot historique conservé dans son format original ; aucune source nouvelle n’a été ajoutée rétrospectivement.</p>;
 return <P6Accordion title="Sources structurées de la baseline" defaultOpen>
  <p className="text-xs">Ces sources sont capturées côté serveur et figées à la validation du DOCUMENT. Les nouvelles évolutions exigent une nouvelle version ; une baseline avec conditions n’autorise ni production ni livraison automatiquement. Les rémunérations et taux internes des ressources sont exclus.</p>
  <P6PropertyGrid columns={2} items={[
   {label:'Sources capturées',value:formatP6DateTime(snapshot.capturedAt)},
   {label:'Gate LAUNCH de référence',value:snapshot.launchReview?`${gateDecisionLabel('LAUNCH',snapshot.launchReview.decision??'Non décidé')} · ${snapshot.launchReview.id}`:'Non décidé'},
   {label:'Budget de référence',value:formatP6Currency(snapshot.budget?.budget,{currency,fallback:'Non renseigné'})},
   {label:'CA contractuel',value:formatP6Currency(snapshot.budget?.sold,{currency,fallback:'Non renseigné'})},
   {label:'Affectations du snapshot',value:`${snapshot.staffing?.length??0} · ${formatP6Number((snapshot.staffing??[]).reduce((sum,s)=>sum+Number(s.hours??0),0))} h planifiées, pas réalisées`},
  ]}/>
  <P6DataTable canExport={canExport} label="Affectations figées" rows={snapshot.staffing??[]} columns={[
   {key:'resource',label:'Ressource',value:r=>person(r.resourceId)},{key:'task',label:'WBS',value:r=>task(r.taskId)},
   {key:'start',label:'Début',value:r=>r.startDate,render:r=>formatP6Date(r.startDate)},{key:'end',label:'Fin',value:r=>r.endDate,render:r=>formatP6Date(r.endDate)},
   {key:'hours',label:'Charge (h)',value:r=>r.hours,render:r=>`${formatP6Number(r.hours)} h`},{key:'status',label:'État source',value:r=>projectStatusSemantic(r.status).label,render:r=><P6RecordStatusBadge status={r.status}/>},
  ]}/>
  <P6Accordion title={t('Planning de référence','Baseline schedule')} defaultOpen>
   <p className="my-2 text-sm">{t('Les tâches, dépendances, jalons et livrables ci-dessous sont ceux de la version affichée.','The tasks, dependencies, milestones and deliverables below come from the version on screen.')}</p>
   {schedule.tasks ? <P6DataTable canExport={canExport} label={t('Tâches WBS figées','Captured WBS tasks')} rows={schedule.tasks} emptyTitle={empty} columns={[
    {key:'code',label:'WBS',value:r=>r.code},{key:'name',label:t('Tâche','Task'),value:r=>r.name},
    {key:'start',label:t('Début planifié','Planned start'),value:r=>r.startDate,render:r=>date(r.startDate)},
    {key:'due',label:t('Échéance planifiée','Planned due date'),value:r=>r.dueDate,render:r=>date(r.dueDate)},
    {key:'hours',label:t('Charge planifiée (h)','Planned work (h)'),value:r=>r.plannedHours,render:r=>hours(r.plannedHours)},
   ]}/> : <P6EmptyState title={t('Tâches WBS','WBS tasks')} description={sourceMissing}/>}
   {schedule.dependencies ? <P6DataTable canExport={canExport} label={t('Dépendances figées','Captured dependencies')} rows={schedule.dependencies} emptyTitle={empty} columns={[
    {key:'predecessor',label:t('Prédécesseur','Predecessor'),value:r=>r.predecessorLabel},
    {key:'successor',label:t('Successeur','Successor'),value:r=>r.successorLabel},
    {key:'type',label:'Type',value:r=>r.type},
    {key:'lag',label:t('Décalage (j)','Lag (days)'),value:r=>r.lagDays,render:r=>formatP6Number(r.lagDays,{locale,fallback:missing})},
   ]}/> : <P6EmptyState title={t('Dépendances','Dependencies')} description={sourceMissing}/>}
   {schedule.milestones ? <P6DataTable canExport={canExport} label={t('Jalons figés','Captured milestones')} rows={schedule.milestones} emptyTitle={empty} columns={[
    {key:'code',label:code,value:r=>r.code},{key:'name',label:milestone,value:r=>r.name},
    {key:'planned',label:t('Date planifiée','Planned date'),value:r=>r.plannedDate,render:r=>date(r.plannedDate)},
    {key:'forecast',label:t('Date prévisionnelle','Forecast date'),value:r=>r.forecastDate,render:r=>date(r.forecastDate)},
   ]}/> : <P6EmptyState title={t('Jalons','Milestones')} description={sourceMissing}/>}
   {schedule.deliverables ? <P6DataTable canExport={canExport} label={t('Livrables figés','Captured deliverables')} rows={schedule.deliverables} emptyTitle={empty} columns={[
    {key:'code',label:code,value:r=>r.code},{key:'name',label:t('Livrable','Deliverable'),value:r=>r.name},
    {key:'task',label:t('Tâche WBS','WBS task'),value:r=>r.taskLabel},
    {key:'milestone',label:milestone,value:r=>r.milestoneLabel},
    {key:'planned',label:t('Date planifiée','Planned date'),value:r=>r.plannedDate,render:r=>date(r.plannedDate)},
    {key:'replanned',label:t('Date replanifiée','Rescheduled date'),value:r=>r.replannedDate,render:r=>date(r.replannedDate)},
    {key:'acceptance',label:t('Critères d’acceptation','Acceptance criteria'),value:r=>r.acceptanceCriteria??missing},
   ]}/> : <P6EmptyState title={t('Livrables','Deliverables')} description={sourceMissing}/>}
  </P6Accordion>
  <P6DataTable canExport={canExport} label="Plan financier figé" rows={snapshot.financePeriods??[]} columns={[
   {key:'period',label:'Période · début',value:r=>r.start,render:r=>formatP6Date(r.start)},
   {key:'sales',label:'Vente prévue',value:r=>r.forecastSales,render:r=>formatP6Currency(r.forecastSales,{currency})},
   {key:'cost',label:'Coût prévu',value:r=>r.forecastCost,render:r=>formatP6Currency(r.forecastCost,{currency})},
   {key:'invoice',label:'Facturation prévue',value:r=>r.forecastInvoice,render:r=>formatP6Currency(r.forecastInvoice,{currency})},
   {key:'actual',label:'Facturé',value:r=>r.invoiced,render:r=>formatP6Currency(r.invoiced,{currency})},
  ]}/>
  <P6DataTable canExport={canExport} label="Conditions et actions du snapshot" rows={snapshot.actions??[]} columns={[
   {key:'code',label:'Référence',value:r=>r.code},{key:'title',label:'Action',value:r=>r.title},
   {key:'owner',label:'Responsable',value:r=>person(r.ownerId)},{key:'due',label:'Échéance',value:r=>r.dueDate,render:r=>formatP6Date(r.dueDate)},
   {key:'status',label:'État source',value:r=>projectStatusSemantic(r.status).label,render:r=><P6RecordStatusBadge status={r.status}/>},
  ]}/>
 </P6Accordion>;
}
