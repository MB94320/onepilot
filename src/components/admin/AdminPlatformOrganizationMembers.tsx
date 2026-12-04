"use client";

import {useState} from "react";
import {P6Button} from "@/components/p6/P6Primitives";
import {platformOrganizationMembersPage,type PlatformOrganizationMembersPage} from "@/lib/admin/adminPlatformOrganizationMembers";

const copy={
 FR:{open:"Consulter les adhésions de recette",title:"Adhésions administratives",reference:"Référence du compte",role:"Rôle principal",state:"État de l’adhésion",ends:"Échéance (UTC)",
  next:"Page suivante",first:"Première page",retry:"Réessayer",empty:"Aucune adhésion sur cette page.",
  denied:"Cette consultation exige une session Super Admin AAL2 et une société de recette autorisée.",
  unavailable:"La consultation des adhésions est indisponible.",active:"Active",suspended:"Suspendue",revoked:"Révoquée",expired:"Expirée",pending:"En attente",none:"Aucune"},
 EN:{open:"View test memberships",title:"Administrative memberships",reference:"Account reference",role:"Primary role",state:"Membership status",ends:"Expiry (UTC)",
  next:"Next page",first:"First page",retry:"Retry",empty:"No memberships on this page.",
  denied:"This view requires an AAL2 Super Admin session and an authorized test company.",
  unavailable:"Memberships are unavailable right now.",active:"Active",suspended:"Suspended",revoked:"Revoked",expired:"Expired",pending:"Pending",none:"None"},
} as const;

const roles={owner:["Propriétaire","Owner"],admin:["Administrateur","Administrator"],member:["Membre","Member"],
 manager:["Responsable","Manager"],approver:["Approbateur","Approver"],external:["Externe","External"]} as const;

export function AdminPlatformOrganizationMembers({organization,language}:{organization:string;language:keyof typeof copy}){
 const labels=copy[language];
 const [page,setPage]=useState<PlatformOrganizationMembersPage|null>(null);
 const [after,setAfter]=useState<string|null>(null);
 const [failedAfter,setFailedAfter]=useState<string|null>(null);
 const [issue,setIssue]=useState<"denied"|"unavailable"|null>(null);
 const [busy,setBusy]=useState(false);
 const dates=new Intl.DateTimeFormat(language==="EN"?"en-GB":"fr-FR",{dateStyle:"short",timeStyle:"short",timeZone:"UTC"});

 async function read(cursor:string|null){
  if(busy)return;
  const params=new URLSearchParams({organization,view:"members"});
  if(cursor)params.set("after",cursor);
  setBusy(true);setIssue(null);setFailedAfter(cursor);
  try{
   const response=await fetch(`/api/platform/admin/organization-administration?${params}`,{cache:"no-store"});
   if([401,403,404].includes(response.status)){setPage(null);setIssue("denied");return;}
   const next=response.ok?platformOrganizationMembersPage(await response.json(),organization,cursor):null;
   if(next){setPage(next);setAfter(cursor);}
   else setIssue("unavailable");
  }catch{setIssue("unavailable");}
  finally{setBusy(false);}
 }

 return <div className="space-y-2">
  {!page&&!issue&&<P6Button loading={busy} onClick={()=>void read(null)}>{labels.open}</P6Button>}
  {issue&&<p role="alert" className="text-[13px]">{labels[issue]}</p>}
  {issue==="unavailable"&&<P6Button loading={busy} onClick={()=>void read(failedAfter)}>{labels.retry}</P6Button>}
  {page&&(page.members.length===0?<p role="status" className="text-[13px]">{labels.empty}</p>:
   <div className="overflow-x-auto">
    <table className="w-full text-left text-[13px]">
     <caption className="text-left font-semibold">{labels.title}</caption>
     <thead><tr>{[labels.reference,labels.role,labels.state,labels.ends].map(label=><th key={label} scope="col" className="py-2 pr-3">{label}</th>)}</tr></thead>
     <tbody>{page.members.map(member=><tr key={member.user_id} className="border-t border-slate-200 dark:border-slate-700">
      <td className="py-2 pr-3 font-mono">{member.user_id}</td>
      <td className="pr-3">{Object.hasOwn(roles,member.role)?roles[member.role as keyof typeof roles][language==="EN"?1:0]:member.role}</td>
      <td className="pr-3">{labels[member.state]}</td>
      <td>{member.ends_at?<time dateTime={member.ends_at}>{dates.format(new Date(member.ends_at))}</time>:labels.none}</td>
     </tr>)}</tbody>
    </table>
   </div>)}
  {page&&<div className="flex flex-wrap gap-2">
   {after&&<P6Button disabled={busy} onClick={()=>void read(null)}>{labels.first}</P6Button>}
   {page.next_after&&<P6Button disabled={busy} onClick={()=>void read(page.next_after)}>{labels.next}</P6Button>}
  </div>}
 </div>;
}
