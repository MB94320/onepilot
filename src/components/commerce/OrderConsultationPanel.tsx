'use client';

import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6EmptyState,P6PageHeader,P6SectionCard} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {formatConvertedMoney} from '@/lib/business/money';
import type {OrderConsultation} from '@/lib/business/orderConsultation';

const copy={
 FR:{denied:'Commande indisponible dans votre périmètre',unavailable:'Consultation indisponible',
  title:'Consultation de la commande',lines:'Lignes publiées',lot:'Lot',designation:'Désignation',quantity:'Quantité',
  price:'Prix unitaire',dueDate:'Échéance',status:'Statut',version:'Publication',
  states:{PENDING:'En attente',ACTIVE:'Active',DELIVERED:'Livrée',CANCELLED:'Annulée'}},
 EN:{denied:'Order unavailable in your scope',unavailable:'Consultation unavailable',
  title:'Order consultation',lines:'Published lines',lot:'Lot',designation:'Description',quantity:'Quantity',
  price:'Unit price',dueDate:'Due date',status:'Status',version:'Publication',
  states:{PENDING:'Pending',ACTIVE:'Active',DELIVERED:'Delivered',CANCELLED:'Cancelled'}},
} as const;

type Props={state:'available';order:OrderConsultation}|{state:'denied'|'unavailable'};
export function OrderConsultationPanel(props:Props){
 const language=useP6SelectorLanguage()==='EN'?'EN':'FR';
 const labels=copy[language],locale=language==='EN'?'en-GB':'fr-FR';
 if(props.state!=='available')return <P6EmptyState title={labels[props.state]}/>;
 const {order}=props;
 const publication=order.publication;
 return <div className="space-y-4">
  <P6PageHeader title={labels.title} description={`${labels.version} ${publication.version} · ${formatP6Date(publication.publishedAt,{locale:language==='EN'?'en':'fr'})}`}/>
  <P6SectionCard title={labels.lines}>
   <P6DataTable<OrderConsultation['lines'][number]>
    contextKey="commerce-order-consultation" label={labels.lines} rows={order.lines}
    exportConfig={{fileName: `commande-publiee-v${publication.version}`}}
    columns={[
     {key:'lot',label:labels.lot,value:row=>row.lot},
     {key:'designation',label:labels.designation,value:row=>row.designation},
     {key:'quantity',label:labels.quantity,value:row=>row.quantity},
     {key:'unitPrice',label:labels.price,value:row=>row.unitPrice,
      displayValue:row=>formatConvertedMoney({total_amount:row.unitPrice,currency:publication.currency,status:'SAME_CURRENCY'},locale)},
     {key:'dueDate',label:labels.dueDate,value:row=>row.dueDate,displayValue:row=>formatP6Date(row.dueDate,{locale:language==='EN'?'en':'fr'})},
     {key:'status',label:labels.status,value:row=>labels.states[row.status]},
    ]}/>
  </P6SectionCard>
 </div>;
}
