"use client";

import {useEffect,useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {P6Button} from "@/components/p6/P6Primitives";
import {assertBillingBlEvidencePdf} from "@/lib/finance/billingBlEvidenceIntake";
import {createClient} from "@/lib/supabase/client";

type Scope={organizationId:string;actorId:string;lineId:string;language:"FR"|"EN"};
type Action="get"|"reserve"|"approve"|"reject";
type State="missing"|"reserved"|"expired"|"uploaded_unverified"|"approve"|"reject";
type FileSource={bucket:"p6one-demo360-private";path:string;objectId:string|null;uploadedAt:string|null};
type Evidence={state:State;canReserve:boolean;canReview:boolean;versionId:string|null;reservationCommand:string|null;auditId:string|null;file:FileSource|null};
type Opened={url:string;evidence:Evidence};

const labels={
 FR:{title:"Justificatif privé",file:"PDF, 10 Mo maximum",deposit:"Déposer",preview:"Préparer l’ouverture du PDF",download:"Ouvrir le PDF",
  approve:"Approuver la pièce",reject:"Refuser la pièce",checked:"J’ai vérifié le PDF ouvert",error:"La demande n’a pas été confirmée.",
  reload:"Relire le justificatif",audit:"Audit",state:{missing:"Pièce manquante",reserved:"Dépôt à terminer",expired:"Réservation expirée",
   uploaded_unverified:"En attente de revue",approve:"Pièce vérifiée",reject:"Pièce refusée"}},
 EN:{title:"Private receipt",file:"PDF, up to 10 MB",deposit:"Upload",preview:"Prepare PDF preview",download:"Open PDF",
  approve:"Approve receipt",reject:"Reject receipt",checked:"I reviewed the opened PDF",error:"The request was not confirmed.",
  reload:"Reload receipt",audit:"Audit",state:{missing:"Receipt missing",reserved:"Upload incomplete",expired:"Reservation expired",
   uploaded_unverified:"Pending review",approve:"Receipt verified",reject:"Receipt rejected"}}
};

const client=createClient();
const id=(value:unknown):value is string=>typeof value==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==="object"&&!Array.isArray(value));

function parseEvidence(data:unknown,scope:Scope):Evidence{
 if(!object(data)||data.organizationId!==scope.organizationId||data.lineId!==scope.lineId||
   typeof data.state!=="string"||!Object.hasOwn(labels.FR.state,data.state)||
   typeof data.canReserve!=="boolean"||typeof data.canReview!=="boolean")throw Error("EXPENSE_EVIDENCE_UNCONFIRMED");
 const versionId=id(data.versionId)?data.versionId:null;
 let file:FileSource|null=null;
 if(data.path!==undefined){
  if(!id(data.documentId)||!versionId||data.bucket!=="p6one-demo360-private"||
    data.path!==[scope.organizationId,data.documentId,versionId,"expense-supporting.pdf"].join("/")||
    (data.objectId!==null&&!id(data.objectId))||(data.uploadedAt!==null&&
      (typeof data.uploadedAt!=="string"||!Number.isFinite(Date.parse(data.uploadedAt)))))throw Error("EXPENSE_EVIDENCE_UNCONFIRMED");
  file={bucket:data.bucket,path:data.path,objectId:data.objectId,uploadedAt:data.uploadedAt};
 }
 if(data.state!=="missing"&&!versionId)throw Error("EXPENSE_EVIDENCE_UNCONFIRMED");
 return {state:data.state as State,canReserve:data.canReserve,canReview:data.canReview,versionId,
  reservationCommand:id(data.reservationCommand)?data.reservationCommand:null,
  auditId:typeof data.auditId==="string"&&/^\d+$/.test(data.auditId)?data.auditId:null,file};
}

async function evidenceRequest(scope:Scope,action:Action,args:Record<string,string>={},signal?:AbortSignal):Promise<Evidence|null>{
 const request=client.rpc("p6one_finance_expense_line_evidence" as never,{
  p_tenant:scope.organizationId,p_line:scope.lineId,p_action:action,...args,
 } as never);
 const {data,error}=await(signal?request.abortSignal(signal):request);
 if(action==="get"&&(error?.code==="42501"||error?.code==="PGRST202"))return null;
 if(error)throw error;
 return parseEvidence(data,scope);
}

