'use client';

import {P6EmptyState,P6PageHeader,P6SectionCard} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import type {ThirdPartyConsultation} from '@/lib/business/thirdPartyConsultation';

const copy={
 FR:{denied:'Tiers indisponible dans votre périmètre',unavailable:'Consultation indisponible',
  title:'Consultation du tiers',legalName:'Raison sociale',client:'Client',supplier:'Fournisseur'},
 EN:{denied:'Third party unavailable in your scope',unavailable:'Consultation unavailable',
  title:'Third-party consultation',legalName:'Legal name',client:'Customer',supplier:'Supplier'},
} as const;

type Props={state:'available';party:ThirdPartyConsultation}|{state:'denied'|'unavailable'};

export function ThirdPartyConsultationPanel(props:Props){
 const language=useP6SelectorLanguage()==='EN'?'EN':'FR';
 const labels=copy[language];
 if(props.state!=='available')return <P6EmptyState title={labels[props.state]}/>;
 return <div className="space-y-4">
  <P6PageHeader title={labels.title} description={labels[props.party.role]}/>
  <P6SectionCard title={labels.legalName}>
   <p className="text-[13px]">{props.party.legalName}</p>
  </P6SectionCard>
 </div>;
}
