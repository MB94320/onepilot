"use client";

import {useState} from "react";
import {P6Button} from "@/components/p6/P6Primitives";
import {invitationClaimRecord,normalizeInvitationClaimId} from "@/lib/admin/adminInvitationClaim";

const copy = {
 FR: {
  title: "Référence de mon compte",
  instructions: "Communiquez cette référence à votre administrateur pour qu’il prépare le rattachement de votre compte existant.",
  show: "Afficher ma référence",
  copy: "Copier la référence",
  copied: "Référence copiée.",
  copyFailed: "La copie automatique est indisponible. Sélectionnez et copiez la référence.",
  mfa: "Ouvrez une session avec le compte invité et validez le double facteur.",
  unverified: "Confirmez l’adresse e-mail de votre compte avant de demander le rattachement.",
  unavailable: "La référence du compte est indisponible.",
 },
 EN: {
  title: "My account reference",
  instructions: "Share this reference with your administrator so they can prepare to attach your existing account.",
  show: "Show my reference",
  copy: "Copy reference",
  copied: "Reference copied.",
  copyFailed: "Automatic copy is unavailable. Select and copy the reference.",
  mfa: "Sign in with the invited account and complete two-factor verification.",
  unverified: "Confirm your account email before requesting attachment.",
  unavailable: "The account reference is unavailable.",
 },
} as const;

export default function InvitationSelfAccountReference({language}: {language: "FR" | "EN"}) {
 const labels = copy[language];
 const [userId, setUserId] = useState<string | null>(null);
 const [busy, setBusy] = useState(false);
 const [status, setStatus] = useState<"copied" | "copyFailed" | "mfa" | "unverified" | "unavailable" | null>(null);

 async function showReference() {
  setBusy(true);
  setStatus(null);
  try {
   const response = await fetch("/api/auth/invitation-claim", {cache: "no-store"});
   const payload = invitationClaimRecord(await response.json());
   const reference = normalizeInvitationClaimId(payload?.userId);
   if (response.ok && reference) {
    setUserId(reference);
   } else if (response.status === 401 || payload?.error === "MFA_REQUIRED") {
    setStatus("mfa");
   } else {
    setStatus(payload?.error === "INVITATION_IDENTITY_UNVERIFIED" ? "unverified" : "unavailable");
   }
  } catch {
   setStatus("unavailable");
  } finally {
   setBusy(false);
  }
 }

 async function copyReference() {
  if (!userId) return;
  try {
   await navigator.clipboard.writeText(userId);
   setStatus("copied");
  } catch {
   setStatus("copyFailed");
  }
 }

 return <section aria-labelledby="invitation-account-reference" className="mb-4 space-y-2 border-b border-slate-200 pb-4 dark:border-slate-700">
  <h2 id="invitation-account-reference" className="text-sm font-semibold">{labels.title}</h2>
  <p className="text-[13px]">{labels.instructions}</p>
  {userId ? <>
   <p className="select-all break-all text-[13px] font-semibold">{userId}</p>
   <P6Button type="button" onClick={copyReference}>{labels.copy}</P6Button>
  </> : <P6Button type="button" onClick={showReference} loading={busy}>{labels.show}</P6Button>}
  {status && <p role="status" className="text-[13px]">{labels[status]}</p>}
 </section>;
}
