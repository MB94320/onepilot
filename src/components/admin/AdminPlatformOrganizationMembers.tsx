"use client";

import {useRef,useState,type FormEvent} from "react";
import {P6Button} from "@/components/p6/P6Primitives";
import {P6ExportPolicyProvider} from "@/components/p6/P6ExportPolicy";
import {P6FullscreenSurface} from "@/components/p6/P6FullscreenSurface";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import DataExportMenu,{type ExportColumn} from "@/components/ui/DataExportMenu";
import {p6CopyDataText} from "@/lib/p6-ui/copyData";
import {authorizePlatformOrganizationMembersRestitution,platformOrganizationMembersPage,platformOrganizationMembersPath,platformOrganizationMembersRestitutionRows,
 type CompanyMembershipLifecycleAction,type PlatformOrganizationMembersPage,type PlatformOrganizationMembersQuery} from "@/lib/admin/adminPlatformOrganizationMembers";
import {normalizeInvitationClaimId} from "@/lib/admin/adminInvitationClaim";
import {changeCompanyAdministrator,changeCompanyMembershipState} from "@/lib/server/admin/companyAdministratorActions";

const copy={
 FR:{open:"Consulter les adhésions de recette",title:"Adhésions administratives",reference:"Référence du compte",role:"Rôle principal",state:"État de l’adhésion",ends:"Échéance (UTC)",
  next:"Page suivante",first:"Première page",retry:"Réessayer",empty:"Aucune adhésion sur cette page.",
  search:"Rechercher un compte",exactReference:"UUID du compte",clear:"Revenir à la liste",
  pageRestitution:"Copie et export limités à cette page.",exactRestitution:"Copie et export limités à ce résultat.",
  invalidReference:"Saisissez l’UUID complet du compte.",noMatch:"Ce compte n’a pas d’adhésion dans cette entreprise.",
  denied:"Cette consultation exige une session Super Admin AAL2 et une société de recette autorisée.",
  unavailable:"La consultation des adhésions est indisponible.",active:"Active",suspended:"Suspendue",revoked:"Révoquée",expired:"Expirée",pending:"En attente",none:"Aucune",
  action:"Administration",grant:"Nommer administrateur",remove:"Retirer le rôle administrateur",suspend_membership:"Suspendre",reactivate_membership:"Réactiver",revoke_membership:"Révoquer",cancel:"Annuler",confirm:"Confirmer",reason:"Motif (12 caractères minimum)",
  conflict:"L’adhésion a changé. Actualisez le registre avant de continuer.",commandError:"L’adhésion n’a pas pu être modifiée. Actualisez le registre.",saved:"Adhésion enregistrée, journalisée et relue.",
  verificationPending:"Le résultat de la commande reste à vérifier. Relisez l’adhésion de ce compte avant une nouvelle modification.",readRole:"Relire le rôle",readMembership:"Relire l’adhésion"},
 EN:{open:"View test memberships",title:"Administrative memberships",reference:"Account reference",role:"Primary role",state:"Membership status",ends:"Expiry (UTC)",
  next:"Next page",first:"First page",retry:"Retry",empty:"No memberships on this page.",
  search:"Find an account",exactReference:"Account UUID",clear:"Back to list",
  pageRestitution:"Copy and export cover this page.",exactRestitution:"Copy and export cover this result.",
  invalidReference:"Enter the full account UUID.",noMatch:"This account has no membership in this organization.",
  denied:"This view requires an AAL2 Super Admin session and an authorized test company.",
  unavailable:"Memberships are unavailable right now.",active:"Active",suspended:"Suspended",revoked:"Revoked",expired:"Expired",pending:"Pending",none:"None",
  action:"Administration",grant:"Appoint administrator",remove:"Remove administrator role",suspend_membership:"Suspend",reactivate_membership:"Reactivate",revoke_membership:"Revoke",cancel:"Cancel",confirm:"Confirm",reason:"Reason (12 characters minimum)",
  conflict:"The membership changed. Refresh the register before continuing.",commandError:"The membership could not be changed. Refresh the register.",saved:"Membership saved, audited and verified.",
  verificationPending:"The command result still needs verification. Read this account’s membership again before making another change.",readRole:"Read the role again",readMembership:"Read the membership again"},
} as const;

