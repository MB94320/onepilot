"use client";

import { P6CoverageNotice,P6PropertyGrid,P6SectionCard } from "@/components/p6/P6Primitives";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import type { AdminPlatformRuntimeConfiguration } from "@/lib/admin/adminPlatformRuntimeConfiguration";

const copy={
 FR:{
  title:"Configuration de sécurité de cette instance",demo:"Périmètre du déploiement",recovery:"Politique de récupération MFA",
  delay:"Délai prévu par la politique",entry:"Point d’entrée DEMO",instance:"Instance DEMO isolée",unmatched:"Hors instance DEMO reconnue",
  demo_guard:"Garde de session DEMO",production_policy:"Politique hébergée configurée",qa_policy:"Politique QA locale configurée",
  not_configured:"Récupération non configurée",invalid:"Configuration non vérifiable",
  unavailable:"Session plateforme AAL2 requise",scope:"L’état reflète la configuration du serveur. Aucun envoi ni test de récupération n’est déclenché.",
  seconds:(value:number)=>value===300?"5 minutes":"24 heures",
 },
 EN:{
  title:"Security configuration of this instance",demo:"Deployment scope",recovery:"MFA recovery policy",
  delay:"Policy delay",entry:"DEMO entry point",instance:"Isolated DEMO instance",unmatched:"Outside a recognized DEMO instance",
  demo_guard:"DEMO session guard",production_policy:"Hosted policy configured",qa_policy:"Local QA policy configured",
  not_configured:"Recovery not configured",invalid:"Configuration cannot be verified",
  unavailable:"Platform AAL2 session required",scope:"This reflects server configuration. No recovery test or message is triggered.",
  seconds:(value:number)=>value===300?"5 minutes":"24 hours",
 },
} as const;

export function AdminPlatformRuntimeSettings({configuration}:{configuration:AdminPlatformRuntimeConfiguration|null}){
 const labels=copy[useP6SelectorLanguage()==="EN"?"EN":"FR"];
 return <P6SectionCard title={labels.title}>
  {!configuration?<P6CoverageNotice title={labels.unavailable}>{labels.scope}</P6CoverageNotice>:<>
   <P6PropertyGrid columns={2} items={[
    {label:labels.demo,value:configuration.demo==="instance"?labels.instance:configuration.demo==="entry"?labels.entry:labels.unmatched},
    {label:labels.recovery,value:labels[configuration.recovery]},
    ...(configuration.delaySeconds===null?[]:[{label:labels.delay,value:labels.seconds(configuration.delaySeconds)}]),
   ]}/>
   <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{labels.scope}</p>
  </>}
 </P6SectionCard>;
}
