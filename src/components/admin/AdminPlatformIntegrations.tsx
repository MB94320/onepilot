"use client";

import Link from "next/link";
import PageHelp from "@/components/ui/PageHelp";
import { AdminPlatformSectionSelector,adminPlatformHelp } from "@/components/admin/AdminPlatformNavigation";
import { P6CoverageNotice,P6PageHeader,P6PageShell,P6PropertyGrid,P6SectionCard } from "@/components/p6/P6Primitives";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import type { AdminPlatformIntegrationCoverage } from "@/lib/admin/adminPlatformIntegrationCoverage";

const copy={
 FR:{
  title:"Intégrations",description:"Provenance des abonnements courants dans le registre administratif.",
  source:"Origine des abonnements",manual:"Administration manuelle",migrated:"Données reprises",
  stripeReference:"Référence Stripe prévue",unknown:"Autre provenance",total:"Abonnements visibles",
  coverage:(observed:number,total:number)=>`${observed} abonnements analysés sur ${total} visibles.`,
  partial:"Couverture partielle",empty:"Aucun abonnement courant visible",readError:"Lecture du registre indisponible",
  restricted:"Session Founder AAL2 hors simulation requise",
  interpretation:"Une référence Stripe décrit l’origine enregistrée du contrat. La disponibilité du prestataire est hors de cette mesure.",
  reference:"Le registre Abonnements permet d’afficher les contrats autorisés.",link:"Ouvrir les abonnements",
 },
 EN:{
  title:"Integrations",description:"Source of current subscriptions in the administrative register.",
  source:"Subscription origins",manual:"Manual administration",migrated:"Migrated records",
  stripeReference:"Planned Stripe reference",unknown:"Other source",total:"Visible subscriptions",
  coverage:(observed:number,total:number)=>`${observed} subscriptions reviewed out of ${total} visible.`,
  partial:"Partial coverage",empty:"No current subscriptions visible",readError:"Register unavailable",
  restricted:"A Founder AAL2 session outside simulation is required",
  interpretation:"A Stripe reference describes the recorded contract origin. Provider availability is outside this assessment.",
  reference:"Use the Subscriptions register to view authorized contracts.",link:"Open subscriptions",
 },
} as const;

export function AdminPlatformIntegrations({coverage}:{coverage:AdminPlatformIntegrationCoverage|null}){
 const language=useP6SelectorLanguage()==="EN"?"EN":"FR";
 const labels=copy[language];
 const help=adminPlatformHelp("integrations",labels.title,language,{
  why:labels.description,contains:labels.source,actions:labels.reference,relations:labels.interpretation,
 });
 return <P6PageShell composition={{
  header:<P6PageHeader title={labels.title} description={labels.description} helpAction={<PageHelp {...help}/>}/>,
  selector:<AdminPlatformSectionSelector section="integrations" language={language} hrefForSection={key=>key==="overview"?"/platform/admin":`/platform/admin/${key}`}/>,
 }}>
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
