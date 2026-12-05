"use client";

import Link from "next/link";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {useRouter} from "next/navigation";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {P6Button,P6CoverageNotice} from "@/components/p6/P6Primitives";
import {P6ReasonField} from "@/components/p6/P6ReasonField";
import {invitationClaimRecord,invitationClaimToken,invitationReferencePath,normalizeInvitationClaimId,parseInvitationClaimStatus} from "@/lib/admin/adminInvitationClaim";
import {localInvitationSignupEnabled} from "@/lib/auth/invitationSignup";
import {validAuditReason} from "@/lib/p6-ui/reason";
import {domainLabel} from "@/lib/p6-ui/domainLabels";

const copy={
 FR:{
  title:"Rattacher un compte existant",
  loading:"Vérification du statut…",
  unavailable:"Le rattachement ne peut pas être vérifié avec cette session.",
  refresh:"Actualiser le statut",
  selectedModules:"Modules sélectionnés",
  requiredModules:"Modules du profil membre sous le plan actuel",
  missingModules:"Modules requis absents de la sélection",
  excludedModules:"Modules exclus du rattachement",
  limitedProfile:"Le rattachement sera limité aux modules sélectionnés.",
  outsideModules:"Modules sélectionnés hors du profil actuel",
  licenceUnavailable:"Aucune licence active vérifiable pour ce rattachement.",
  roleProfileUnavailable:"Le catalogue actuel ne permet pas de confirmer le profil membre.",
  planChanged:"Le plan a changé depuis la préparation du rattachement. Cette invitation peut être annulée.",
  selectionChanged:"Les modules ont changé depuis la préparation du rattachement. Cette invitation peut être annulée.",
  noModules:"Aucun",
  prepare:"Préparer le rattachement",
  activate:"Activer le rattachement",
  existingAccount:"Identifiant du compte Auth existant",
  issuePreAuth:"Émettre un code de création",
  preAuthInstructions:"Transmettez le lien et ce code séparément. Après création du compte, le destinataire doit se connecter, configurer le double facteur et vous communiquer sa référence pour le rattachement.",
  secret:"Code à usage unique",
  instructions:"Transmettez le lien et le code séparément par les canaux autorisés. Le code apparaît une seule fois.",
  recipient:"Ouvrir la page de vérification",
  accountSetup:"Transmettez ce lien de recette au destinataire pour qu’il crée et confirme son compte, puis communique sa référence.",
  copyLink:"Copier le lien de rattachement",
  linkCopied:"Lien copié.",
  linkCopyFailed:"La copie automatique est indisponible. Copiez l’adresse du lien depuis son menu.",
  org:"Identifiant de l’organisation",
  invite:"Identifiant de l’invitation",
  expires:"Expiration du code",
  mfa:"Utilisez une session authentifiée avec double facteur pour continuer.",
  failed:"Le serveur a refusé la commande. Vérifiez le compte, l’invitation et son périmètre avant de réessayer.",
  partialProfile:"Le profil partiel de cette invitation ne peut pas être activé. Vous pouvez annuler l’invitation préparée.",
  pending:"La confirmation serveur manque. Actualisez le statut avant toute autre commande.",
  state:{
   unprepared:"Préparez le rattachement d’un compte dont l’adresse de cette invitation est vérifiée.",
   awaiting_verification:"La vérification par le destinataire est en attente.",
   verified:"Le destinataire a vérifié le code. L’activation reste à confirmer.",
   activated:"Le compte est rattaché à l’organisation.",
   closed:"Cette invitation ne permet plus un rattachement.",
   expired:"Le délai du rattachement a expiré.",
   unsupported:"Cette invitation ne correspond pas au profil membre disponible pour le rattachement."
  }
 },
 EN:{
  title:"Attach an existing account",
  loading:"Checking status…",
  unavailable:"Claim status cannot be verified with this session.",
  refresh:"Refresh status",
  selectedModules:"Selected modules",
  requiredModules:"Member profile modules under the current plan",
  missingModules:"Required modules missing from the selection",
  excludedModules:"Modules excluded from the attachment",
  limitedProfile:"The attachment will be limited to the selected modules.",
  outsideModules:"Selected modules outside the current profile",
  licenceUnavailable:"An active licence could not be verified for this attachment.",
  roleProfileUnavailable:"The current catalogue cannot confirm the member profile.",
  planChanged:"The plan changed after the attachment was prepared. This invitation can be cancelled.",
  selectionChanged:"The modules changed after the attachment was prepared. This invitation can be cancelled.",
  noModules:"None",
  prepare:"Prepare attachment",
  activate:"Activate attachment",
  existingAccount:"Existing Auth account ID",
  issuePreAuth:"Issue an account creation code",
  preAuthInstructions:"Share the link and this code separately. After creating the account, the recipient must sign in, set up two-factor authentication, and share their reference so you can attach their account.",
  secret:"One-time code",
  instructions:"Share the link and code separately through authorized channels. The code is shown only once.",
  recipient:"Open the verification page",
  accountSetup:"Share this test link so the recipient can create and confirm their account, then share their account reference.",
  copyLink:"Copy attachment link",
  linkCopied:"Link copied.",
  linkCopyFailed:"Automatic copy is unavailable. Copy the link address from its menu.",
  org:"Organization ID",
  invite:"Invitation ID",
  expires:"Code expiry",
  mfa:"Continue with a session authenticated with two factors.",
  failed:"The server rejected the command. Check the account, invitation and access scope before retrying.",
  partialProfile:"This invitation’s partial profile cannot be activated. You can cancel the prepared invitation.",
  pending:"Server confirmation is missing. Refresh the status before running another command.",
  state:{
   unprepared:"Prepare an attachment for an account whose invited email address is verified.",
   awaiting_verification:"Waiting for the recipient to verify the code.",
   verified:"The recipient verified the code. Activation still requires confirmation.",
   activated:"The account is attached to the organization.",
   closed:"This invitation is closed for attachment.",
   expired:"The attachment window has expired.",
   unsupported:"This invitation does not match the member profile available for attachment."
  }
 }
} as const;

