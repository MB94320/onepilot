"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import {P6Button,P6PropertyGrid,P6SemanticBadge} from "@/components/p6/P6Primitives";
import {formatP6Date} from "@/lib/p6-ui/formatters";
import {subscriptionStatePresentation} from "@/lib/subscription/presentation";
import {organizationContractStates,organizationLicenceContextKey,type OrganizationContractProjection} from "@/lib/admin/adminOrganizationContract";
import {manualDemoLicenceEnvironment} from "@/lib/subscription/manualDemoLicence";

const copy={
 FR:{
  title:"Situation contractuelle",loading:"Lecture de l’abonnement…",none:"Aucun abonnement courant visible.",
  unavailable:"La situation contractuelle est indisponible.",mfa:"Une session avec authentification renforcée est requise.",
  retry:"Actualiser la situation",register:"Ouvrir le registre des abonnements",unknown:"Non renseigné",
  manage:"Gérer la licence de cette organisation",
  state:"Statut d’abonnement",plan:"Offre",cycle:"Cycle",start:"Début",renewal:"Renouvellement",end:"Fin",
  version:"version",ending:"Fin d’abonnement programmée.",
  states:{trialing:"Essai",active:"Actif",past_due:"Impayé",suspended:"Suspendu",
   cancel_at_period_end:"Résiliation en fin de période",cancelled:"Résilié",expired:"Expiré"},
  cycles:{monthly:"Mensuel",annual:"Annuel",manual:"Manuel"},
 },
 EN:{
  title:"Subscription status",loading:"Loading subscription…",none:"No current subscription is visible.",
  unavailable:"Subscription information is unavailable.",mfa:"A session with multi-factor authentication is required.",
  retry:"Refresh subscription status",register:"Open the subscription register",unknown:"Not provided",
  manage:"Manage this organization’s licence",
  state:"Subscription status",plan:"Plan",cycle:"Cycle",start:"Start",renewal:"Renewal",end:"End",
  version:"version",ending:"The subscription is scheduled to end.",
  states:{trialing:"Trial",active:"Active",past_due:"Past due",suspended:"Suspended",
   cancel_at_period_end:"Cancels at period end",cancelled:"Cancelled",expired:"Expired"},
  cycles:{monthly:"Monthly",annual:"Annual",manual:"Manual"},
 }
} as const;

export function AdminOrganizationContract({organization,language,registerHref}:{
 organization:string;language:keyof typeof copy;registerHref:string
}){
 const labels=copy[language];
 const [refresh,setRefresh]=useState(0);
 const [projection,setProjection]=useState<OrganizationContractProjection|"unavailable"|"mfa"|null>(null);
 useEffect(()=>{
  const controller=new AbortController();
  const query=new URLSearchParams({organization});
  async function load(){
   try{
    const response=await fetch("/api/platform/admin/organization-contract?"+query,{cache:"no-store",signal:controller.signal});
    const result=await response.json();
    if(controller.signal.aborted)return;
    if(response.ok&&result?.organization_id===organization&&(
      result.state==="empty"||(result.state==="available"&&organizationContractStates.includes(result.contract?.status))
    )){
     setProjection(result);
    }else{
     setProjection(result?.error==="MFA_REQUIRED"?"mfa":"unavailable");
    }
   }catch{
    if(!controller.signal.aborted)setProjection("unavailable");
   }
  }
  void load();
  return ()=>controller.abort();
 },[organization,refresh]);

 const date=(value:string|null)=>formatP6Date(value,{locale:language==="FR"?"fr":"en",timeZone:"UTC",fallback:labels.unknown});
 const contract=projection&&typeof projection==="object"&&projection.state==="available"?projection.contract:null;
 const mayOpenLicence=projection&&typeof projection==="object"&&manualDemoLicenceEnvironment(process.env.NEXT_PUBLIC_SUPABASE_URL);
 return <section aria-label={labels.title} className="mt-4 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-700">
  <h3 className="text-sm font-semibold">{labels.title}</h3>
  <div role="status" className="space-y-2 text-[13px]">
   {contract?<><P6PropertyGrid items={[
    {label:labels.state,value:<P6SemanticBadge label={labels.states[contract.status]} semanticValue={contract.status} tone={subscriptionStatePresentation(contract.status).tone}/>},
    {label:labels.plan,value:contract.plan?contract.plan.name+" · "+labels.version+" "+contract.plan.version:labels.unknown},
    {label:labels.cycle,value:contract.cycle?labels.cycles[contract.cycle]:labels.unknown},
    {label:labels.start,value:date(contract.start)},
    {label:labels.renewal,value:date(contract.renewal)},
    {label:labels.end,value:date(contract.end)},
   ]}/>{contract.ending&&<p>{labels.ending}</p>}</>:<p>{
    projection===null?labels.loading:projection==="mfa"?labels.mfa:projection==="unavailable"?labels.unavailable:labels.none
   }</p>}
  </div>
  {projection!==null&&<div className="flex flex-wrap items-center gap-3">
   <P6Button onClick={()=>{setProjection(null);setRefresh(value=>value+1);}}>{labels.retry}</P6Button>
   {projection!=="mfa"&&<Link href={registerHref} className="text-[13px] font-semibold underline">{labels.register}</Link>}
   {mayOpenLicence&&<Link href={`${registerHref}?${new URLSearchParams({[organizationLicenceContextKey]:organization})}`} className="text-[13px] font-semibold underline">{labels.manage}</Link>}
  </div>}
 </section>;
}
