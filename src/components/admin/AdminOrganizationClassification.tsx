"use client";

import {useEffect,useRef,useState,type FormEvent} from "react";
import {P6Button,P6SectionCard} from "@/components/p6/P6Primitives";
import {P6ReasonField} from "@/components/p6/P6ReasonField";
import {readCompanyClassification,saveCompanyClassification} from "@/lib/server/admin/companyClassificationActions";

const copy={
 FR:{
  title:"Classement administratif",description:"Le classement conserve la fiche, le contrat et les accès de l’entreprise.",
  current:"En cours",archived:"Archivée",archive:"Archiver la fiche",restore:"Rétablir la fiche",
  confirm:"Confirmer le classement",cancel:"Annuler",reload:"Recharger le classement",
  conflict:"Le classement a changé. Rechargez la fiche avant de réessayer.",
  unavailable:"Le classement administratif est indisponible.",invalid:"Renseignez un motif de 12 à 500 caractères.",
  saved:"Le classement a été enregistré.",changed:"Dernière modification",reason:"Motif enregistré",
 },
 EN:{
  title:"Administrative filing",description:"Filing preserves the organization record, contract, and access.",
  current:"Current",archived:"Archived",archive:"Archive record",restore:"Restore record",
  confirm:"Confirm filing change",cancel:"Cancel",reload:"Reload filing status",
  conflict:"Filing status has changed. Reload the record before retrying.",
  unavailable:"Administrative filing is unavailable.",invalid:"Enter a reason of 12 to 500 characters.",
  saved:"Filing status was saved.",changed:"Last changed",reason:"Recorded reason",
 },
} as const;

export function AdminOrganizationClassification({organization,language}:{organization:string;language:keyof typeof copy}){
 const labels=copy[language];
 const [entry,setEntry]=useState<Awaited<ReturnType<typeof readCompanyClassification>>>(null);
 const [editing,setEditing]=useState<"current"|"archived"|null>(null);
 const [reason,setReason]=useState("");
 const [notice,setNotice]=useState<"saved"|"invalid"|"unavailable"|"conflict"|null>(null);
 const [reload,setReload]=useState(0);
 const [busy,setBusy]=useState(false);
 const request=useRef<string|null>(null);
 const pending=useRef(false);
 const date=entry?.changedAt?new Intl.DateTimeFormat(language==="FR"?"fr-FR":"en-GB",{
  dateStyle:"medium",timeStyle:"short",timeZone:"UTC",
 }).format(new Date(entry.changedAt)):null;

 useEffect(()=>{
  let active=true;
  void readCompanyClassification(organization).then(result=>{
   if(active){
    setEntry(result);
    setNotice(result?null:"unavailable");
   }
  }).catch(()=>{if(active)setNotice("unavailable");});
  return ()=>{active=false;};
 },[organization,reload]);

 function cancel(){setEditing(null);setReason("");request.current=null;}
 function refresh(){cancel();setNotice(null);setEntry(null);setReload(value=>value+1);}

 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!entry||!editing||pending.current)return;
  pending.current=true;
  setBusy(true);
  setNotice(null);
  try{
   const form=new FormData();
   request.current??=crypto.randomUUID();
   form.set("requestId",request.current);
   form.set("organization",organization);
   form.set("revision",entry.revision??"");
   form.set("status",editing);
   form.set("reason",reason);
   const result=await saveCompanyClassification(form);
   if(result.state==="saved"){setEntry(result.entry);cancel();}
   setNotice(result.state);
  }catch{setNotice("unavailable");}
  finally{pending.current=false;setBusy(false);}
 }

 return <P6SectionCard title={labels.title}>
  <div className="space-y-2 text-[13px]">
   <p>{labels.description}</p>
   {notice&&<p role={notice==="saved"?"status":"alert"}>{labels[notice]}</p>}
   {entry&&<dl>
    <dt className="sr-only">{labels.title}</dt><dd className="font-semibold">{labels[entry.status]}</dd>
    {date&&<><dt className="font-medium">{labels.changed}</dt><dd>{date} UTC</dd></>}
    {entry.reason&&<><dt className="font-medium">{labels.reason}</dt><dd className="break-words">{entry.reason}</dd></>}
   </dl>}
   {entry&&!editing&&<P6Button onClick={()=>{setNotice(null);setEditing(entry.status==="current"?"archived":"current");}}>
    {entry.status==="current"?labels.archive:labels.restore}
   </P6Button>}
   {editing&&<form onSubmit={save} className="space-y-2">
    <p className="font-medium">{editing==="archived"?labels.archive:labels.restore}</p>
    <P6ReasonField disabled={busy} value={reason} onChange={value=>{request.current=null;setReason(value);}}/>
    <div className="flex flex-wrap gap-2">
     <P6Button type="submit" variant="primary" loading={busy} disabled={notice==="conflict"||reason.trim().length<12}>
      {labels.confirm}
     </P6Button>
     <P6Button onClick={cancel} disabled={busy}>{labels.cancel}</P6Button>
    </div>
   </form>}
   {(notice==="conflict"||(!entry&&notice==="unavailable"))&&<P6Button onClick={refresh}>{labels.reload}</P6Button>}
  </div>
 </P6SectionCard>;
}
