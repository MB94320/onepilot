"use client";

import {useState,type FormEvent} from "react";
import {P6Button} from "@/components/p6/P6Primitives";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {platformOrganizationMembersPage,type PlatformOrganizationMembersPage} from "@/lib/admin/adminPlatformOrganizationMembers";
import {changeCompanyAdministrator} from "@/lib/server/admin/companyAdministratorActions";

const copy={
 FR:{open:"Consulter les adhésions de recette",title:"Adhésions administratives",reference:"Référence du compte",role:"Rôle principal",state:"État de l’adhésion",ends:"Échéance (UTC)",
  next:"Page suivante",first:"Première page",retry:"Réessayer",empty:"Aucune adhésion sur cette page.",
  denied:"Cette consultation exige une session Super Admin AAL2 et une société de recette autorisée.",
  unavailable:"La consultation des adhésions est indisponible.",active:"Active",suspended:"Suspendue",revoked:"Révoquée",expired:"Expirée",pending:"En attente",none:"Aucune",
  action:"Administration",grant:"Nommer administrateur",remove:"Retirer le rôle administrateur",cancel:"Annuler",confirm:"Confirmer",reason:"Motif (12 caractères minimum)",
  conflict:"L’adhésion a changé. Actualisez le registre avant de continuer.",commandError:"Le rôle n’a pas pu être vérifié. Actualisez le registre.",saved:"Rôle enregistré et journalisé."},
 EN:{open:"View test memberships",title:"Administrative memberships",reference:"Account reference",role:"Primary role",state:"Membership status",ends:"Expiry (UTC)",
  next:"Next page",first:"First page",retry:"Retry",empty:"No memberships on this page.",
  denied:"This view requires an AAL2 Super Admin session and an authorized test company.",
  unavailable:"Memberships are unavailable right now.",active:"Active",suspended:"Suspended",revoked:"Revoked",expired:"Expired",pending:"Pending",none:"None",
  action:"Administration",grant:"Appoint administrator",remove:"Remove administrator role",cancel:"Cancel",confirm:"Confirm",reason:"Reason (12 characters minimum)",
  conflict:"The membership changed. Refresh the register before continuing.",commandError:"The role could not be verified. Refresh the register.",saved:"Role saved and audited."},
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
 const [target,setTarget]=useState<{id:string;role:"member"|"admin"}|null>(null);
 const [commandBusy,setCommandBusy]=useState(false);
 const [commandStatus,setCommandStatus]=useState<"saved"|"conflict"|"commandError"|null>(null);
 const hasActions=page?.members.some(member=>member.can_manage_administrator)??false;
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

 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!target||commandBusy||busy)return;
  const reason=new FormData(event.currentTarget).get("reason");
  setCommandBusy(true);setCommandStatus(null);
  try{
   const result=await changeCompanyAdministrator({organization,target:target.id,expectedRole:target.role,reason});
   if(result.state!=="saved"){
    setCommandStatus(result.state==="conflict"?"conflict":"commandError");
    return;
   }
   setCommandStatus("saved");setTarget(null);
   await read(after);
  }catch{setCommandStatus("commandError");}
  finally{setCommandBusy(false);}
 }

 return <div className="space-y-2">
  {!page&&!issue&&<P6Button loading={busy} onClick={()=>void read(null)}>{labels.open}</P6Button>}
  {issue&&<p role="alert" className="text-[13px]">{labels[issue]}</p>}
  {issue==="unavailable"&&<P6Button loading={busy} onClick={()=>void read(failedAfter)}>{labels.retry}</P6Button>}
  {commandStatus&&<p role={commandStatus==="saved"?"status":"alert"} className="text-[13px]">{labels[commandStatus]}</p>}
  {target&&<form key={target.id} onSubmit={save} className="space-y-2">
   <p className="text-[13px] font-semibold">{target.role==="admin"?labels.remove:labels.grant} · {target.id}</p>
   <label className="grid max-w-lg gap-1 text-[13px]">{labels.reason}<textarea name="reason" required minLength={12} maxLength={500} disabled={commandBusy} className={goldenInputClassName}/></label>
   <div className="flex flex-wrap gap-2">
    <P6Button type="submit" variant="primary" loading={commandBusy} disabled={commandStatus==="conflict"}>{labels.confirm}</P6Button>
    <P6Button type="button" disabled={commandBusy} onClick={()=>{setTarget(null);setCommandStatus(null);}}>{labels.cancel}</P6Button>
   </div>
  </form>}
  {page&&(page.members.length===0?<p role="status" className="text-[13px]">{labels.empty}</p>:
   <div className="overflow-x-auto">
    <table className="w-full text-left text-[13px]">
     <caption className="text-left font-semibold">{labels.title}</caption>
     <thead><tr>{[labels.reference,labels.role,labels.state,labels.ends,...(hasActions?[labels.action]:[])].map(label=><th key={label} scope="col" className="py-2 pr-3">{label}</th>)}</tr></thead>
     <tbody>{page.members.map(member=><tr key={member.user_id} className="border-t border-slate-200 dark:border-slate-700">
      <td className="py-2 pr-3 font-mono">{member.user_id}</td>
      <td className="pr-3">{Object.hasOwn(roles,member.role)?roles[member.role as keyof typeof roles][language==="EN"?1:0]:member.role}</td>
      <td className="pr-3">{labels[member.state]}</td>
      <td>{member.ends_at?<time dateTime={member.ends_at}>{dates.format(new Date(member.ends_at))}</time>:labels.none}</td>
      {hasActions&&<td>{member.can_manage_administrator&&(member.role==="member"||member.role==="admin")&&<P6Button disabled={busy||commandBusy}
       onClick={()=>{setTarget({id:member.user_id,role:member.role==="admin"?"admin":"member"});setCommandStatus(null);}}>
       {member.role==="admin"?labels.remove:labels.grant}</P6Button>}</td>}
     </tr>)}</tbody>
    </table>
   </div>)}
  {page&&<div className="flex flex-wrap gap-2">
   {after&&<P6Button disabled={busy||commandBusy} onClick={()=>{setTarget(null);void read(null);}}>{labels.first}</P6Button>}
   {page.next_after&&<P6Button disabled={busy||commandBusy} onClick={()=>{setTarget(null);void read(page.next_after);}}>{labels.next}</P6Button>}
   {commandStatus&&commandStatus!=="saved"&&<P6Button disabled={busy||commandBusy} onClick={()=>{setTarget(null);setCommandStatus(null);void read(after);}}>{labels.retry}</P6Button>}
  </div>}
 </div>;
}
