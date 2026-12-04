"use client";

import Link from "next/link";
import {Suspense,useRef,useState,type FormEvent} from "react";
import {useSearchParams} from "next/navigation";
import AuthBrandFrame from "@/components/auth/AuthBrandFrame";
import MfaSecurityPanel from "@/components/profile/MfaSecurityPanel";
import {useAuth} from "@/lib/AuthContext";
import {localInvitationSignupEnabled,syntheticInvitationEmail} from "@/lib/auth/invitationSignup";
import InvitationSelfAccountReference from "@/components/admin/InvitationSelfAccountReference";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {P6Button} from "@/components/p6/P6Primitives";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {invitationClaimRecord,invitationClaimToken,normalizeInvitationClaimId,readInvitationReference} from "@/lib/admin/adminInvitationClaim";

const copy={
 FR:{
  title:"Rattachement à une organisation",
  description:"Connectez-vous avec le compte invité et saisissez les informations remises par votre administrateur.",
  org:"Identifiant de l’organisation",invite:"Identifiant de l’invitation",token:"Code à usage unique",verify:"Vérifier",
  complete:"Le code a été vérifié. Votre administrateur doit encore activer le rattachement.",
  mfa:"Reconnectez-vous au compte invité avec le double facteur, puis recommencez.",
  unavailable:"La vérification est indisponible. Contactez votre administrateur.",
  failed:"Le rattachement n’a pas pu être vérifié. Vérifiez le compte connecté et les informations reçues.",
  security:"Configurer le double facteur", back:"Retour aux organisations"
 },
 EN:{
  title:"Attach to an organization",
  description:"Sign in with the invited account and enter the information provided by your administrator.",
  org:"Organization ID",invite:"Invitation ID",token:"One-time code",verify:"Verify",
  complete:"The code was verified. Your administrator still needs to activate the attachment.",
  mfa:"Sign in again with the invited account using two factors, then retry.",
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
 const showEnrollment=reference&&syntheticInvitationEmail(rawUser?.email)&&
  typeof window!=="undefined"&&localInvitationSignupEnabled(window.location.origin);
 const [organizationId,setOrganization]=useState(reference?.organizationId??"");
 const [invitationId,setInvitation]=useState(reference?.invitationId??"");
 const [token,setToken]=useState("");
 const [status,setStatus]=useState<"complete"|"mfa"|"unavailable"|"failed"|null>(null);
 const [busy,setBusy]=useState(false);
 const submitting=useRef(false);
 const valid=Boolean(normalizeInvitationClaimId(organizationId.trim())&&normalizeInvitationClaimId(invitationId.trim())&&invitationClaimToken.test(token.trim()));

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
   else if(payload?.error==="MFA_REQUIRED"||payload?.error==="SESSION_REQUIRED"||response.status===401)setStatus("mfa");
   else setStatus(response.status===503?"unavailable":"failed");
  }catch{
   setStatus("unavailable");
  }finally{
   submitting.current=false;
   setBusy(false);
  }
 }

 return <AuthBrandFrame title={labels.title} subtitle={labels.description}>
  {showEnrollment&&<details className="mb-4 space-y-3">
   <summary className="cursor-pointer text-sm font-semibold">{labels.security}</summary>
   <MfaSecurityPanel rawUser={rawUser} refreshUser={refreshUser} showSummary={false}/>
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
   <P6Button type="submit" variant="primary" loading={busy} disabled={!valid}>{labels.verify}</P6Button>
  </form>}
  <Link href="/select-organization" className="mt-4 inline-block text-sm font-semibold underline">{labels.back}</Link>
 </AuthBrandFrame>;
}
