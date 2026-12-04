"use client";

import {useEffect,useRef,useState,type FormEvent} from "react";
import {useRouter} from "next/navigation";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {P6Button,P6SectionCard} from "@/components/p6/P6Primitives";
import {P6ReasonField} from "@/components/p6/P6ReasonField";
import {AdminOrganizationClassification} from "@/components/admin/AdminOrganizationClassification";
import {AdminOrganizationOwner} from "@/components/admin/AdminOrganizationOwner";
import {parsePlatformOrganizationDesignation,projectPlatformOrganizationDesignation} from "@/lib/admin/adminPlatformOrganizationDesignation";

const endpoint="/api/platform/admin/organizations/designation";
const copy={
 FR:{
  title:"Désignation de l’entreprise",name:"Nouveau nom",save:"Enregistrer le nom",edit:"Modifier la désignation",cancel:"Annuler",
  current:"Désignation actuelle",success:"La désignation a été enregistrée.",reload:"Recharger la désignation",
  conflict:"La désignation a changé. Rechargez le nom actuel et vérifiez votre proposition avant de réessayer.",
  access:"Cette commande exige une session Super Admin AAL2 et une entreprise de recette autorisée.",
  unavailable:"La modification de la désignation est indisponible.",
 },
 EN:{
  title:"Organization name",name:"New name",save:"Save name",edit:"Edit organization name",cancel:"Cancel",
  current:"Current name",success:"The organization name was saved.",reload:"Reload name",
  conflict:"The name has changed. Reload the current name and review your proposed change before retrying.",
  access:"This action requires an AAL2 Super Admin session and an authorized test organization.",
  unavailable:"The organization name cannot be edited right now.",
 },
} as const;

export function AdminOrganizationDesignation({organization,language}:{organization:string;language:keyof typeof copy}){
 const labels=copy[language];
 const router=useRouter();
 const [revision,setRevision]=useState(0);
 const [loaded,setLoaded]=useState<{id:string;name:string}|null>(null);
 const [issue,setIssue]=useState<"conflict"|"access"|"outsideScope"|"unavailable"|null>(null);
 const [editing,setEditing]=useState(false);
 const [name,setName]=useState("");
 const [reason,setReason]=useState("");
 const [busy,setBusy]=useState(false);
 const [saved,setSaved]=useState(false);
 const pending=useRef(false);
 useEffect(()=>{
  const controller=new AbortController();
  void (async()=>{
   try{
    const response=await fetch(endpoint+"?organization="+encodeURIComponent(organization),{
     cache:"no-store",signal:controller.signal,
    });
    if(controller.signal.aborted)return;
    if(response.status===404){setLoaded(null);setIssue("outsideScope");return;}
    if(response.status===401||response.status===403){setLoaded(null);setIssue("access");return;}
    const source=response.ok?projectPlatformOrganizationDesignation(await response.json(),organization):null;
    if(controller.signal.aborted)return;
    if(source)setLoaded(source);
    else setIssue("unavailable");
   }catch{if(!controller.signal.aborted)setIssue("unavailable");}
  })();
  return ()=>controller.abort();
 },[organization,revision]);

 const draft=loaded?parsePlatformOrganizationDesignation({id:organization,expectedName:loaded.name,name,reason}):null;
 const valid=draft&&draft.name!==draft.expectedName&&issue===null;
 function reload(){
  setLoaded(null);setIssue(null);setSaved(false);setRevision(value=>value+1);
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!draft||!valid||pending.current)return;
  pending.current=true;
  setBusy(true);setIssue(null);setSaved(false);
  try{
   const response=await fetch(endpoint,{
    method:"PATCH",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(draft),
   });
   const result=response.ok?projectPlatformOrganizationDesignation(await response.json(),organization,draft.name):null;
   if(result){
    setLoaded(result);setName(result.name);setReason("");setEditing(false);setSaved(true);router.refresh();
   }else if(response.status===401||response.status===403||response.status===404){
    setLoaded(null);setEditing(false);setName("");setReason("");setIssue("access");
   }else setIssue(response.status===409?"conflict":"unavailable");
  }catch{setIssue("unavailable");}
  finally{pending.current=false;setBusy(false);}
 }

 if(issue==="outsideScope"||(!loaded&&!issue))return null;
 return <div className="mt-4"><P6SectionCard title={labels.title}>
  {issue&&<p role="alert" className="text-[13px] text-rose-700 dark:text-rose-300">{labels[issue]}</p>}
  {saved&&<p role="status" className="text-[13px]">{labels.success}</p>}
  {loaded&&!editing&&<div className="flex items-center justify-between gap-2">
   <p className="text-[13px]"><span className="sr-only">{labels.current} </span>{loaded.name}</p>
   {!issue&&<P6Button onClick={()=>{setName(loaded.name);setSaved(false);setEditing(true);}}>{labels.edit}</P6Button>}
  </div>}
  {loaded&&editing&&<form onSubmit={save} className="space-y-3">
   <p className="text-[13px]"><span className="font-semibold">{labels.current}</span> {loaded.name}</p>
   <label className="grid gap-1 text-[13px]">{labels.name}
    <input required minLength={3} maxLength={120} className={goldenInputClassName} disabled={busy}
     value={name} onChange={event=>setName(event.target.value)}/>
   </label>
   <P6ReasonField disabled={busy} value={reason} onChange={setReason}/>
   <div className="flex flex-wrap gap-2">
    <P6Button type="submit" variant="primary" loading={busy} disabled={!valid}>{labels.save}</P6Button>
    <P6Button disabled={busy} onClick={()=>{setName(loaded.name);setReason("");setEditing(false);}}>{labels.cancel}</P6Button>
   </div>
  </form>}
  {issue&&<P6Button className="mt-2" disabled={busy} onClick={reload}>{labels.reload}</P6Button>}
 </P6SectionCard>
  {loaded?.id===organization&&<div className="mt-4 space-y-4">
   <AdminOrganizationClassification key={organization} organization={organization} language={language}/>
   <AdminOrganizationOwner key={organization} organization={organization} language={language}/>
  </div>}
 </div>;
}
