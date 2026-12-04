"use client";

import Link from "next/link";
import PageHelp from "@/components/ui/PageHelp";
import { AdminPlatformSectionSelector,adminPlatformHelp } from "@/components/admin/AdminPlatformNavigation";
import { P6Button,P6CoverageNotice,P6PageHeader,P6PageShell,P6PropertyGrid,P6SectionCard } from "@/components/p6/P6Primitives";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import type { AdminPlatformIntegrationCheck,AdminPlatformIntegrationCoverage,AdminPlatformIntegrationRuntime } from "@/lib/admin/adminPlatformIntegrationCoverage";

const copy={
 FR:{
  title:"Intégrations",description:"Authentification de la session plateforme et provenance des abonnements courants.",
  runtime:"Authentification et déploiement",auth:"Authentification",assurance:"Session vérifiée au niveau AAL2",
  deployment:"Configuration déployée",demo:"DEMO OVHcloud",otherDeployment:"Environnement non identifié",
  publicUrl:"Adresse publique DEMO",runtimeScope:"Configuration de l’instance et niveau d’accès de la session.",
  diagnostics:"Vérification des dépendances",run:"Vérifier maintenant",checked:"Dernière vérification (UTC)",
  diagnosticScope:"Le contrôle vérifie les lectures autorisées pour cette session, au moment de la demande.",
  contracts:"Registre des abonnements",catalogue:"Catalogue fonctionnel",available:"Accessible",emptySource:"Accessible · aucune donnée visible",unavailable:"Indisponible ou lecture refusée",
  source:"Origine des abonnements",manual:"Administration manuelle",migrated:"Données reprises",
  stripeReference:"Référence Stripe prévue",unknown:"Autre provenance",total:"Abonnements visibles",
  coverage:(observed:number,total:number)=>`${observed} abonnements analysés sur ${total} visibles.`,
  partial:"Couverture partielle",empty:"Aucun abonnement courant visible",readError:"Lecture du registre indisponible",
  restricted:"Session Founder AAL2 hors simulation requise",
  interpretation:"Une référence Stripe décrit l’origine enregistrée du contrat. La disponibilité du prestataire est hors de cette mesure.",
  reference:"Le registre Abonnements permet d’afficher les contrats autorisés.",link:"Ouvrir les abonnements",
 },
 EN:{
  title:"Integrations",description:"Platform session authentication and sources of current subscriptions.",
  runtime:"Authentication and deployment",auth:"Authentication",assurance:"Session verified at AAL2",
  deployment:"Deployment configuration",demo:"OVHcloud DEMO",otherDeployment:"Environment not identified",
  publicUrl:"Public DEMO address",runtimeScope:"Instance configuration and session access level.",
  diagnostics:"Dependency check",run:"Check now",checked:"Last check (UTC)",
  diagnosticScope:"The check verifies the reads authorized for this session at the time of the request.",
  contracts:"Subscription register",catalogue:"Feature catalogue",available:"Accessible",emptySource:"Accessible · no visible data",unavailable:"Unavailable or access denied",
  source:"Subscription origins",manual:"Manual administration",migrated:"Migrated records",
  stripeReference:"Planned Stripe reference",unknown:"Other source",total:"Visible subscriptions",
  coverage:(observed:number,total:number)=>`${observed} subscriptions reviewed out of ${total} visible.`,
  partial:"Partial coverage",empty:"No current subscriptions visible",readError:"Register unavailable",
  restricted:"A Founder AAL2 session outside simulation is required",
  interpretation:"A Stripe reference describes the recorded contract origin. Provider availability is outside this assessment.",
  reference:"Use the Subscriptions register to view authorized contracts.",link:"Open subscriptions",
 },
} as const;

export function AdminPlatformIntegrations({coverage,runtime,check=null}:{coverage:AdminPlatformIntegrationCoverage|null;
 runtime:AdminPlatformIntegrationRuntime|null;check?:AdminPlatformIntegrationCheck|null}){
 const language=useP6SelectorLanguage()==="EN"?"EN":"FR";
 const labels=copy[language];
 const help=adminPlatformHelp("integrations",labels.title,language,{
  why:labels.description,contains:`${labels.runtime}. ${labels.diagnostics}. ${labels.source}.`,actions:`${labels.run}. ${labels.reference}`,relations:labels.diagnosticScope,
 });
 return <P6PageShell composition={{
  header:<P6PageHeader title={labels.title} description={labels.description} helpAction={<PageHelp {...help}/>}/>,
  selector:<AdminPlatformSectionSelector section="integrations" language={language} hrefForSection={key=>key==="overview"?"/platform/admin":`/platform/admin/${key}`}/>,
 }}>
  {runtime&&<P6SectionCard title={labels.runtime} description={labels.runtimeScope}>
   <P6PropertyGrid items={[
    {label:labels.auth,value:`Supabase Auth · ${labels.assurance}`},
    {label:labels.deployment,value:runtime.deployment==="ovh_demo"?labels.demo:labels.otherDeployment},
    ...(runtime.publicDemoUrl?[{label:labels.publicUrl,value:<a href={runtime.publicDemoUrl} className="underline underline-offset-2">{runtime.publicDemoUrl}</a>}]:[]),
   ]}/>
  </P6SectionCard>}
  {runtime&&<P6SectionCard title={labels.diagnostics} description={labels.diagnosticScope}>
   <form action="/platform/admin/integrations" method="get">
    <input type="hidden" name="check" value="1"/>
    <P6Button type="submit">{labels.run}</P6Button>
   </form>
   {check&&<div role="status" className="mt-3 space-y-2">
    <P6PropertyGrid items={[
     {label:"Supabase Auth",value:labels[check.auth]},
     {label:labels.contracts,value:check.subscriptions==="empty"?labels.emptySource:labels[check.subscriptions]},
     {label:labels.catalogue,value:check.catalogue==="empty"?labels.emptySource:labels[check.catalogue]},
    ]}/>
    <p className="text-[13px]">{labels.checked} <time dateTime={check.checkedAt}>
     {new Intl.DateTimeFormat(language==="EN"?"en-GB":"fr-FR",{dateStyle:"short",timeStyle:"medium",timeZone:"UTC"}).format(new Date(check.checkedAt))}
    </time></p>
   </div>}
  </P6SectionCard>}
  <P6SectionCard title={labels.source} description={labels.interpretation}>
   {!coverage?<P6CoverageNotice title={labels.restricted} tone="warning">{labels.reference}</P6CoverageNotice>:
    coverage.state==="unavailable"?<P6CoverageNotice title={labels.readError} tone="warning">{labels.reference}</P6CoverageNotice>:
    coverage.total===0?<P6CoverageNotice title={labels.empty}>{labels.reference}</P6CoverageNotice>:<>
     <P6PropertyGrid items={[
      {label:labels.manual,value:coverage.counts.manual},
      {label:labels.migrated,value:coverage.counts.migrated},
      {label:labels.stripeReference,value:coverage.counts.stripeReference},
      {label:labels.unknown,value:coverage.counts.unknown},
     ]}/>
     {coverage.observed<coverage.total?<P6CoverageNotice title={labels.partial} tone="warning">{labels.coverage(coverage.observed,coverage.total)}</P6CoverageNotice>:
      <p className="mt-2 text-sm"><strong>{labels.total}</strong> {coverage.total}</p>}
    </>}
   <Link href="/platform/admin/subscriptions" className={`${goldenSecondaryButtonClassName} mt-3 inline-flex`}>{labels.link}</Link>
  </P6SectionCard>
 </P6PageShell>;
}
