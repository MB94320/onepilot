"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Boxes, CalendarDays, KeyRound, LockKeyhole, PauseCircle, RotateCcw, ShieldCheck, UserRoundPen, UserRoundX } from "lucide-react";
import { goldenInputClassName } from "@/components/golden/GoldenPage";
import { P6ActionMenu, P6Button, P6CoverageNotice, P6Modal } from "@/components/p6/P6Primitives";
import { P6ReasonField } from "@/components/p6/P6ReasonField";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { validAuditReason as reasonValid } from "@/lib/p6-ui/reason";
import { adminInvitationCopy, invitationCancellationNeedsReadback, invitationCommandError, invitationValueLabel } from "@/lib/admin/adminInvitationWorkspaceCopy";
import {canOfferAdminInvitationAction} from '@/lib/admin/adminInvitationCommandReceipt';
import {adminInvitationCanOfferCancellation} from '@/lib/admin/adminInvitationGovernance';
import { domainLabel } from "@/lib/p6-ui/domainLabels";
import { adminCanOfferMembershipExpiry,adminCanOfferMembershipRevocation,adminCanOfferMembershipRoleChange,adminMembershipRoleChoices,canManageExecutiveMembership, type AdminContext, type AdminMembership } from "@/lib/admin/adminContext";
import { adminUserValue } from "@/lib/admin/adminUsersCopy";
import { isExecutiveOrganizationRole } from "@/lib/server/authorization/requireOrganizationAccessCore";
import {adminDelegationOptionsForRecipient} from "@/lib/admin/adminAccessDelegation";
import type { AdminCommand } from "@/lib/admin/adminCommand";
import type { AdminProductOptions, AdminRow } from "@/lib/server/admin/readModelCore";
import {adminPrivacyCommandError,adminPrivacyCopy,adminPrivacyValue} from './adminPrivacyWorkspace';
import {AdminAccessDelegationDialog,adminAccessDelegationCopy} from "./AdminAccessDelegationDialog";
import {adminIdentityCopy,adminIdentityValue} from './adminIdentityWorkspace';

type Membership=AdminProductOptions["accounts"][number]["memberships"][number] & {
 starts_at?:string|null;ends_at?:string|null;suspended_at?:string|null;revoked_at?:string|null;
};
type Operation=AdminCommand|null;

function endpoint(context:AdminContext){return context.scope === "platform" ? "/api/platform/admin/commands" : `/api/organizations/${encodeURIComponent(context.tenantReference!)}/admin/commands`;}
class AdminCommandError extends Error {
 constructor(readonly code:unknown,message:string,readonly status:number){super(message);}
}
async function runCommand(context:AdminContext,input:{action:AdminCommand;targetId:string;tenantId:string;reason:string;payload:Record<string,unknown>}){
 const response=await fetch(endpoint(context),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)});
 const result=await response.json() as {verified?:boolean;error?:unknown;message?:string;result?:Record<string,unknown>};
 if(!response.ok || !result.verified)throw new AdminCommandError(result.error,result.message ?? "La seconde lecture n’a pas confirmé l’action.",response.status);
 return result;
}

const membershipRevocationCopy={
 FR:{title:"Révoquer l’adhésion",confirm:"Confirmer la révocation",account:"Compte",organization:"Organisation",
  detail:"Cette action met fin à l’adhésion. Le compte et son historique sont conservés. Les accès indépendants se gèrent séparément.",
  saved:"Adhésion révoquée et seconde lecture confirmée.",
  unverified:"Le résultat de la révocation reste à vérifier. Actualisez la fiche avant toute nouvelle tentative.",
  failed:"Le serveur a refusé la révocation de cette adhésion."},
 EN:{title:"Revoke membership",confirm:"Confirm revocation",account:"Account",organization:"Organization",
  detail:"This ends the membership. The account and its history are retained. Independent access grants are managed separately.",
  saved:"Membership revoked and verified by a second read.",
  unverified:"The revocation result still needs verification. Reload the user details before trying again.",
  failed:"The server rejected this membership revocation."},
} as const;
type RevocationSubject={context:AdminContext;row:AdminRow;membership:AdminMembership & {organization?:string};language:keyof typeof membershipRevocationCopy};

function canRevokeMembership({context,row,membership}:Omit<RevocationSubject,"language">){
 const targetRole=String(row.role??"").trim().toLowerCase().replaceAll("_"," ");
 return Boolean(context.tenantReference&&context.authoritySource!=="platform_superadmin"&&row.id!==context.actorId&&
  !targetRole.includes("platform founder")&&!targetRole.includes("platform superadmin")&&
  adminCanOfferMembershipRevocation(context,membership));
}

