"use client";

import {useEffect,useRef,useState} from "react";
import {P6Button,P6Modal} from "@/components/p6/P6Primitives";
import {P6ReasonField} from "@/components/p6/P6ReasonField";
import {readMembershipArchive} from "@/lib/admin/adminMembershipArchive";
import {formatP6DateTime} from "@/lib/p6-ui/formatters";
import {validAuditReason} from "@/lib/p6-ui/reason";

const copy={
 FR:{archive:"Archiver l’adhésion",archived:"Adhésion archivée",confirm:"Confirmer l’archivage",
  detail:"La révocation reste définitive. L’archivage conserve le compte et ajoute une trace au journal de l’organisation.",
  verify:"Le résultat reste à vérifier. Actualisez la fiche avant de réessayer."},
 EN:{archive:"Archive membership",archived:"Membership archived",confirm:"Confirm archive",
  detail:"The revocation remains permanent. Archiving retains the account and adds an entry to the organization audit log.",
  verify:"The result still needs verification. Refresh the record before trying again."},
} as const;

export function AdminMembershipArchive({tenantId,tenantReference,userId,language}:{
 tenantId:string;tenantReference:string;userId:string;language:keyof typeof copy;
}){
 const labels=copy[language];
 const [record,setRecord]=useState<ReturnType<typeof readMembershipArchive>>(null);
 const [reason,setReason]=useState("");
 const [open,setOpen]=useState(false);
 const [uncertain,setUncertain]=useState(false);
 const [pending,setPending]=useState(false);
 const inFlight=useRef(false);

 useEffect(()=>{
  let live=true;
  void (async()=>{
   try {
    const {createClient}=await import("@/lib/supabase/client");
    const result=await createClient().rpc("p6_admin_membership_archive_status" as never,{p_tenant:tenantId,p_target:userId} as never);
    if(live&&!result.error)setRecord(readMembershipArchive(result.data,tenantId,userId));
   }catch{
    if(live)setRecord(null);
   }
  })();
  return ()=>{live=false;};
 },[tenantId,userId]);

 async function save(){
  if(inFlight.current||!record||record.archivedAt||uncertain||!validAuditReason(reason))return;
  inFlight.current=true;
  setPending(true);
  try{
   const response=await fetch(`/api/organizations/${encodeURIComponent(tenantReference)}/admin/commands`,{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      action:"archive_membership",targetId:userId,tenantId,reason:reason.trim(),payload:{},
    }),
   });
   const receipt=await response.json();
   const verified=readMembershipArchive(receipt?.result,tenantId,userId);
   if(!response.ok||receipt?.verified!==true||!verified?.archivedAt||verified.revokedAt!==record.revokedAt)throw new Error("UNVERIFIED");
   setRecord(verified);
   setOpen(false);
  }catch{
   setUncertain(true);
  }finally{
   inFlight.current=false;
   setPending(false);
  }
 }

 if(!record)return null;
 if(record.archivedAt)return <p role="status" className="mt-3 text-[13px]">
  {labels.archived} · <time dateTime={record.archivedAt}>{formatP6DateTime(record.archivedAt,{locale:language==="FR"?"fr":"en",timeZone:"UTC"})}</time>
 </p>;
 return <div className="mt-3 space-y-2">
  <P6Button disabled={uncertain} onClick={()=>setOpen(true)}>{labels.archive}</P6Button>
  {uncertain&&<p role="alert" className="text-[13px]">{labels.verify}</p>}
  {open&&<P6Modal open title={labels.archive} confirmLabel={labels.confirm} loading={pending}
    onClose={()=>{if(!inFlight.current)setOpen(false);}} onConfirm={!uncertain&&validAuditReason(reason)?save:undefined}>
   <p className="text-sm">{labels.detail}</p>
   <P6ReasonField value={reason} onChange={setReason} disabled={pending||uncertain}/>
   {uncertain&&<p role="alert" className="text-[13px]">{labels.verify}</p>}
  </P6Modal>}
 </div>;
}
