"use client";

import Link from "next/link";
import {useRef,useState,useSyncExternalStore,type FormEvent} from "react";
import {goldenInputClassName,goldenSecondaryButtonClassName} from "@/components/golden/GoldenPage";
import {P6Button,P6CoverageNotice,P6PageHeader,P6PageShell,P6SectionCard} from "@/components/p6/P6Primitives";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {parsePlatformOrganizationCreate,parsePlatformOrganizationCreationReference,platformOrganizationCreationFingerprint,platformOrganizationCreationId,type PlatformOrganizationCreationReference} from "@/lib/admin/adminPlatformOrganizationCreate";
import {AdminPlatformSectionSelector} from "./AdminPlatformNavigation";

const registry = "/platform/admin/organizations";
const referenceChanged="p6one-organization-creation-reference";
const emptyReference=()=>null;

function subscribeToReference(update:()=>void){
 window.addEventListener(referenceChanged,update);
 return ()=>window.removeEventListener(referenceChanged,update);
}

function readReference(key:string){
 try{return window.sessionStorage.getItem(key);}catch{return null;}
}

function saveReference(key:string,reference:PlatformOrganizationCreationReference|null){
 try{
  if(reference)window.sessionStorage.setItem(key,JSON.stringify(reference));
  else window.sessionStorage.removeItem(key);
  window.dispatchEvent(new Event(referenceChanged));
 }catch{
  // The current form still holds its request ID when browser storage is unavailable.
 }
}

function registryReference(id:string){
 return `${registry}?org_field=reference&org_query=${id}&admin_organization=${id}`;
}

const copy = {
 FR:{
  title:"Créer une entreprise de recette",description:"Créez une entreprise synthétique et confiez-en l’administration à un compte DEMO existant.",
  name:"Nom de l’entreprise",slug:"Identifiant d’URL",owner:"Référence Auth du premier administrateur",reason:"Motif de création",
  details:"Utilisez des minuscules, des chiffres et des tirets. Le compte désigné devient propriétaire de la nouvelle entreprise.",
  save:"Créer l’entreprise",back:"Retour au registre",open:"Afficher l’entreprise dans le registre",
  created:"Entreprise créée. Le propriétaire est rattaché. Aucune licence n’a été attribuée.",
  mfa:"Validez le double facteur avant de relancer la création.",
  ownerError:"Ce compte ne remplit pas les conditions de rattachement DEMO.",
  conflict:"Cet identifiant d’entreprise est déjà utilisé.",
  invalid:"Vérifiez les champs. Le motif doit comporter au moins 12 caractères.",
  unavailable:"Création indisponible. Réessayez sans modifier la demande en cas de réponse interrompue.",
  pending:"Une demande précédente reste à vérifier. Consultez le registre ou ressaisissez les mêmes valeurs pour reprendre cette demande.",
  check:"Vérifier la référence dans le registre",
 },
 EN:{
  title:"Create a test organization",description:"Create a synthetic organization and give initial administration to an existing DEMO account.",
  name:"Organization name",slug:"URL identifier",owner:"First administrator’s Auth reference",reason:"Reason for creation",
  details:"Use lowercase letters, digits and hyphens. The selected account becomes the organization owner.",
  save:"Create organization",back:"Back to register",open:"Find the organization in the register",
  created:"Organization created. The owner was attached. No license was assigned.",
  mfa:"Complete two-factor verification before retrying.",
  ownerError:"This account is not eligible for DEMO attachment.",
  conflict:"This organization identifier is already in use.",
  invalid:"Check the inputs. The reason must contain at least 12 characters.",
  unavailable:"Creation is unavailable. If the response was interrupted, retry without changing the request.",
  pending:"A previous request still needs verification. Check the register or enter the same values to resume that request.",
  check:"Check the reference in the register",
 },
} as const;

