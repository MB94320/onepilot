"use client";

import {P6EmptyState,P6PageHeader,P6SectionCard} from "@/components/p6/P6Primitives";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import type {ProjectObjectSummary} from "@/lib/projects/projectObjectConsultation";

const copy={
 FR:{denied:"Objet indisponible dans votre périmètre",unavailable:"Consultation indisponible",
  portfolio:"Portefeuille",lot:"Lot",title:"Identification",status:"Statut",
  states:{active:"Actif",planned:"Planifié",on_hold:"En attente",completed:"Terminé"}},
 EN:{denied:"Object unavailable in your scope",unavailable:"Consultation unavailable",
  portfolio:"Portfolio",lot:"Work package",title:"Identification",status:"Status",
  states:{active:"Active",planned:"Planned",on_hold:"On hold",completed:"Completed"}},
} as const;

type Props={state:"available";object:ProjectObjectSummary}|{state:"denied"|"unavailable"};

export function ProjectObjectConsultationPanel(props:Props){
 const labels=copy[useP6SelectorLanguage()==="EN"?"EN":"FR"];
 if(props.state!=="available")return <P6EmptyState title={labels[props.state]}/>;
 const {object}=props;
 return <div className="space-y-4">
  <P6PageHeader title={object.name} description={labels[object.scope]}/>
  <P6SectionCard title={labels.title}>
   <dl className="grid gap-2 text-[13px]">
    <div><dt className="font-semibold">Code</dt><dd>{object.code}</dd></div>
    <div><dt className="font-semibold">{labels.status}</dt><dd>{labels.states[object.status]}</dd></div>
   </dl>
  </P6SectionCard>
 </div>;
}