type ClaimStatus=NonNullable<ReturnType<typeof parseInvitationClaimStatus>>;
type LoadedClaim=ClaimStatus|{state:"unavailable";error?:unknown}|null;

export function AdminInvitationClaimPanel({organizationId,invitationId,tenantReference,language}:{
 organizationId:string;invitationId:string;tenantReference:string;language:keyof typeof copy
}){
 const labels=copy[language];
 const router=useRouter();
 const [loaded,setLoaded]=useState<LoadedClaim>(null);
 const [refresh,setRefresh]=useState(0);
 const [token,setToken]=useState("");
 const [availablePreAuthReference,setAvailablePreAuthReference]=useState<string|null>(null);
 const [issuedProof,setIssuedProof]=useState<{reference:string;code:string;expires:string}|null>(null);
 const [copyStatus,setCopyStatus]=useState<"linkCopied"|"linkCopyFailed"|null>(null);
 const [reason,setReason]=useState("");
 const [user,setUser]=useState("");
 const [problem,setProblem]=useState<"mfa"|"failed"|"pending"|"partialProfile"|null>(null);
 const [busy,setBusy]=useState(false);
 const submitting=useRef(false);
 const url="/api/organizations/"+encodeURIComponent(tenantReference)+"/admin/invitation-claim";
 const referencePath=invitationReferencePath(organizationId,invitationId);
 const preAuthProof=issuedProof?.reference===referencePath?issuedProof:null;

 async function copyReferenceLink(){
  if(!referencePath)return;
  try{
   await navigator.clipboard.writeText(new URL(referencePath,window.location.origin).href);
   setCopyStatus("linkCopied");
  }catch{
   setCopyStatus("linkCopyFailed");
  }
 }

 useEffect(()=>{
  const controller=new AbortController();
  const query=new URLSearchParams({invitation:invitationId});
  async function load(){
   try{
    const response=await fetch(url+"?"+query,{cache:"no-store",signal:controller.signal});
    const result=await response.json();
    if(controller.signal.aborted)return;
    const status=response.ok&&parseInvitationClaimStatus(result,organizationId,invitationId);
    if(status&&status.state!=="awaiting_verification"){
     setToken("");
     setCopyStatus(null);
    }
    setAvailablePreAuthReference(status&&invitationClaimRecord(result)?.pre_auth_available===true?referencePath:null);
    setIssuedProof(null);
    setLoaded(status||{state:"unavailable",error:invitationClaimRecord(result)?.error});
   }catch{
    if(!controller.signal.aborted){setLoaded({state:"unavailable"});setAvailablePreAuthReference(null);setIssuedProof(null);}
   }
  }
  void load();
  return ()=>controller.abort();
 },[invitationId,organizationId,referencePath,refresh,url]);

 useEffect(()=>{
  const clear=()=>setIssuedProof(null);
  if(typeof window==="undefined")return;
  window.addEventListener("pagehide",clear);
  return ()=>window.removeEventListener("pagehide",clear);
 },[]);

 const visibleToken=loaded?.state==="awaiting_verification"?token:"";
 const profile=loaded&&"profile" in loaded?loaded.profile:null;
 const limitedProfile=profile?.compatibility==="partial_ceiling";
 const shareForSignup=loaded?.state==="unprepared"&&typeof window!=="undefined"&&localInvitationSignupEnabled(window.location.origin);
 const outsideModules=profile ? profile.outside_modules??profile.selected_modules.filter(module=>!profile.required_modules.includes(module)) : [];
 const profileMessage=profile?.compatibility==="licence_unavailable"?labels.licenceUnavailable:
  profile?.compatibility==="role_profile_unavailable"?labels.roleProfileUnavailable:
  profile?.compatibility==="plan_changed"?labels.planChanged:
  profile?.compatibility==="selection_changed"?labels.selectionChanged:labels.partialProfile;
 const displayModules=(modules:string[])=>modules.map(key=>domainLabel(key,language==="EN"?"en":"fr")).join(", ")||labels.noModules;
 const action=problem==="partialProfile"?null:loaded?.state==="unprepared"?"prepare":loaded?.state==="verified"?"activate":null;
 const valid=validAuditReason(reason)&&(action!=="prepare"||Boolean(normalizeInvitationClaimId(user)));
 const canIssue=action==="prepare"&&Boolean(referencePath&&availablePreAuthReference===referencePath)&&!preAuthProof&&problem!=="pending";

 async function issuePreAuth(){
  if(!canIssue||!referencePath||submitting.current||!validAuditReason(reason))return;
  submitting.current=true;
  setBusy(true);
  setProblem(null);
  try{
   const response=await fetch(url,{method:"POST",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"issue_pre_auth",invitationId,reason})});
   const receipt=invitationClaimRecord(await response.json());
   if(!response.ok){
    const uncertain=response.status>=500||response.status===409;
    setProblem(receipt?.error==="MFA_REQUIRED"?"mfa":uncertain?"pending":"failed");
    if(uncertain)setAvailablePreAuthReference(null);
    return;
   }
   if(receipt?.organization_id!==organizationId||receipt.invitation_id!==invitationId||
    typeof receipt.code!=="string"||!invitationClaimToken.test(receipt.code)||
    typeof receipt.expires_at!=="string"||!Number.isFinite(Date.parse(receipt.expires_at))){
    setAvailablePreAuthReference(null);
    setProblem("pending");
    return;
   }
   setIssuedProof({reference:referencePath,code:receipt.code,expires:receipt.expires_at});
   setReason("");
  }catch{
   setAvailablePreAuthReference(null);
   setProblem("pending");
  }finally{submitting.current=false;setBusy(false);}
 }

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!action||!valid||submitting.current)return;
  submitting.current=true;
  setBusy(true);
  setProblem(null);
  setCopyStatus(null);
  setIssuedProof(null);
  try{
   const response=await fetch(url,{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action,invitationId,reason,...(action==="prepare"?{userId:user.trim()}:{})})});
   const result=await response.json();
   if(!response.ok){
    const error=invitationClaimRecord(result)?.error;
    if(error==="INVITATION_PARTIAL_PROFILE_UNSUPPORTED"){
     setToken("");
     setProblem("partialProfile");
     return;
    }
    setProblem(error==="MFA_REQUIRED"?"mfa":error==="VERIFICATION_PENDING"?"pending":"failed");
    if(error==="VERIFICATION_PENDING")setLoaded(null);
    return;
   }
   const status=parseInvitationClaimStatus(result,organizationId,invitationId);
   if(action==="prepare"&&status?.state==="awaiting_verification"&&typeof result.token==="string"&&invitationClaimToken.test(result.token)){
    setToken(result.token);
   }else if(action==="activate"&&status?.state==="activated"){
    setToken("");
    router.refresh();
   }else{
    setLoaded(null);
    setProblem("pending");
    return;
   }
   setLoaded(status);
   setReason("");
   setUser("");
  }catch{
   setLoaded(null);
   setProblem("pending");
  }finally{
   submitting.current=false;
   setBusy(false);
  }
 }

 return <section className="mt-4 space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700" aria-label={labels.title}>
  <h3 className="text-sm font-bold">{labels.title}</h3>
  <div role="status" className="space-y-2 text-sm">
   {loaded?.state==="unavailable"
    ? <P6CoverageNotice title={labels.title} tone="warning">{loaded.error==="MFA_REQUIRED"?labels.mfa:labels.unavailable}</P6CoverageNotice>
    : loaded&&problem!=="partialProfile"?<p>{profile?.complete===false&&!limitedProfile?profileMessage:labels.state[loaded.state]}</p>:!problem?<p>{labels.loading}</p>:null}
  </div>
  {limitedProfile&&<p className="text-[13px]">{labels.limitedProfile}</p>}
  {profile&&<dl className="space-y-2 text-[13px]">
   <div><dt className="font-semibold">{labels.selectedModules}</dt><dd>{displayModules(profile.selected_modules)}</dd></div>
   {profile.compatibility!=="licence_unavailable"&&<>
    <div><dt className="font-semibold">{labels.requiredModules}</dt><dd>{displayModules(profile.required_modules)}</dd></div>
    {profile.missing_modules.length>0&&<div><dt className="font-semibold">{limitedProfile?labels.excludedModules:labels.missingModules}</dt><dd>{displayModules(profile.missing_modules)}</dd></div>}
    {outsideModules.length>0&&<div><dt className="font-semibold">{labels.outsideModules}</dt><dd>{displayModules(outsideModules)}</dd></div>}
   </>}
  </dl>}
  {visibleToken&&<div className="space-y-1 text-[13px]">
   <p>{labels.instructions}</p>
   <dl className="space-y-2">
    <div><dt className="font-semibold">{labels.org}</dt><dd className="break-all font-mono">{organizationId}</dd></div>
    <div><dt className="font-semibold">{labels.invite}</dt><dd className="break-all font-mono">{invitationId}</dd></div>
    <div><dt className="font-semibold">{labels.secret}</dt><dd><code className="break-all">{visibleToken}</code></dd></div>
    {loaded&&"expires_at" in loaded&&loaded.expires_at&&<div><dt className="font-semibold">{labels.expires}</dt>
     <dd><time dateTime={loaded.expires_at}>{new Date(loaded.expires_at).toLocaleString(language==="FR"?"fr-FR":"en-GB")}</time></dd></div>}
   </dl>
  </div>}
  {preAuthProof&&<div className="space-y-1 text-[13px]">
   <p>{labels.preAuthInstructions}</p>
   <dl className="space-y-2">
    <div><dt className="font-semibold">{labels.secret}</dt><dd><code className="break-all">{preAuthProof.code}</code></dd></div>
    <div><dt className="font-semibold">{labels.expires}</dt><dd><time dateTime={preAuthProof.expires}>{new Date(preAuthProof.expires).toLocaleString(language==="FR"?"fr-FR":"en-GB")}</time></dd></div>
   </dl>
  </div>}
  {referencePath&&(visibleToken||shareForSignup||preAuthProof)&&<div className="space-y-1 text-[13px]">
   {!visibleToken&&!preAuthProof&&<p>{labels.accountSetup}</p>}
   <div className="flex flex-wrap items-center gap-2">
    <Link href={referencePath} className="font-semibold underline">{labels.recipient}</Link>
    <P6Button type="button" onClick={copyReferenceLink}>{labels.copyLink}</P6Button>
   </div>
   {copyStatus&&<p role="status">{labels[copyStatus]}</p>}
  </div>}
  {problem&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{labels[problem]}</p>}
  {action&&<form className="space-y-3" onSubmit={submit}>
   {action==="prepare"&&<label className="block space-y-1 text-[13px] font-semibold">
    <span>{labels.existingAccount}</span>
    <input required disabled={busy} className={goldenInputClassName} value={user} onChange={event=>setUser(event.target.value)} maxLength={36} autoComplete="off"/>
   </label>}
   <P6ReasonField disabled={busy} value={reason} onChange={setReason}/>
   <P6Button type="submit" variant="primary" loading={busy} disabled={!valid}>{labels[action]}</P6Button>
   {canIssue&&<P6Button type="button" disabled={busy||!validAuditReason(reason)} onClick={()=>void issuePreAuth()}>{labels.issuePreAuth}</P6Button>}
  </form>}
  {(!action||loaded?.state==="verified"||problem==="pending")&&loaded?.state!=="activated"&&<P6Button disabled={busy||(!loaded&&!problem)} onClick={()=>{
   setCopyStatus(null);setProblem(null);setIssuedProof(null);setLoaded(null);setRefresh(value=>value+1);
  }}>{labels.refresh}</P6Button>}
 </section>;
}
