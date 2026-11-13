'use client';
import {P6Accordion,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {formatP6Currency,formatP6Date,formatP6DateTime,formatP6Number} from '@/lib/p6-ui/formatters';
import {gateDecisionLabel} from '@/lib/business/gates';
import {projectStatusSemantic} from '@/lib/projects/projectSemantics';
import {P6RecordStatusBadge} from '@/components/p6/P6BusinessBadge';
export type BaselineSnapshotData={schemaVersion?:number;capturedAt?:string;
 tasks?:{id:string;code:string;wbs:string;name:string}[];
 budget?:{currency:string;budget:number|null;sold:number|null;baselineBudget:number|null};
 launchReview?:{id:string;decision:string|null;decidedAt:string|null};
 staffing?:{id:string;resourceId:string;taskId:string|null;hours:number|null;allocation:number|null;startDate:string|null;endDate:string|null;status:string}[];
 milestones?:{id:string;code:string;name:string;plannedDate:string|null;forecastDate:string|null;status:string}[];
 deliverables?:{id:string;code:string;name:string;taskId:string|null;milestoneId:string|null;plannedDate:string|null;replannedDate:string|null;status:string;acceptanceCriteria:string|null}[];
 dependencies?:{id:string;predecessor:string;successor:string;type:string;lagDays:number}[];
 financePeriods?:{id:string;start:string;forecastSales:number|null;forecastCost:number|null;forecastInvoice:number|null;invoiced:number|null;actualCost:number|null}[];
 actions?:{id:string;code:string;title:string;status:string;ownerId:string|null;dueDate:string|null}[];
};
/** Read-only evidence of canonical source records, never a second editable master. */
export function ProjectBaselineSnapshot({snapshot,people,canExport=false}:{snapshot:BaselineSnapshotData;people:{id:string;name:string}[];canExport?:boolean}){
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
  <P6DataTable canExport={canExport} label="Jalons figés" rows={snapshot.milestones??[]} columns={[
   {key:'code',label:'Référence',value:r=>r.code},{key:'name',label:'Jalon',value:r=>r.name},
   {key:'planned',label:'Date prévue historique',value:r=>r.plannedDate,render:r=>formatP6Date(r.plannedDate)},
   {key:'current',label:'Date courante du snapshot',value:r=>r.forecastDate??r.plannedDate,render:r=>formatP6Date(r.forecastDate??r.plannedDate)},
  ]}/>
  <P6DataTable canExport={canExport} label="Livrables figés" rows={snapshot.deliverables??[]} columns={[
   {key:'code',label:'Référence',value:r=>r.code},{key:'name',label:'Livrable',value:r=>r.name},
   {key:'current',label:'Date courante du snapshot',value:r=>r.replannedDate??r.plannedDate,render:r=>formatP6Date(r.replannedDate??r.plannedDate)},
   {key:'acceptance',label:'Critères d’acceptation',value:r=>r.acceptanceCriteria??'Non renseignés'},
  ]}/>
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
