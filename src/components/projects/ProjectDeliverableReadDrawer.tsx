'use client';

import Link from 'next/link';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6Drawer,P6PropertyGrid,P6SectionCard} from '@/components/p6/P6Primitives';
import {P6RecordStatusBadge,P6SemanticBadge} from '@/components/p6/P6BusinessBadge';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {deliverableReadDecision} from '@/lib/projects/deliverableReadDecision';
import {ProjectDeliverableEvidence} from './ProjectDeliverableEvidence';
import {ProjectDeliveryInvoiceReview} from './ProjectDeliveryInvoiceReview';

export function ProjectDeliverableReadDrawer({row,project,onClose,onEdit,qualityHref}:{
 row:Record<string,unknown>;project:Record<string,unknown>;onClose:()=>void;onEdit?:()=>void;qualityHref:string|null;
}){
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const missing=text('Non renseigné','Not provided');
 const value=(field:string)=>{const stored=row[field];return typeof stored==='string'&&stored.trim()?stored:missing;};
 const day=(field:string)=>{const stored=row[field];return formatP6Date(typeof stored==='string'?stored:null,{locale:english?'en':'fr',fallback:missing});};
 const {clientDecision,firstPass,evidence}=deliverableReadDecision(row,english?'en':'fr');
 const productionStatus=String(row.status??'');
 const deliveryStatuses:Record<string,string>={draft:'Draft',planned:'Planned',open:'Open',in_progress:'In progress',completed:'Completed',delivered:'Delivered',accepted:'Accepted',cancelled:'Cancelled',archived:'Archived'};
 return <P6Drawer title={String(row.name??text('Livrable','Deliverable'))} subtitle={typeof row.code==='string'?row.code:undefined} size="large" expandable onClose={onClose}
  status={<P6RecordStatusBadge status={productionStatus} label={english?(deliveryStatuses[productionStatus.toLowerCase()]??'Unknown status'):undefined}/>}
  actions={onEdit&&<P6Button onClick={onEdit}>{text('Modifier le livrable','Edit deliverable')}</P6Button>}
  footer={<><P6Button onClick={onClose}>{text('Retour aux livrables','Back to deliverables')}</P6Button>{qualityHref&&<Link href={qualityHref} prefetch={false} className={goldenSecondaryButtonClassName}>{text('Ouvrir la fiche Qualité','Open the Quality record')}</Link>}</>}>
  <P6SectionCard title={text('Engagement et remise','Commitment and delivery')}>
   <P6PropertyGrid columns={2} items={[
    {label:text('Responsable','Owner'),value:value('owner_name')},
    {label:text('Date planifiée','Planned date'),value:day('planned_date')},
    {label:text('Date replanifiée','Rescheduled date'),value:day('replanned_date')},
    {label:text('Date de remise constatée','Recorded delivery date'),value:day('actual_delivery_date')},
    {label:text('Conforme au premier passage','First-pass quality'),value:firstPass},
    {label:text('Date du premier passage','First-pass assessment date'),value:day('first_time_right_date')},
   ]}/>
  </P6SectionCard>
  <P6SectionCard title={text('Acceptation et preuve','Acceptance and evidence')}>
   <P6PropertyGrid columns={2} items={[
    {label:text('Décision client','Client decision'),value:<P6SemanticBadge label={clientDecision.label} tone={clientDecision.tone}/>},
    {label:text('Date de décision','Decision date'),value:day('accepted_date')},
    {label:text('Décideur client','Client decision maker'),value:value('approver_name')},
    {label:text('Critères d’acceptation','Acceptance criteria'),value:<span className="whitespace-pre-wrap break-words">{value('acceptance_criteria')}</span>},
    {label:text('Référence de preuve enregistrée','Recorded evidence reference'),value:<span className="whitespace-pre-wrap break-all">{evidence.recordedReference??missing}</span>},
    {label:text('Référence mentionnée dans le commentaire de décision','Reference cited in the decision comment'),value:<span className="whitespace-pre-wrap break-all">{evidence.decisionReference??missing}</span>},
    {label:text('Commentaire ou réserves','Comments or reservations'),value:<span className="whitespace-pre-wrap break-words">{evidence.comment??missing}</span>},
    {label:text('Motif de rejet','Reason for rejection'),value:value('rejection_reason')},
   ]}/>
   <ProjectDeliverableEvidence row={row} surface="projects"/>
   {evidence.recordedDelivery&&<p className="mt-3 text-sm">{text('La date de remise est enregistrée. La preuve de transmission ne peut pas être vérifiée depuis cette fiche.','The delivery date is recorded. The transmission evidence cannot be verified from this record.')}</p>}
  </P6SectionCard>
  <ProjectDeliveryInvoiceReview row={row} project={project}/>
 </P6Drawer>;
}
