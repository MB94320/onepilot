"use client";

import {useRef,useState,type FormEvent} from "react";
import {P6Button,P6SectionCard} from "@/components/p6/P6Primitives";
import {P6ReasonField} from "@/components/p6/P6ReasonField";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {readCompanyOwnerOptions,transferCompanyOwner} from "@/lib/server/admin/companyOwnerActions";

const copy={
 FR:{title:"Propriétaire de l’entreprise",open:"Consulter le propriétaire",current:"Propriétaire actuel",
  target:"Administrateur à désigner",choose:"Sélectionner un compte de recette",empty:"Aucun administrateur éligible sur cette page.",
  boundary:"Le transfert est réservé aux adhésions de recette actives et sans échéance. Le propriétaire sortant devient administrateur.",
  confirm:"Confirmer le transfert de propriété",reload:"Actualiser",next:"Page suivante",first:"Première page",
  saved:"Le transfert est enregistré et audité.",conflict:"Le propriétaire a changé. Actualisez la fiche.",
  invalid:"Vérifiez le compte et le motif.",denied:"Les conditions du transfert de propriété ne sont pas satisfaites.",
  unavailable:"La commande de propriété est indisponible.",none:"Aucun propriétaire renseigné"},
 EN:{title:"Organization owner",open:"View owner",current:"Current owner",target:"Administrator to appoint",
  choose:"Select a test account",empty:"No eligible administrators on this page.",
  boundary:"Transfers require active test memberships without an end date. The outgoing owner becomes an administrator.",
  confirm:"Confirm ownership transfer",reload:"Refresh",next:"Next page",first:"First page",
  saved:"Ownership transfer was recorded and audited.",conflict:"The owner has changed. Refresh the record.",
  invalid:"Check the account and reason.",denied:"The ownership transfer requirements have not been met.",
  unavailable:"The ownership command is unavailable.",none:"No owner recorded"},
} as const;

export function AdminOrganizationOwner({organization,language}:{organization:string;language:keyof typeof copy}){
 const labels=copy[language];
 const [page,setPage]=useState<Awaited<ReturnType<typeof readCompanyOwnerOptions>>>(null);
 const [currentCursor,setCurrentCursor]=useState<string|null>(null);
 const [target,setTarget]=useState("");
 const [reason,setReason]=useState("");
 const [notice,setNotice]=useState<"saved"|"conflict"|"invalid"|"denied"|"unavailable"|null>(null);
 const [busy,setBusy]=useState(false);
 const request=useRef<string|null>(null);
 const pending=useRef(false);
 const blocked=notice==="conflict"||notice==="denied";

 async function load(after:string|null){
  setTarget("");setReason("");request.current=null;
  const options=await readCompanyOwnerOptions(organization,after);
  setPage(options);setCurrentCursor(after);
  if(!options)setNotice("unavailable");
 }
 async function review(after:string|null){
  if(pending.current)return;
  pending.current=true;setBusy(true);setNotice(null);
  try{await load(after);}catch{setPage(null);setNotice("unavailable");}
  finally{pending.current=false;setBusy(false);}
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const candidate=page?.candidates.find(account=>account.id===target);
  if(pending.current||blocked||!page?.ownerId||!page.available||!candidate)return;
  pending.current=true;setBusy(true);setNotice(null);
  try{
   const form=new FormData();
   request.current??=crypto.randomUUID();
   form.set("requestId",request.current);form.set("organization",organization);
   form.set("current",page.ownerId);form.set("target",target);form.set("reason",reason);
   const result=await transferCompanyOwner(form);
   setNotice(result.state);
   if(result.state==="saved"){
    setPage({ownerId:result.ownerId,ownerName:candidate.name,available:false,candidates:[],next:null});
    await load(null);
   }
  }catch{setNotice("unavailable");}
  finally{pending.current=false;setBusy(false);}
 }

 return <P6SectionCard title={labels.title}>
  <div className="space-y-2 text-[13px]">
   {!page&&!notice&&<P6Button loading={busy} onClick={()=>void review(null)}>{labels.open}</P6Button>}
   {notice&&<p role={notice==="saved"?"status":"alert"}>{labels[notice]}</p>}
   {page&&<>
    <dl><dt className="font-semibold">{labels.current}</dt><dd className="break-words">
     {page.ownerName&&<span>{page.ownerName} · </span>}{page.ownerId??labels.none}
    </dd></dl>
    <p>{labels.boundary}</p>
    {!page.available&&notice!=="saved"&&<p>{labels.denied}</p>}
    {page.available&&page.candidates.length===0&&<p>{labels.empty}</p>}
    {page.available&&page.candidates.length>0&&<form onSubmit={save} className="space-y-2">
     <label className="grid gap-1">{labels.target}
      <select required disabled={busy||blocked} value={target} className={goldenInputClassName}
       onChange={event=>{request.current=null;setTarget(event.target.value);}}>
       <option value="">{labels.choose}</option>
       {page.candidates.map(account=><option key={account.id} value={account.id}>{account.name?account.name+" · ":""}{account.id}</option>)}
      </select>
     </label>
     <P6ReasonField disabled={busy||blocked} value={reason} onChange={value=>{request.current=null;setReason(value);}}/>
     <P6Button type="submit" variant="primary" loading={busy} disabled={blocked||!target||reason.trim().length<12}>
      {labels.confirm}
     </P6Button>
    </form>}
   </>}
   <div className="flex flex-wrap gap-2">
    {currentCursor&&<P6Button disabled={busy} onClick={()=>void review(null)}>{labels.first}</P6Button>}
    {page?.next&&<P6Button disabled={busy} onClick={()=>void review(page.next)}>{labels.next}</P6Button>}
    {notice&&<P6Button disabled={busy} onClick={()=>void review(currentCursor)}>{labels.reload}</P6Button>}
   </div>
  </div>
 </P6SectionCard>;
}