export function AdminPlatformOrganizationCreate({actorId,verified}:{actorId:string;verified:boolean}) {
 const language = useP6SelectorLanguage() === "EN" ? "EN" : "FR";
 const labels = copy[language];
 const requestRef = useRef<{key:string;id:string}|null>(null);
 const pending = useRef(false);
 const sessionKey=`p6one.organization-create.${actorId}`;
 const previousRaw=useSyncExternalStore(subscribeToReference,()=>verified?readReference(sessionKey):null,emptyReference);
 const previous=parsePlatformOrganizationCreationReference(previousRaw);
 const [busy,setBusy] = useState(false);
 const [issue,setIssue] = useState<"conflict"|"ownerError"|"invalid"|"mfa"|"unavailable"|null>(null);
 const [created,setCreated] = useState<{id:string;name:string}|null>(null);

 async function submit(event:FormEvent<HTMLFormElement>) {
  event.preventDefault();
  if (pending.current || !verified || created) return;
  const data = Object.fromEntries(new FormData(event.currentTarget).entries());
  pending.current = true;
  setBusy(true);
  setIssue(null);
  try {
   const submitted=parsePlatformOrganizationCreate({id:crypto.randomUUID(),...data});
   if(!submitted){setIssue("invalid");return;}
   const key=JSON.stringify([submitted.name,submitted.slug,submitted.ownerId,submitted.reason]);
   const fingerprint=await platformOrganizationCreationFingerprint(submitted).catch(()=>null);
   if (requestRef.current?.key !== key) requestRef.current = {key,id:platformOrganizationCreationId(submitted,fingerprint,parsePlatformOrganizationCreationReference(readReference(sessionKey)))};
   const {id}=requestRef.current;
   if(fingerprint)saveReference(sessionKey,{id,fingerprint});
   const response = await fetch("/api/platform/admin/organizations/create",{
    method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({...submitted,id}),
   });
   const receipt = await response.json();
   if (response.ok && receipt?.id === id && receipt.name===submitted.name && receipt.slug===submitted.slug) {
    saveReference(sessionKey,null);
    setCreated({id:receipt.id,name:receipt.name});
   } else if (response.status === 409) {
    setIssue("conflict");
   } else if (receipt?.error === "OWNER_NOT_ELIGIBLE") {
    setIssue("ownerError");
   } else if (receipt?.error === "MFA_REQUIRED") {
    setIssue("mfa");
   } else {
    setIssue(response.status === 400 ? "invalid" : "unavailable");
   }
  } catch {
   setIssue("unavailable");
  } finally {
   pending.current = false;
   setBusy(false);
  }
 }

 return <P6PageShell composition={{
  header:<P6PageHeader title={labels.title} description={labels.description}/>,
  selector:<AdminPlatformSectionSelector section="organizations" language={language} hrefForSection={key=>key==="overview"?"/platform/admin":`/platform/admin/${key}`}/>,
 }}>
  <P6SectionCard title={labels.title}>
   {!verified ? <P6CoverageNotice title={labels.mfa} tone="warning">{labels.description}</P6CoverageNotice> : created ?
    <div role="status" className="space-y-2">
     <p className="font-semibold">{created.name}</p><p>{labels.created}</p>
     <Link href={registryReference(created.id)} className={goldenSecondaryButtonClassName}>{labels.open}</Link>
    </div> :
    <form onSubmit={submit} className="max-w-3xl space-y-3">
     {previous&&!busy&&<P6CoverageNotice title={labels.pending} action={<Link href={registryReference(previous.id)} className={goldenSecondaryButtonClassName}>{labels.check}</Link>}>
      <span className="break-all font-mono">{previous.id}</span>
     </P6CoverageNotice>}
     <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-[13px]">{labels.name}
       <input className={goldenInputClassName} name="name" required minLength={3} maxLength={120}/>
      </label>
      <label className="grid gap-1 text-[13px]">{labels.slug}
       <input className={goldenInputClassName} name="slug" required minLength={3} maxLength={63} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" aria-describedby="organization-create-scope"/>
      </label>
      <label className="grid gap-1 text-[13px] sm:col-span-2">{labels.owner}
       <input className={goldenInputClassName} name="ownerId" required minLength={36} maxLength={36} autoComplete="off"/>
      </label>
      <label className="grid gap-1 text-[13px] sm:col-span-2">{labels.reason}
       <textarea className={goldenInputClassName} name="reason" required minLength={12} maxLength={500}/>
      </label>
     </fieldset>
     <p id="organization-create-scope" className="text-[13px]">{labels.details}</p>
     {issue&&<p role="alert" className="text-[13px] text-rose-700 dark:text-rose-300">{labels[issue]}</p>}
     <P6Button type="submit" variant="primary" loading={busy}>{labels.save}</P6Button>
    </form>}
   <Link href={registry} className={`${goldenSecondaryButtonClassName} mt-3 inline-flex`}>{labels.back}</Link>
  </P6SectionCard>
 </P6PageShell>;
}