export function FinanceExpenseLineEvidence({scope,onReviewed}:{scope:Scope;onReviewed:()=>void}){
 const copy=labels[scope.language];
 const [open,setOpen]=useState(false);
 const [file,setFile]=useState<File|null>(null);
 const [opened,setOpened]=useState<Opened|null>(null);
 const [checked,setChecked]=useState(false);
 const [openedPdf,setOpenedPdf]=useState(false);
 const [error,setError]=useState(false);
 const [busy,setBusy]=useState(false);
 const pending=useRef(false);
 const uploadId=useRef<string|null>(null);
 const review=useRef<{action:"approve"|"reject";id:string;object:string}|null>(null);
 const cache=useQueryClient();
 const key=["finance-expense-line-evidence",scope.actorId,scope.organizationId,scope.lineId] as const;
 const query=useQuery({queryKey:key,queryFn:({signal})=>evidenceRequest(scope,"get",{},signal),enabled:open,retry:false,gcTime:0});
 const evidence=query.data;
 useEffect(()=>{
  const url=opened?.url;
  return ()=>{if(url)URL.revokeObjectURL(url);};
 },[opened?.url]);

 async function run(operation:()=>Promise<void>){
  if(pending.current)return;
  pending.current=true;
  setBusy(true);
  setError(false);
  try{await operation();}catch{setError(true);}
  finally{pending.current=false;setBusy(false);}
 }
 async function upload(selected:File,current:Evidence){
  await assertBillingBlEvidencePdf(selected);
  const command=current.state==="expired"||current.state==="reject"?crypto.randomUUID():
   current.reservationCommand??uploadId.current??crypto.randomUUID();
  uploadId.current=command;
  const reservation=await evidenceRequest(scope,"reserve",{p_command:command});
  if(!reservation?.file||!reservation.versionId)throw Error("EXPENSE_EVIDENCE_UNCONFIRMED");
  const {bucket,path}=reservation.file;
  await client.storage.from(bucket).upload(path,selected,{upsert:false,contentType:"application/pdf"});
  const fresh=await evidenceRequest(scope,"get");
  if(fresh?.state!=="uploaded_unverified"||fresh.versionId!==reservation.versionId||!fresh.file?.objectId)
   throw Error("EXPENSE_EVIDENCE_UNCONFIRMED");
  cache.setQueryData(key,fresh);
  setFile(null);
 }
 async function preparePdf(current:Evidence){
  if(!current.file?.objectId||!current.file.uploadedAt)return;
  setChecked(false);
  setOpenedPdf(false);
  const {data,error}=await client.storage.from(current.file.bucket).download(current.file.path);
  if(error||!data)throw error??Error("EXPENSE_EVIDENCE_UNCONFIRMED");
  await assertBillingBlEvidencePdf(data);
  setOpened({url:URL.createObjectURL(data),evidence:current});
 }
 async function decide(action:"approve"|"reject"){
  const viewed=opened?.evidence;
  if(!viewed?.versionId||!viewed.file?.objectId||!viewed.file.uploadedAt||!checked||!openedPdf)return;
  const last=review.current;
  const command=last?.action===action&&last.object===viewed.file.objectId?last.id:crypto.randomUUID();
  review.current={action,id:command,object:viewed.file.objectId};
  const decided=await evidenceRequest(scope,action,{p_command:command,p_version:viewed.versionId,
   p_object:viewed.file.objectId,p_uploaded_at:viewed.file.uploadedAt});
  const fresh=await evidenceRequest(scope,"get");
  if(!decided?.auditId||fresh?.auditId!==decided.auditId||fresh?.state!==action||fresh.versionId!==viewed.versionId)
   throw Error("EXPENSE_EVIDENCE_UNCONFIRMED");
  cache.setQueryData(key,fresh);
  setOpened(null);
  setChecked(false);
  setOpenedPdf(false);
  review.current=null;
  onReviewed();
 }

 return <details onToggle={event=>setOpen(event.currentTarget.open)} className="space-y-2">
  <summary className="cursor-pointer font-medium">{copy.title}</summary>
  {evidence&&<>
   <p role="status">{copy.state[evidence.state]}{evidence.auditId&&<> · {copy.audit} {evidence.auditId}</>}</p>
   {evidence.canReserve&&<div className="flex flex-wrap items-end gap-2">
    <label className="grid gap-1">{copy.file}
     <input type="file" accept=".pdf,application/pdf" disabled={busy} onChange={event=>setFile(event.target.files?.[0]??null)}/>
    </label>
    <P6Button type="button" disabled={!file||busy} onClick={()=>file&&void run(()=>upload(file,evidence))}>{copy.deposit}</P6Button>
   </div>}
   {evidence.file?.objectId&&<P6Button type="button" disabled={busy} onClick={()=>void run(()=>preparePdf(evidence))}>{copy.preview}</P6Button>}
   {opened&&<div className="space-y-2">
    <a className="underline" href={opened.url} target="_blank" rel="noopener noreferrer" onClick={()=>setOpenedPdf(true)}>{copy.download}</a>
    {evidence.canReview&&opened.evidence.versionId===evidence.versionId&&opened.evidence.file?.objectId===evidence.file?.objectId&&
     <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-1"><input type="checkbox" checked={checked} disabled={!openedPdf||busy}
        onChange={event=>setChecked(event.target.checked)}/>{copy.checked}</label>
      <P6Button disabled={!checked||busy} onClick={()=>void run(()=>decide("approve"))}>{copy.approve}</P6Button>
      <P6Button disabled={!checked||busy} onClick={()=>void run(()=>decide("reject"))}>{copy.reject}</P6Button>
     </div>}
   </div>}
  </>}
  {(error||query.isError)&&<div className="flex flex-wrap items-center gap-2"><p role="alert">{copy.error}</p>
   <P6Button disabled={busy} onClick={()=>void query.refetch().then(result=>{if(result.isSuccess)setError(false);})}>{copy.reload}</P6Button>
  </div>}
 </details>;
}
