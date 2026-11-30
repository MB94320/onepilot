'use client';

import Link from 'next/link';
import {useParams} from 'next/navigation';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6PropertyGrid,P6SectionCard} from '@/components/p6/P6Primitives';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {deliverableReadDecision} from '@/lib/projects/deliverableReadDecision';
import {projectPlanningTaskId} from '@/lib/projects/projectDetailNavigation';
import {projectBillingDeliveryHref} from '@/lib/projects/projectBillingDeliveryNavigation';
import {projectHandoverOrderId} from '@/lib/projects/projectSemantics';
import {formatP6Date} from '@/lib/p6-ui/formatters';

export function ProjectDeliveryInvoiceReview({row,project}:{
 row:Record<string,unknown>;project:Record<string,unknown>;
}){
 const {orgId}=useParams<{orgId:string}>();
 const {active,allowedModules,loading,switching,error}=useP6Tenant();
 const english=useP6SelectorLanguage()==='EN';
 const projectId=projectPlanningTaskId(project.id);
 if(!orgId||!projectId||!active||loading||switching||error||
   (active.id!==orgId&&active.slug!==orgId)||row.organization_id!==active.id||project.organization_id!==active.id||
   projectPlanningTaskId(row.project_id)!==projectId||!projectPlanningTaskId(row.id)||row.archived_at||project.archived_at||
   !allowedModules.includes('projects')||!allowedModules.includes('finance'))return null;

 const text=(fr:string,en:string)=>english?en:fr;
 const missing=text('Non renseigné','Not provided');
 const locale=english?'en':'fr';
 const {clientDecision,evidence}=deliverableReadDecision(row,locale);
 const date=formatP6Date(typeof row.actual_delivery_date==='string'?row.actual_delivery_date:null,{locale,fallback:missing});
 const base='/'+encodeURIComponent(orgId);
 const invoiceHref=projectBillingDeliveryHref(orgId,row);
 const orderId=allowedModules.includes('commerce')?projectHandoverOrderId(project):null;

 return <P6SectionCard title={text('Préparer la facturation · BL / BdF','Prepare invoicing · delivery note and billing request')}>
  <P6PropertyGrid columns={2} items={[
   {label:text('Client du projet','Project customer'),value:typeof project.client_name==='string'&&project.client_name.trim()?project.client_name:missing},
   {label:text('Remise enregistrée','Recorded delivery'),value:date},
   {label:text('Décision client','Customer decision'),value:clientDecision.label},
   {label:text('Référence de preuve à vérifier','Evidence reference to verify'),
    value:<span className="break-all">{evidence.decisionReference??evidence.recordedReference??missing}</span>},
  ]}/>
  <p className="mt-3 text-sm">
   {text('Comparez la commande, les quantités et la période de prestation avec le BL signé ou la preuve de service dans GED. Rapprochez ensuite les montants HT et la devise avant de préparer le BdF.',
    'Compare the order, quantities and service period against the signed delivery note or proof of service in Documents. Reconcile net amounts and currency before preparing the billing request.')}
  </p>
  <div className="mt-3 flex flex-wrap gap-2">
   {orderId&&<Link href={base+'/commandes/'+orderId} prefetch={false} className={goldenSecondaryButtonClassName}>
    {text('Ouvrir la commande d’origine','Open the source order')}
   </Link>}
   {invoiceHref&&<Link href={invoiceHref} prefetch={false} className={goldenSecondaryButtonClassName}>
    {text('Rapprocher ce livrable dans Facturation','Review this deliverable in Billing')}
   </Link>}
  </div>
 </P6SectionCard>;
}
