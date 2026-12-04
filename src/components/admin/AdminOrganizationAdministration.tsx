"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import {P6Button} from "@/components/p6/P6Primitives";
import {goldenSecondaryButtonClassName} from "@/components/golden/GoldenPage";
import {organizationAdministrationReceipt,type OrganizationAdministrationReceipt} from "@/lib/admin/adminOrganizationAdministration";
import {AdminPlatformOrganizationMembers} from "./AdminPlatformOrganizationMembers";
import {AdminSupportMandate} from "./AdminSupportMandate";

const copy={
 FR:{title:"Administration de cette organisation",loading:"Vérification de l’accès administrateur…",
  unavailable:"L’accès administrateur ne peut pas être vérifié.",mfa:"Une session avec authentification renforcée est requise.",
  membership:"L’administration des utilisateurs exige une habilitation d’administrateur ou de propriétaire dans cette organisation.",
  tenant_owner:"Accès propriétaire vérifié",tenant_admin:"Accès administrateur vérifié",users:"Utilisateurs & accès",invitations:"Invitations",
  retry:"Vérifier de nouveau"},
 EN:{title:"Organization administration",loading:"Checking administrator access…",
  unavailable:"Administrator access could not be verified.",mfa:"A session with multi-factor authentication is required.",
  membership:"Managing users requires an administrator or owner membership in this organization.",
  tenant_owner:"Owner access verified",tenant_admin:"Administrator access verified",users:"Users & access",invitations:"Invitations",
  retry:"Check again"},
} as const;

export function AdminOrganizationAdministration({organization,language}:{organization:string;language:keyof typeof copy}){
 const labels=copy[language];
 const [refresh,setRefresh]=useState(0);
 const [state,setState]=useState<OrganizationAdministrationReceipt|"mfa"|"unavailable"|null>(null);
 useEffect(()=>{
  const controller=new AbortController();
  async function load(){
   try{
    const response=await fetch("/api/platform/admin/organization-administration?"+new URLSearchParams({organization}),{
     cache:"no-store",signal:controller.signal,
    });
    const result=await response.json();
    if(controller.signal.aborted)return;
    setState(response.ok?organizationAdministrationReceipt(result,organization)??"unavailable":result?.error==="MFA_REQUIRED"?"mfa":"unavailable");
   }catch{
    if(!controller.signal.aborted)setState("unavailable");
   }
  }
  void load();
  return ()=>controller.abort();
 },[organization,refresh]);

 const resolved=state&&typeof state==="object"&&state.organization_id===organization?state:null;
 const root=`/${encodeURIComponent(organization)}/admin`;
 const status=resolved?.state==="available"?labels[resolved.role]:resolved?.state==="membership_required"?labels.membership:
  state==="mfa"?labels.mfa:state==="unavailable"?labels.unavailable:labels.loading;
 return <section aria-label={labels.title} className="mt-4 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-700">
  <h3 className="text-sm font-semibold">{labels.title}</h3>
  <p role="status" className="text-[13px]">{status}</p>
  {resolved?.state==="available"&&<div className="flex flex-wrap gap-2">
   <Link href={`${root}/users`} className={goldenSecondaryButtonClassName}>{labels.users}</Link>
   <Link href={`${root}/invitations`} className={goldenSecondaryButtonClassName}>{labels.invitations}</Link>
  </div>}
  {resolved?.state==="membership_required"&&<AdminPlatformOrganizationMembers organization={organization} language={language}/>}
  {resolved&&<AdminSupportMandate organization={organization} party="platform"/>}
  {state==="unavailable"&&<P6Button onClick={()=>{setState(null);setRefresh(value=>value+1);}}>{labels.retry}</P6Button>}
 </section>;
}