function MembershipRevocationDialog(props:RevocationSubject&{onClose:()=>void;onVerified:()=>void}){
 const {context,row,membership,language,onClose,onVerified}=props;
 const copy=membershipRevocationCopy[language];
 const router=useRouter();
 const request=useRef<"idle"|"pending"|"settled">("idle");
 const [reason,setReason]=useState("");
 const [pending,setPending]=useState(false);
 const [problem,setProblem]=useState<"unverified"|"failed"|null>(null);
 const canSubmit=canRevokeMembership(props)&&reasonValid(reason)&&!pending&&problem!=="unverified";

 function close(){
  if(request.current==="pending")return;
  if(problem==="unverified")router.refresh();
  onClose();
 }
 async function submit(){
  if(!canSubmit||request.current!=="idle")return;
  request.current="pending";
  setPending(true);
  setProblem(null);
  try{
   const {result}=await runCommand(context,{action:"revoke_membership",targetId:row.id,
    tenantId:membership.organization_id,reason:reason.trim(),payload:{}});
   if(!result||result.organization_id!==membership.organization_id||result.user_id!==row.id||
      result.status!=="revoked"||result.suspended_at!==null||typeof result.revoked_at!=="string"||
      !Number.isFinite(Date.parse(result.revoked_at))){
    request.current="settled";
    setProblem("unverified");
    return;
   }
   request.current="settled";
   onVerified();
   router.refresh();
  }catch(error){
   const refused=error instanceof AdminCommandError&&[400,401,403,404].includes(error.status);
   request.current=refused?"idle":"settled";
   setProblem(refused?"failed":"unverified");
  }finally{
   setPending(false);
  }
 }

 return <P6Modal title={copy.title} confirmLabel={copy.confirm} open onClose={close} destructive loading={pending} onConfirm={canSubmit?submit:undefined}>
  <dl className="space-y-2 text-sm">
   <div><dt className="font-semibold">{copy.account}</dt><dd>{String(row.email??row.full_name??row.id)}</dd></div>
   <div><dt className="font-semibold">{copy.organization}</dt><dd>{membership.organization||context.tenantName||membership.organization_id}</dd></div>
  </dl>
  <p className="text-sm">{copy.detail}</p>
  <P6ReasonField value={reason} onChange={setReason} disabled={pending||problem==="unverified"}/>
  {problem&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{copy[problem]}</p>}
 </P6Modal>;
}

export function AdminMembershipRevocationAction(props:RevocationSubject){
 const {language}=props;
 const [open,setOpen]=useState(false);
 const [verified,setVerified]=useState(false);
 const status=useRef<HTMLParagraphElement>(null);
 const copy=membershipRevocationCopy[language];
 const canOpen=!verified&&canRevokeMembership(props);
 useEffect(()=>{if(verified)status.current?.focus();},[verified]);
 if(!open&&!verified&&!canOpen)return null;
 return <div className="mt-3">
  {canOpen&&<P6Button variant="danger" aria-haspopup="dialog" onClick={()=>setOpen(true)}>{copy.title}</P6Button>}
  {verified&&<p ref={status} role="status" tabIndex={-1} className="text-sm">{copy.saved}</p>}
  {open&&<MembershipRevocationDialog {...props} onClose={()=>setOpen(false)} onVerified={()=>{setOpen(false);setVerified(true);}}/>}
 </div>;
}