type MembershipTarget={id:string;role:"member"|"admin";action:"administrator"}|
 {id:string;role:"manager"|"member"|"user";action:CompanyMembershipLifecycleAction;revision:string};
const roles={owner:["Propriétaire","Owner"],admin:["Administrateur","Administrator"],member:["Membre","Member"],
 manager:["Responsable","Manager"],approver:["Approbateur","Approver"],external:["Externe","External"]} as const;
const firstPage:PlatformOrganizationMembersQuery={after:null,member:null};

export function AdminPlatformOrganizationMembers({organization,language}:{organization:string;language:keyof typeof copy}){
 const labels=copy[language];
 const [page,setPage]=useState<PlatformOrganizationMembersPage|null>(null);
 const [query,setQuery]=useState<PlatformOrganizationMembersQuery>(firstPage);
 const [failedQuery,setFailedQuery]=useState<PlatformOrganizationMembersQuery>(firstPage);
 const [reference,setReference]=useState("");
 const [invalidReference,setInvalidReference]=useState(false);
 const [issue,setIssue]=useState<"denied"|"unavailable"|null>(null);
 const [busy,setBusy]=useState(false);
 const [target,setTarget]=useState<MembershipTarget|null>(null);
 const [commandBusy,setCommandBusy]=useState(false);
 const [commandStatus,setCommandStatus]=useState<"saved"|"conflict"|"commandError"|"verificationPending"|null>(null);
 const needsReadback=commandStatus==="verificationPending";
 const surface=useRef<HTMLElement>(null);
 const hasActions=page?.members.some(member=>member.can_manage_administrator||member.lifecycle)??false;
 const dates=new Intl.DateTimeFormat(language==="EN"?"en-GB":"fr-FR",{dateStyle:"short",timeStyle:"short",timeZone:"UTC"});
 const roleLabel=(role:string)=>Object.hasOwn(roles,role)?roles[role as keyof typeof roles][language==="EN"?1:0]:role;
 const expiryLabel=(ends:string|null)=>ends?dates.format(new Date(ends)):labels.none;
 const restitutionRows=page?platformOrganizationMembersRestitutionRows(page):[];
 const columns:ExportColumn<(typeof restitutionRows)[number]>[]=[
  {key:"user_id",label:labels.reference,value:member=>member.user_id},
  {key:"role",label:labels.role,value:member=>roleLabel(member.role)},
  {key:"state",label:labels.state,value:member=>labels[member.state]},
  {key:"ends_at",label:labels.ends,value:member=>expiryLabel(member.ends_at)},
 ];
 const restitutionScope=platformOrganizationMembersPath(organization,query);
 const allowRestitution=Boolean(page?.members.length&&!busy&&!issue&&!commandBusy&&!needsReadback);
 const authorizeRestitution=(signal?:AbortSignal)=>{
  if(!page||!allowRestitution)return Promise.reject(Error(labels.unavailable));
  return authorizePlatformOrganizationMembersRestitution(organization,query,page,signal);
 };

 async function read(selection:PlatformOrganizationMembersQuery){
  if(busy)return false;
  setBusy(true);setIssue(null);setFailedQuery(selection);
  try{
   const response=await fetch(platformOrganizationMembersPath(organization,selection),{cache:"no-store"});
   if([401,403,404].includes(response.status)){setPage(null);setIssue("denied");return false;}
   const next=response.ok?platformOrganizationMembersPage(await response.json(),organization,selection.after,selection.member):null;
   if(next){setPage(next);setQuery(selection);}
   else setIssue("unavailable");
   return next!==null;
  }catch{setIssue("unavailable");return false;}
  finally{setBusy(false);}
 }

 function find(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(needsReadback)return;
  const member=normalizeInvitationClaimId(reference.trim());
  if(!member){setInvalidReference(true);return;}
  setTarget(null);setCommandStatus(null);setInvalidReference(false);
  void read({after:null,member});
 }

 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!target||commandBusy||busy||needsReadback)return;
  const reason=new FormData(event.currentTarget).get("reason");
  setCommandBusy(true);setCommandStatus(null);
  try{
   const result=target.action==="administrator"
    ?await changeCompanyAdministrator({organization,target:target.id,expectedRole:target.role,reason})
    :await changeCompanyMembershipState({organization,target:target.id,expectedRole:target.role,expectedRevision:target.revision,action:target.action,reason});
   if(result.state!=="saved"){
    setCommandStatus(result.state==="verification_pending"?"verificationPending":result.state==="conflict"?"conflict":"commandError");
    return;
   }
   setCommandStatus("saved");setTarget(null);
   await read(query);
  }catch{setCommandStatus("verificationPending");}
  finally{setCommandBusy(false);}
 }

 async function readRoleAgain(){
  if(!needsReadback||!target||busy)return;
  setReference(target.id);
  if(await read({after:null,member:target.id})){
   setTarget(null);setCommandStatus(null);
  }
 }

 return <div className="space-y-2">
  {!page&&!issue&&!needsReadback&&<P6Button loading={busy} onClick={()=>void read(firstPage)}>{labels.open}</P6Button>}
  {issue&&<p role="alert" className="text-[13px]">{labels[issue]}</p>}
  {issue==="unavailable"&&!needsReadback&&<P6Button loading={busy} onClick={()=>void read(failedQuery)}>{labels.retry}</P6Button>}
  {page&&<form onSubmit={find} className="flex flex-wrap items-end gap-2">
   <label className="grid gap-1 text-[13px]">{labels.exactReference}
    <input type="search" value={reference} required maxLength={36} disabled={busy||commandBusy||needsReadback} aria-invalid={invalidReference}
     className={goldenInputClassName} onChange={event=>{setReference(event.target.value);setInvalidReference(false);}}/>
   </label>
   <P6Button type="submit" disabled={commandBusy||needsReadback} loading={busy}>{labels.search}</P6Button>
   {query.member&&<P6Button type="button" disabled={busy||commandBusy||needsReadback} onClick={()=>{
    setReference("");setInvalidReference(false);setTarget(null);setCommandStatus(null);void read(firstPage);
   }}>{labels.clear}</P6Button>}
   {invalidReference&&<p role="alert" className="w-full text-[13px]">{labels.invalidReference}</p>}
  </form>}
  {commandStatus&&<p role={commandStatus==="saved"?"status":"alert"} className="text-[13px]">{labels[commandStatus]}</p>}
  {needsReadback&&<P6Button type="button" loading={busy} onClick={()=>void readRoleAgain()}>{target?.action==="administrator"?labels.readRole:labels.readMembership}</P6Button>}
  {target&&!issue&&!needsReadback&&<form key={target.id+target.action} onSubmit={save} className="space-y-2">
   <p className="text-[13px] font-semibold">{target.action==="administrator"?(target.role==="admin"?labels.remove:labels.grant):labels[target.action]} · {target.id}</p>
   <label className="grid max-w-lg gap-1 text-[13px]">{labels.reason}<textarea name="reason" required minLength={12} maxLength={500} disabled={commandBusy} className={goldenInputClassName}/></label>
   <div className="flex flex-wrap gap-2">
    <P6Button type="submit" variant="primary" loading={commandBusy} disabled={commandStatus==="conflict"}>{labels.confirm}</P6Button>
    <P6Button type="button" disabled={commandBusy} onClick={()=>{setTarget(null);setCommandStatus(null);}}>{labels.cancel}</P6Button>
   </div>
  </form>}
  {page&&!issue&&!needsReadback&&(page.members.length===0?<p role="status" className="text-[13px]">{query.member?labels.noMatch:labels.empty}</p>:
   <P6ExportPolicyProvider key={restitutionScope} value={{allowed:allowRestitution,authorize:authorizeRestitution,
    copy:{allowed:allowRestitution,authorize:authorizeRestitution}}}>
   <P6FullscreenSurface surfaceRef={surface} aria-label={labels.title} className="space-y-2 bg-white dark:bg-slate-950">
    <div className="flex flex-wrap items-center justify-between gap-2">
     <p className="text-[13px]">{query.member?labels.exactRestitution:labels.pageRestitution}</p>
     <ProjectVisualActions targetRef={surface} label={labels.title} fileName="p6one-company-members"
      canCopy={allowRestitution} copyScope={restitutionScope} copyData={p6CopyDataText(restitutionRows,columns)}
      authorizeExpand={authorizeRestitution} betweenActions={
       <DataExportMenu data={restitutionRows} columns={columns} fileName="p6one-company-members" sheetName={labels.title}/>}/>
    </div>
    <div className="overflow-x-auto">
    <table className="w-full text-left text-[13px]">
     <caption className="text-left font-semibold">{labels.title}</caption>
     <thead><tr>{[labels.reference,labels.role,labels.state,labels.ends,...(hasActions?[labels.action]:[])].map(label=><th key={label} scope="col" className="py-2 pr-3">{label}</th>)}</tr></thead>
     <tbody>{page.members.map(member=><tr key={member.user_id} className="border-t border-slate-200 dark:border-slate-700">
      <td className="py-2 pr-3 font-mono">{member.user_id}</td>
      <td className="pr-3">{roleLabel(member.role)}</td>
      <td className="pr-3">{labels[member.state]}</td>
      <td>{member.ends_at?<time dateTime={member.ends_at}>{expiryLabel(member.ends_at)}</time>:labels.none}</td>
      {hasActions&&<td><div className="flex flex-wrap gap-2">{member.can_manage_administrator&&(member.role==="member"||member.role==="admin")&&<P6Button disabled={busy||commandBusy}
       onClick={()=>{setTarget({id:member.user_id,role:member.role==="admin"?"admin":"member",action:"administrator"});setCommandStatus(null);}}>
       {member.role==="admin"?labels.remove:labels.grant}</P6Button>}
       {member.lifecycle&&((member.state==="suspended"?["reactivate_membership","revoke_membership"]:["suspend_membership","revoke_membership"]) as CompanyMembershipLifecycleAction[])
        .map(action=><P6Button key={action} disabled={busy||commandBusy} onClick={()=>{
         const lifecycle=member.lifecycle;
         if(lifecycle){setTarget({id:member.user_id,...lifecycle,action});setCommandStatus(null);}
        }}>{labels[action]}</P6Button>)}
      </div></td>}
     </tr>)}</tbody>
    </table>
    </div>
   </P6FullscreenSurface>
   </P6ExportPolicyProvider>)}
  {page&&!issue&&!needsReadback&&<div className="flex flex-wrap gap-2">
   {query.after&&<P6Button disabled={busy||commandBusy} onClick={()=>{setTarget(null);void read(firstPage);}}>{labels.first}</P6Button>}
   {page.next_after&&<P6Button disabled={busy||commandBusy} onClick={()=>{setTarget(null);void read({after:page.next_after,member:null});}}>{labels.next}</P6Button>}
   {commandStatus&&commandStatus!=="saved"&&<P6Button disabled={busy||commandBusy} onClick={()=>{setTarget(null);setCommandStatus(null);void read(query);}}>{labels.retry}</P6Button>}
  </div>}
 </div>;
}
