"use client";

import Link from "next/link";
import {Suspense,useRef,useState,type FormEvent} from "react";
import {useSearchParams} from "next/navigation";
import AuthBrandFrame from "@/components/auth/AuthBrandFrame";
import MfaSecurityPanel from "@/components/profile/MfaSecurityPanel";
import {useAuth} from "@/lib/AuthContext";
import InvitationSelfAccountReference from "@/components/admin/InvitationSelfAccountReference";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {P6Button} from "@/components/p6/P6Primitives";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {invitationClaimRecord,invitationClaimToken,invitationReferencePath,readInvitationReference} from "@/lib/admin/adminInvitationClaim";

const copy={
 FR:{
  title:"Rattachement à une organisation",
  description:"Connectez-vous avec le compte invité et saisissez les informations remises par votre administrateur.",
  org:"Identifiant de l’organisation",invite:"Identifiant de l’invitation",token:"Code à usage unique",verify:"Vérifier",
  complete:"Le code a été vérifié. Votre administrateur doit encore activer le rattachement.",
  mfa:"Terminez la vérification à deux facteurs, puis saisissez de nouveau le code d’invitation.",
  session:"Votre session a expiré. Reconnectez-vous au compte invité, puis saisissez de nouveau le code.",
  signIn:"Se reconnecter",
  unverified:"Confirmez l’adresse e-mail du compte invité avant de vérifier ce code.",
  unavailable:"La vérification est indisponible. Contactez votre administrateur.",
  failed:"Le rattachement n’a pas pu être vérifié. Vérifiez le compte connecté et les informations reçues.",
  security:"Configurer le double facteur", back:"Retour aux organisations"
 },
 EN:{
  title:"Attach to an organization",
  description:"Sign in with the invited account and enter the information provided by your administrator.",
  org:"Organization ID",invite:"Invitation ID",token:"One-time code",verify:"Verify",
  complete:"The code was verified. Your administrator still needs to activate the attachment.",
  mfa:"Complete two-factor authentication, then enter your invitation code again.",
  session:"Your session has expired. Sign in with the invited account, then enter the code again.",
  signIn:"Sign in again",
  unverified:"Confirm your invited account’s email address before verifying this code.",
  unavailable:"Verification is unavailable. Contact your administrator.",
  failed:"The attachment could not be verified. Check the signed-in account and the information you received.",
  security:"Set up two-factor authentication", back:"Back to organizations"
 }
} as const;

export default function InvitationAttachmentPage(){
 return <Suspense fallback={null}><InvitationAttachmentReference/></Suspense>;
}

function InvitationAttachmentReference(){
 const reference=readInvitationReference(useSearchParams());
 const key=reference ? reference.organizationId+"/"+reference.invitationId : "manual";
 return <InvitationAttachmentForm key={key} reference={reference}/>;
}

function InvitationAttachmentForm({reference}:{reference:ReturnType<typeof readInvitationReference>}){
 const language=useP6SelectorLanguage()==="EN"?"EN":"FR";
 const labels=copy[language];
 const {rawUser,refreshUser}=useAuth();
 const confirmedAccount=Boolean(rawUser?.email_confirmed_at);
 const [enrollmentOpen,setEnrollmentOpen]=useState(false);
 const [organizationId,setOrganization]=useState(reference?.organizationId??"");
 const [invitationId,setInvitation]=useState(reference?.invitationId??"");
 const [token,setToken]=useState("");
 const [status,setStatus]=useState<"complete"|"mfa"|"session"|"unverified"|"unavailable"|"failed"|null>(null);
 const [busy,setBusy]=useState(false);
 const submitting=useRef(false);
 const returnPath=invitationReferencePath(organizationId.trim(),invitationId.trim());
 const signInPath="/login?"+new URLSearchParams({next:returnPath??"/invitation-rattachement"});
 const valid=Boolean(returnPath&&invitationClaimToken.test(token.trim()));

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!valid||submitting.current)return;
  submitting.current=true;
  setBusy(true);
  setStatus(null);
  const body=JSON.stringify({organizationId:organizationId.trim(),invitationId:invitationId.trim(),token:token.trim()});
  setToken("");
  try{
   const response=await fetch("/api/auth/invitation-claim",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body});
   const payload=invitationClaimRecord(await response.json());
   if(response.ok&&payload?.state==="verified")setStatus("complete");
   else if(payload?.error==="MFA_REQUIRED"){
    setStatus("mfa");
    if(confirmedAccount)setEnrollmentOpen(true);
   }else if(payload?.error==="SESSION_REQUIRED"||response.status===401)setStatus("session");
   else if(payload?.error==="INVITATION_IDENTITY_UNVERIFIED")setStatus("unverified");
   else setStatus(response.status===503?"unavailable":"failed");
  }catch{
   setStatus("unavailable");
  }finally{
   submitting.current=false;
   setBusy(false);
  }
 }

 return <AuthBrandFrame title={labels.title} subtitle={labels.description}>
  {confirmedAccount&&status!=="complete"&&status!=="session"&&<details open={enrollmentOpen}
   onToggle={event=>setEnrollmentOpen(event.currentTarget.open)} className="mb-4 space-y-3">
   <summary className="cursor-pointer text-sm font-semibold">{labels.security}</summary>
   {enrollmentOpen&&<MfaSecurityPanel key={rawUser?.id} rawUser={rawUser} refreshUser={refreshUser} showSummary={false}/>}
  </details>}
  <InvitationSelfAccountReference language={language}/>
  {status==="complete"?<p role="status" className="text-sm">{labels.complete}</p>:<form className="space-y-3" onSubmit={submit}>
   <label className="block space-y-1 text-[13px] font-semibold"><span>{labels.org}</span>
    <input required disabled={busy} maxLength={36} className={goldenInputClassName} value={organizationId} onChange={event=>setOrganization(event.target.value)} autoComplete="off"/>
   </label>
   <label className="block space-y-1 text-[13px] font-semibold"><span>{labels.invite}</span>
    <input required disabled={busy} maxLength={36} className={goldenInputClassName} value={invitationId} onChange={event=>setInvitation(event.target.value)} autoComplete="off"/>
   </label>
   <label className="block space-y-1 text-[13px] font-semibold"><span>{labels.token}</span>
    <input required disabled={busy} maxLength={64} className={goldenInputClassName} type="password" value={token} onChange={event=>setToken(event.target.value)} autoComplete="off"/>
   </label>
   {status&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{labels[status]}</p>}
   {status==="session"&&<Link href={signInPath} className="inline-block text-sm font-semibold underline">{labels.signIn}</Link>}
   <P6Button type="submit" variant="primary" loading={busy} disabled={!valid}>{labels.verify}</P6Button>
  </form>}
  <Link href="/select-organization" className="mt-4 inline-block text-sm font-semibold underline">{labels.back}</Link>
 </AuthBrandFrame>;
}