export function AdminUserProductActions({context,row,options,onView}:{context:AdminContext;row:AdminRow;options:AdminProductOptions;onView:()=>void}){
 const router=useRouter();
 const english=useP6SelectorLanguage()==="EN";
 const roleLabel=english?"Change primary role":"Modifier le rôle principal";
 const expiryLabel=english?"Set membership expiry":"Fixer ou prolonger l’échéance";
 const revocationLanguage=english?"EN":"FR";
 const suspendLabel=english?"Suspend membership":"Suspendre l’adhésion";
 const reactivateLabel=english?"Reactivate membership":"Réactiver l’adhésion";
 const grantAuditLabel=english?"Delegate audit access":"Déléguer la lecture de l’audit";
 const revokeAuditLabel=english?"Revoke audit access":"Révoquer la lecture de l’audit";
 const memberships=((row.memberships as Membership[]|undefined) ?? []).filter(m=>context.scope === "platform" || m.organization_id===context.activeTenantId);
 const eligible=memberships.filter(m=>context.authoritySource!=="tenant_admin" || !["owner","tenant_owner","admin","tenant_admin"].includes(m.role));
 const [operation,setOperation]=useState<Operation>(null);
 const [revocationOpen,setRevocationOpen]=useState(false);
 const [revocationVerified,setRevocationVerified]=useState(false);
 const [delegationsOpen,setDelegationsOpen]=useState(false);
 const [tenantId,setTenantId]=useState(eligible[0]?.organization_id ?? "");
 const membership=eligible.find(item=>item.organization_id===tenantId);
 const [fullName,setFullName]=useState(String(row.full_name ?? ""));
 const [role,setRole]=useState("member");
 const [modules,setModules]=useState<string[]>(membership?.module_keys ?? []);
 const projects=options.projects.filter(project=>project.organization_id===tenantId);
 const grants=options.grants.filter(grant=>grant.organization_id===tenantId && grant.user_id===row.id && !grant.revoked_at);
 const [projectId,setProjectId]=useState(projects[0]?.id ?? "");
 const [effect,setEffect]=useState("deny");
 const [requestType,setRequestType]=useState("rectification");
 const [targetId,setTargetId]=useState(row.id);
 const [auditEndsAt,setAuditEndsAt]=useState("");
 const [membershipEndsAt,setMembershipEndsAt]=useState("");
 const expiryTime=Date.parse(membershipEndsAt);
 const currentExpiry=membership?.ends_at?Date.parse(membership.ends_at):0;
 const validExpiry=Number.isFinite(expiryTime)&&expiryTime>currentExpiry;
 const auditRules=options.auditDelegations?.filter(grant=>grant.user_id===row.id)??[];
 const recipientRole=membership?.role??"";
 const recipientDelegationOptions=adminDelegationOptionsForRecipient(context.accessDelegationOptions??[],recipientRole);
 const delegationAvailable=context.scope==="tenant"&&Boolean(context.activeTenantId&&context.tenantReference)&&
  Array.isArray(context.accessDelegationOptions)&&
  (["manager","member","user","external"].includes(recipientRole)||recipientDelegationOptions.length>0);
 const auditAvailable=context.scope==="tenant"&&context.canManageAuditDelegations===true&&options.auditDelegations!==undefined;
 const [reason,setReason]=useState("");const [loading,setLoading]=useState(false);const [error,setError]=useState("");const [success,setSuccess]=useState("");
 const actorProtected=row.id===context.actorId || String(row.role).includes("Platform Superadmin") || !eligible.length;
 const commandInFlight=useRef(false);
 const [needsReadback,setNeedsReadback]=useState(false);
 const availableModules=options.modules;
 const lifecycleOnly=context.membershipLifecycleActions!==undefined;
 function begin(next:AdminCommand,target=row.id){
  const first=eligible[0];setTenantId(first?.organization_id ?? "");setModules(first?.module_keys ?? []);setProjectId(options.projects.find(p=>p.organization_id===first?.organization_id)?.id ?? "");setRole(first&&adminMembershipRoleChoices(context,first).includes(first.role) ? first.role : "member");
  setFullName(String(row.full_name ?? ""));setEffect("deny");setRequestType("rectification");setTargetId(target);setAuditEndsAt("");setMembershipEndsAt("");setReason("");setError("");setSuccess("");setNeedsReadback(false);setOperation(next);
 }
 function changeTenant(value:string){const next=eligible.find(item=>item.organization_id===value);setTenantId(value);setModules(next?.module_keys ?? []);setProjectId(options.projects.find(p=>p.organization_id===value)?.id ?? "");setRole(next&&adminMembershipRoleChoices(context,next).includes(next.role) ? next.role : "member");if(operation==="suspend_membership"||operation==="reactivate_membership")setOperation(next?.status==="suspended"?"reactivate_membership":"suspend_membership");}
 async function submit(){
  if(!operation || !tenantId || !reasonValid(reason) || commandInFlight.current || needsReadback ||
     (operation==="set_membership_expiry"&&(!validExpiry||!adminCanOfferMembershipExpiry(context,membership))))return;
  const payload:Record<string,unknown>=operation==="modify_profile"?{full_name:fullName.trim()}:operation==="set_membership_role"?{role}:operation==="set_membership_expiry"?{ends_at:new Date(expiryTime).toISOString()}:operation==="set_membership_modules"?{module_keys:modules}:operation==="create_project_grant"?{project_id:projectId,effect}:operation==="create_privacy_request"?{request_type:requestType}:operation==="create_audit_delegation"&&auditEndsAt?{ends_at:new Date(auditEndsAt).toISOString()}:{};
  commandInFlight.current=true;
  setLoading(true);setError("");
  try{
   await runCommand(context,{action:operation,targetId,tenantId,reason,payload});
   setSuccess(english?"Action saved, audited and verified.":"Action enregistrée, auditée et confirmée par seconde lecture.");
   setOperation(null);router.refresh();
  }catch(cause){
   const membershipCommand=operation==="suspend_membership"||operation==="reactivate_membership"||operation==="set_membership_role"||operation==="set_membership_expiry";
   if(membershipCommand&&(!(cause instanceof AdminCommandError)||cause.status>=500||cause.code==="MUTATION_VERIFICATION_PENDING"||cause.code==="CONFLICT")){
    setNeedsReadback(true);
    setError(english?"The result could not be confirmed. Reload the user details before trying again.":"Le résultat reste à vérifier. Actualisez la fiche avant toute nouvelle tentative.");
    return;
   }
   const audit=operation==="create_audit_delegation"||operation==="revoke_audit_delegation";
   if(audit&&english&&cause instanceof AdminCommandError){
    const labels:Record<string,string>={MFA_REQUIRED:"Two-step verification is required.",TENANT_DENIED:"This account is outside the authorized organization.",ROLE_DENIED:"Your role does not allow this action.",ADMIN_CUTOVER_REQUIRED:"Audit delegation is unavailable.",CONFLICT:"A rule already exists or conflicts with this delegation.",MUTATION_VERIFICATION_PENDING:"The action was recorded but could not be verified. Reload before retrying."};
    setError(labels[String(cause.code)]??"The audit delegation action could not be completed.");
   }else setError(cause instanceof Error ? cause.message : "Le service est indisponible.");
  }
  finally{commandInFlight.current=false;setLoading(false);}
 }
 if(actorProtected)return <P6ActionMenu label={String(row.full_name ?? "utilisateur")} onView={onView}/>;
 const title=operation==="create_audit_delegation"?grantAuditLabel:operation==="revoke_audit_delegation"?revokeAuditLabel:operation==="modify_profile"?"Modifier l’identité":operation==="set_membership_role"?roleLabel:operation==="set_membership_expiry"?expiryLabel:operation==="suspend_membership"?suspendLabel:operation==="reactivate_membership"?reactivateLabel:operation==="set_membership_modules"?"Gérer les modules":operation==="create_project_grant"?"Créer un accès projet":operation==="revoke_project_grant"?"Révoquer l’accès projet":operation==="create_privacy_request"?"Créer une demande de confidentialité":"Action administrateur";
 const auditOperation=operation==="create_audit_delegation"||operation==="revoke_audit_delegation";
 const valid=!needsReadback && reasonValid(reason) && (!auditOperation || (reason.trim().length>=8 && (!auditEndsAt||Number.isFinite(Date.parse(auditEndsAt))))) && Boolean(tenantId) && (operation!=="modify_profile" || fullName.trim().length>=2) && (operation!=="create_project_grant" || Boolean(projectId)) &&
  (operation!=="set_membership_role" || !lifecycleOnly || role!==membership?.role) &&
  (operation!=="set_membership_expiry" || validExpiry&&adminCanOfferMembershipExpiry(context,membership));
 const lifecycle=membership?.status==="suspended"?"reactivate_membership":"suspend_membership";
 const lifecycleAction={label:lifecycle==="reactivate_membership"?reactivateLabel:suspendLabel,icon:lifecycle==="reactivate_membership"?RotateCcw:PauseCircle,onSelect:()=>begin(lifecycle),tone:lifecycle==="reactivate_membership"?"emerald" as const:"amber" as const};
 const lifecycleEligible=Boolean(membership && (membership.status==="active" || membership.status==="suspended") &&
  !["owner","tenant_owner","admin","tenant_admin"].includes(membership.role) &&
  (!isExecutiveOrganizationRole(membership.role)||canManageExecutiveMembership(context)) &&
  context.membershipLifecycleActions?.includes(lifecycle));
 const roleChoices=adminMembershipRoleChoices(context,membership);
 const roleAction={label:roleLabel,icon:ShieldCheck,onSelect:()=>begin("set_membership_role"),tone:"emerald" as const};
 const baseMenuItems=lifecycleOnly ? [
  ...(adminCanOfferMembershipRoleChange(context,membership)?[roleAction]:[]),
  ...(lifecycleEligible?[lifecycleAction]:[]),
  ...(adminCanOfferMembershipExpiry(context,membership)?[{
   label:expiryLabel,icon:CalendarDays,onSelect:()=>begin("set_membership_expiry"),tone:"sky" as const,
  }]:[]),
  ...(membership&&!revocationVerified&&canRevokeMembership({context,row,membership})?[{
   label:membershipRevocationCopy[revocationLanguage].title,icon:UserRoundX,onSelect:()=>{setSuccess("");setRevocationOpen(true);},tone:"rose" as const,
  }]:[]),
 ] : [
  {label:"Modifier l’identité",icon:UserRoundPen,onSelect:()=>begin("modify_profile"),tone:"sky" as const},
  roleAction,
  lifecycleAction,
  {label:"Gérer les modules",icon:Boxes,onSelect:()=>begin("set_membership_modules")},
  ...(projects.length>0?[{label:"Créer un accès projet",icon:KeyRound,onSelect:()=>begin("create_project_grant"),tone:"sky" as const}]:[]),
  {label:"Créer une demande de confidentialité",icon:LockKeyhole,onSelect:()=>begin("create_privacy_request")},
  ...grants.map(grant=>({label:`Révoquer accès ${grant.effect==="deny"?"refusé":"accordé"}`,icon:KeyRound,onSelect:()=>begin("revoke_project_grant",grant.id),tone:"rose" as const})),
 ];

 const menuItems=[...baseMenuItems,...(delegationAvailable?[{label:adminAccessDelegationCopy[english?"EN":"FR"].title,icon:KeyRound,onSelect:()=>{setSuccess("");setDelegationsOpen(true);}}]:[]),...(auditAvailable?[
  ...(auditRules.length===0&&membership?.status==="active"&&["manager","member","user"].includes(membership.role)
    ?[{label:grantAuditLabel,icon:KeyRound,onSelect:()=>begin("create_audit_delegation"),tone:"sky" as const}]:[]),
  ...auditRules.map(grant=>({label:revokeAuditLabel,icon:KeyRound,onSelect:()=>begin("revoke_audit_delegation",grant.id),tone:"rose" as const})),
 ]:[])];
 return <div className="flex items-center gap-1" data-admin-product-actions="user">
  <P6ActionMenu label={String(row.full_name ?? "utilisateur")} onView={onView} extraItems={menuItems}/>
  {success && <span role="status" className="text-xs text-emerald-700 dark:text-emerald-300">{success}</span>}
  {revocationOpen&&membership&&<MembershipRevocationDialog context={context} row={row} membership={membership} language={revocationLanguage}
   onClose={()=>setRevocationOpen(false)} onVerified={()=>{setRevocationOpen(false);setRevocationVerified(true);setSuccess(membershipRevocationCopy[revocationLanguage].saved);}}/>}
  {delegationsOpen&&delegationAvailable&&context.activeTenantId&&context.tenantReference&&context.accessDelegationOptions&&
   <AdminAccessDelegationDialog tenantId={context.activeTenantId} tenantReference={context.tenantReference}
    recipientId={row.id} recipient={String(row.full_name??row.id)} options={recipientDelegationOptions} projects={options.projects}
    canCreate={membership?.status==="active"&&recipientDelegationOptions.length>0}
    canValidateManagerTeam={membership?.status==="active"&&["manager","member","user"].includes(recipientRole)}
    language={english?"EN":"FR"} onClose={()=>setDelegationsOpen(false)} onSubmit={async input=>{
     await runCommand(context,input);setDelegationsOpen(false);
     setSuccess(english?"Delegation saved, audited and verified.":"Délégation enregistrée, auditée et confirmée par seconde lecture.");
     router.refresh();
    }}/>}
  <P6Modal title={title} open={Boolean(operation)} onClose={()=>{if(needsReadback)router.refresh();setOperation(null);}} destructive={["suspend_membership","revoke_project_grant","revoke_audit_delegation"].includes(String(operation))} loading={loading} onConfirm={valid?submit:undefined}>
   <p className="text-sm">{english?"Account":"Compte"}: {String(row.full_name)}. {english?"The action applies to the selected organization and requires a reason.":"L’action s’applique à l’organisation sélectionnée et nécessite un motif."}</p>
   <label className="block text-sm">{english?"Organization":"Organisation"}<select className={goldenInputClassName} value={tenantId} disabled={loading || needsReadback || context.scope==="tenant"} onChange={event=>changeTenant(event.target.value)}>{eligible.map(item=><option key={item.organization_id} value={item.organization_id}>{item.organization}</option>)}</select></label>
   {operation==="modify_profile" && <label className="block text-sm">Nom affiché<input className={goldenInputClassName} value={fullName} maxLength={160} onChange={event=>setFullName(event.target.value)}/></label>}
   {operation==="set_membership_role" && <label className="block text-sm">{english?"New role":"Nouveau rôle"}<select className={goldenInputClassName} value={role} onChange={event=>setRole(event.target.value)}>{roleChoices.map(value=><option key={value} value={value}>{isExecutiveOrganizationRole(value)?adminUserValue("role",value,english?"EN":"FR"):value==="external"?(english?"External":"Externe"):value==="admin"?"Tenant Admin":value==="manager"?"Manager":english?"Member":"Membre"}</option>)}</select></label>}
   {operation==="set_membership_expiry"&&membership?.ends_at&&Number.isFinite(currentExpiry)&&
    <p className="text-[13px]">{english?"Current expiry (local time)":"Échéance actuelle (heure locale)"}{" "}
     <time dateTime={membership.ends_at}>{new Date(currentExpiry).toLocaleString(english?"en":"fr")}</time>
    </p>}
   {operation==="set_membership_expiry"&&<label className="block text-sm">
    {english?"New expiry (local time)":"Nouvelle échéance (heure locale)"}
    <input required type="datetime-local" value={membershipEndsAt} onChange={event=>setMembershipEndsAt(event.target.value)}
      disabled={loading} className={goldenInputClassName}/>
   </label>}
   {operation==="set_membership_modules" && <fieldset className="space-y-2"><legend className="text-sm font-semibold">Modules autorisés par le plan</legend>{availableModules.map(module=><label key={module.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={modules.includes(module.key)} onChange={event=>setModules(current=>event.target.checked?[...new Set([...current,module.key])]:current.filter(key=>key!==module.key))}/>{module.label}</label>)}</fieldset>}
   {operation==="create_project_grant" && <><label className="block text-sm">Projet<select className={goldenInputClassName} value={projectId} onChange={event=>setProjectId(event.target.value)}>{options.projects.filter(project=>project.organization_id===tenantId).map(project=><option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label className="block text-sm">Effet<select className={goldenInputClassName} value={effect} onChange={event=>setEffect(event.target.value)}><option value="deny">Refuser explicitement</option><option value="allow">Autoriser explicitement</option></select></label></>}
   {operation==="create_privacy_request" && <label className="block text-sm">Type de demande<select className={goldenInputClassName} value={requestType} onChange={event=>setRequestType(event.target.value)}><option value="export">Export des données</option><option value="rectification">Rectification</option><option value="erasure">Effacement à instruire</option><option value="anonymization">Anonymisation à instruire</option></select></label>}
   {auditOperation&&<p className="text-sm">{english?"Read-only access to this organization’s delegated audit log.":"Lecture seule du journal d’audit délégué de cette organisation."}</p>}
   {operation==="create_audit_delegation"&&<label className="block text-sm">{english?"Expiry (optional)":"Expiration (facultative)"}<input type="datetime-local" value={auditEndsAt} onChange={event=>setAuditEndsAt(event.target.value)} className={goldenInputClassName}/></label>}
   <P6ReasonField value={reason} onChange={setReason} disabled={loading||needsReadback}/>
   {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
  </P6Modal>
 </div>;
}

export function AdminInvitationCreateAction({context,options}:{context:AdminContext;options:AdminProductOptions}){
 const router=useRouter();const firstTenant=context.activeTenantId ?? options.organizations[0]?.id ?? "";
 const language=useP6SelectorLanguage()==='EN'?'EN':'FR';
 const copy=adminInvitationCopy[language];
 const defaultModules=context.scope==="platform"||options.modules.some(module=>module.key==="profile")?["profile"]:[];
 const [open,setOpen]=useState(false);const [tenantId,setTenantId]=useState(firstTenant);const [email,setEmail]=useState("");const [firstName,setFirstName]=useState("");const [lastName,setLastName]=useState("");const [role,setRole]=useState("member");const [modules,setModules]=useState<string[]>(defaultModules);const [reason,setReason]=useState("");const [loading,setLoading]=useState(false);const [error,setError]=useState<string|null>(null);const [notice,setNotice]=useState(false);
 const preparationPending=useRef(false);
 const [membershipEndsAt,setMembershipEndsAt]=useState("");
 const offerMembershipExpiry=context.scope==="tenant"&&context.supportsInvitationMembershipExpiry===true;
 const membershipExpiry=offerMembershipExpiry&&membershipEndsAt?Date.parse(membershipEndsAt):null;
 const blocked=error!==null&&invitationCancellationNeedsReadback(error);
 const valid=Boolean(tenantId)&&/^\S+@\S+\.\S+$/.test(email.trim())&&reasonValid(reason)&&
  (context.scope==="platform"||(reason.trim().length>=12&&options.modules.length>0))&&!blocked&&modules.length<=20&&
  (membershipExpiry===null||Number.isFinite(membershipExpiry));
 async function submit(){
  if(!valid||preparationPending.current||!canOfferAdminInvitationAction(context,"create_invitation"))return;
  preparationPending.current=true;setLoading(true);setError(null);
  try{
   await runCommand(context,{action:"create_invitation",targetId:crypto.randomUUID(),tenantId,reason,payload:{email:email.trim().toLowerCase(),first_name:firstName.trim(),last_name:lastName.trim(),role,module_keys:modules,
    ...(membershipExpiry!==null?{ends_at:new Date(membershipExpiry).toISOString()}:{})}});
   setOpen(false);setNotice(true);setEmail("");setFirstName("");setLastName("");setRole("member");setModules(defaultModules);setMembershipEndsAt("");setReason("");
   router.refresh();
  }catch(cause){
   const code=cause instanceof AdminCommandError&&typeof cause.code==='string'?cause.code:'UNKNOWN';
   setError(code);
   if(invitationCancellationNeedsReadback(code))router.refresh();
  }finally{preparationPending.current=false;setLoading(false);}
 }
 return <div className="flex flex-wrap items-center gap-2"><P6Button variant="primary" onClick={()=>{setOpen(true);setNotice(false);setError(null);}}>{copy.prepare}</P6Button><span className="text-xs text-slate-600 dark:text-slate-300">{copy.deliveryNotice}</span>{notice&&<span role="status" className="text-xs text-emerald-700 dark:text-emerald-300">{copy.prepared}</span>}
  <P6Modal title={copy.prepare} open={open} onClose={()=>{if(!preparationPending.current)setOpen(false);}} loading={loading} onConfirm={valid?submit:undefined}>
   <label className="block text-sm">{copy.organization}<select className={goldenInputClassName} value={tenantId} disabled={context.scope==="tenant"||loading} onChange={event=>setTenantId(event.target.value)}>{options.organizations.map(org=><option key={org.id} value={org.id}>{org.name}</option>)}</select></label>
   <label className="block text-sm">{copy.email}<input type="email" required autoComplete="off" className={goldenInputClassName} value={email} disabled={loading} onChange={event=>setEmail(event.target.value)}/></label>
   <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">{copy.firstName}<input className={goldenInputClassName} value={firstName} maxLength={100} disabled={loading} onChange={event=>setFirstName(event.target.value)}/></label><label className="block text-sm">{copy.lastName}<input className={goldenInputClassName} value={lastName} maxLength={100} disabled={loading} onChange={event=>setLastName(event.target.value)}/></label></div>
   <label className="block text-sm">{copy.role}<select className={goldenInputClassName} value={role} disabled={loading} onChange={event=>setRole(event.target.value)}>{(context.authoritySource==='tenant_admin'?['manager','member']:['admin','manager','member']).map(value=><option key={value} value={value}>{invitationValueLabel('roleLabels',value,language)}</option>)}</select></label>
   <fieldset className="space-y-2" disabled={loading}><legend className="text-sm font-semibold">{copy.modules}</legend>{options.modules.map(module=><label key={module.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={modules.includes(module.key)} onChange={event=>{const checked=event.target.checked;setModules(current=>checked?[...new Set([...current,module.key])]:current.filter(key=>key!==module.key));}}/>{language==='EN'?domainLabel(module.key,'en'):module.label}</label>)}</fieldset>
   {offerMembershipExpiry&&<label className="block text-sm">{language==="EN"?"Membership expiry (optional, local time)":"Fin d’adhésion (facultative, heure locale)"}
    <input type="datetime-local" value={membershipEndsAt} onChange={event=>setMembershipEndsAt(event.target.value)} disabled={loading||blocked} className={goldenInputClassName}/>
   </label>}
   <P6ReasonField value={reason} onChange={setReason} disabled={loading||blocked}/>{context.scope==="tenant"&&<p className="text-xs">{copy.reasonMinimum}</p>}{error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{invitationCommandError(error,language)}</p>}
  </P6Modal>
 </div>;
}

export function AdminInvitationRowActions({context,row,onView}:{context:AdminContext;row:AdminRow;onView:()=>void}){
 const router=useRouter();const [open,setOpen]=useState(false);const [reason,setReason]=useState("");const [loading,setLoading]=useState(false);const [error,setError]=useState<string|null>(null);
 const [needsReadback,setNeedsReadback]=useState(false);
 const pending=useRef(false),verificationRequired=useRef(false);
 const language=useP6SelectorLanguage()==='EN'?'EN':'FR';
 const copy=adminInvitationCopy[language];
 const canCancel=context.permissions.includes('ADMIN')&&canOfferAdminInvitationAction(context,"cancel_invitation")&&
  (context.scope==="platform"||(row.organization_id===context.activeTenantId&&["admin","manager","member"].includes(String(row.intended_role))))&&
  adminInvitationCanOfferCancellation(context.authoritySource,row);
 const validReason=reasonValid(reason)&&(context.scope==="platform"||reason.trim().length>=12);
 const canRead=context.permissions.includes('READ');
 function readBack(){
  if(!canRead||pending.current)return;
  setOpen(false);
  onView();
  router.refresh();
 }
 function beginCancellation(){
  if(!canCancel||pending.current||verificationRequired.current)return;
  setOpen(true);
  setReason("");
  setError(null);
 }
 async function submit(){
  if(!canCancel||!validReason||pending.current||verificationRequired.current)return;
  pending.current=true;
  setLoading(true);setError(null);
  try{
   await runCommand(context,{action:"cancel_invitation",targetId:row.id,tenantId:String(row.organization_id),reason,payload:{}});
  }catch(cause){
   const code=cause instanceof AdminCommandError&&typeof cause.code==='string'?cause.code:'UNKNOWN';
   verificationRequired.current=invitationCancellationNeedsReadback(code);
   setNeedsReadback(verificationRequired.current);
   setError(code);
   return;
  }finally{
   pending.current=false;
   setLoading(false);
  }
  verificationRequired.current=true;
  setNeedsReadback(true);
  setReason("");
  if(canRead)readBack();
  else{setOpen(false);router.refresh();}
 }
 return <>
  <P6ActionMenu label={copy.menu} onView={needsReadback&&canRead?readBack:onView}
   extraItems={canCancel&&!needsReadback?[{label:copy.cancel,icon:PauseCircle,onSelect:beginCancellation,tone:"rose"}]:[]}/>
  <P6Modal title={copy.cancel} open={open} onClose={()=>{if(!pending.current)setOpen(false);}}
   destructive={!needsReadback} loading={loading} onConfirm={canCancel&&!needsReadback&&validReason?submit:undefined}>
   {!needsReadback&&<p className="text-sm">{copy.cancellation}</p>}
   <P6ReasonField value={reason} onChange={setReason} disabled={loading||needsReadback}/>
   {context.scope==="tenant"&&<p className="text-xs">{copy.reasonMinimum}</p>}
   {error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{invitationCommandError(error,language)}</p>}
   {needsReadback&&<P6CoverageNotice title={copy.cancellationReadbackTitle} tone="warning"
    action={canRead?<P6Button onClick={readBack}>{copy.cancellationReadbackAction}</P6Button>:undefined}>
    {copy.cancellationReadbackDetail}
   </P6CoverageNotice>}
  </P6Modal>
 </>;
}

export function AdminIdentityActions({context,row,options,onView}:{context:AdminContext;row:AdminRow;options:AdminProductOptions;onView:()=>void}){
 const router=useRouter();const accounts=useMemo(()=>options.accounts.filter(account=>account.memberships.some(membership=>membership.organization_id===row.organization_id)),[options.accounts,row.organization_id]);const [open,setOpen]=useState(false);const [accountId,setAccountId]=useState(String(row.user_id ?? accounts[0]?.id ?? ""));const account=accounts.find(item=>item.id===accountId);const attach=!row.user_id;const [confirmed,setConfirmed]=useState(false);const [reason,setReason]=useState("");const [loading,setLoading]=useState(false);const [error,setError]=useState("");
 const language=useP6SelectorLanguage(),copy=adminIdentityCopy(language);
 const action=attach?copy.attach:copy.detach;
 const employeeEmail=typeof row.professional_email==="string"?row.professional_email.trim().toLowerCase():"";
 const eligibleAccounts=accounts.filter(item=>item.id!==context.actorId
  && (!attach || employeeEmail!=="" && item.email.trim().toLowerCase()===employeeEmail)
  && item.memberships.some(member=>member.organization_id===row.organization_id
   && ["manager","member","user"].includes(member.role) && (!attach||member.status==="active")));
 const canAttach=attach ? eligibleAccounts.length>0 : eligibleAccounts.some(item=>item.id===accountId);
 async function submit(){setLoading(true);setError("");try{await runCommand(context,{action:attach?"attach_resource":"detach_resource",targetId:row.id,tenantId:String(row.organization_id),reason,payload:attach?{user_id:accountId,expected_email:account?.email,confirmed:true}:{user_id:accountId,confirmed:true}});setOpen(false);router.refresh();}catch{setError(copy.failed);}finally{setLoading(false);}}
 const valid=reasonValid(reason)&&confirmed&&eligibleAccounts.some(item=>item.id===accountId)&&(!attach||Boolean(account?.email));
 return <><P6ActionMenu label={copy.resource} onView={onView} extraItems={canAttach?[{label:action,icon:UserRoundPen,onSelect:()=>{setOpen(true);setConfirmed(false);setError("");}}]:[]}/><P6Modal title={action} open={open} onClose={()=>setOpen(false)} destructive={!attach} loading={loading} onConfirm={valid?submit:undefined}>
  <p className="text-sm">{copy.resource} · {[row.first_name,row.last_name].filter(Boolean).join(' ')||copy.unknown} · {adminIdentityValue('professional_email',row.professional_email,language)}</p>
  {attach&&<label className="block text-sm">{copy.verifiedAccount}<select className={goldenInputClassName} value={accountId} onChange={event=>setAccountId(event.target.value)}><option value="">{copy.chooseAccount}</option>{eligibleAccounts.map(item=><option key={item.id} value={item.id}>{adminIdentityValue('name',item.full_name,language)} · {adminIdentityValue('email',item.email,language)}</option>)}</select></label>}
  <p className="rounded-lg border border-slate-300 p-3 text-sm dark:border-slate-600">{copy.compare}</p>
  <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>{copy.confirm}</label>
  <P6ReasonField value={reason} onChange={setReason} disabled={loading}/>{error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
 </P6Modal></>;
}

export function AdminPrivacyRowActions({context,row,onView}:{context:AdminContext;row:AdminRow;onView:()=>void}){
 const router=useRouter();const [open,setOpen]=useState(false);const [reason,setReason]=useState("");const [loading,setLoading]=useState(false);const [error,setError]=useState("");
 const language=useP6SelectorLanguage(),copy=adminPrivacyCopy(language);
 const canCancel=String(row.status)==="submitted";
 const openCancellation=()=>{setReason("");setError("");setOpen(true);};
 async function submit(){if(!canCancel||!reasonValid(reason)||loading)return;setLoading(true);setError("");try{await runCommand(context,{action:"cancel_privacy_request",targetId:row.id,tenantId:String(row.organization_id),reason,payload:{}});setOpen(false);router.refresh();}catch(cause){setError(adminPrivacyCommandError(cause instanceof AdminCommandError?cause.code:null,language));}finally{setLoading(false);}}
 return <><P6ActionMenu label={String(adminPrivacyValue('request_type',row.request_type,language))} onView={onView} extraItems={canCancel?[{label:copy.cancel,icon:PauseCircle,onSelect:openCancellation,tone:"rose"}]:[]}/><P6Modal title={copy.cancel} open={open} onClose={()=>setOpen(false)} destructive loading={loading} onConfirm={canCancel&&reasonValid(reason)?submit:undefined}><p className="text-sm">{copy.cancelDetail}</p><P6ReasonField value={reason} onChange={setReason} disabled={loading}/>{error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}</P6Modal></>;
}
