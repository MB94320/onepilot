"use client";

import {useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {P6Button,P6CoverageNotice} from "@/components/p6/P6Primitives";
import {formatP6Currency,formatP6Date} from "@/lib/p6-ui/formatters";
import {createClient} from "@/lib/supabase/client";
import {FinanceBankEvidence,type ApprovedExpenseBankEvidence} from "./FinanceBankEvidence";

type Scope={organizationId:string;actorId:string;language:"FR"|"EN"};
type Receipt={status:"finance_approved"|"paid";revision:string;paidOn:string|null;auditId:string|null;amount:number;canRecord:boolean};
const client=createClient();
const validReference=/^[A-Za-z0-9][A-Za-z0-9._:/-]{1,119}$/;
const copy={
 FR:{title:"Remboursement attesté", paid:"Remboursement constaté", reference:"Référence de l’attestation de versement approuvée",
  submit:"Constater le remboursement", description:"Saisissez la référence du versement déjà effectué et approuvé dans la GED. L’enregistrement ne déclenche aucun virement.",
  audit:"Audit",bankDate:"Date réelle du remboursement", unconfirmed:"Le remboursement n’a pas été confirmé. Vérifiez la référence et relisez la note.",reload:"Relire la note"},
 EN:{title:"Attested reimbursement",paid:"Reimbursement recorded",reference:"Approved transfer evidence reference",
  submit:"Record reimbursement",description:"Enter the reference of the completed transfer approved in the document library. This does not initiate a transfer.",
  audit:"Audit",bankDate:"Actual reimbursement date",unconfirmed:"The reimbursement could not be confirmed. Check the reference and reload the report.",reload:"Reload the report"},
} as const;

async function request(scope:Scope,reportId:string,action:"get"|"record",
 options?:{reference:string;command:string;revision:string},signal?:AbortSignal):Promise<Receipt|null>{
 const rpc=client.rpc("p6one_finance_expense_reimbursement" as never,{
  p_tenant:scope.organizationId,p_report:reportId,p_action:action,
  ...(options?{p_reference:options.reference,p_command:options.command,p_revision:options.revision}:{}),
 } as never);
 const {data,error}=await(signal?rpc.abortSignal(signal):rpc);
 if(error){
  if(action==="get"&&["42501","PGRST202","42883"].includes(error.code))return null;
  throw error;
 }
 const value=data as unknown as Receipt&{organizationId:string;reportId:string;currency:string};
 if(value?.organizationId!==scope.organizationId||value.reportId!==reportId||value.currency!=="EUR"||
  (value.status!=="finance_approved"&&value.status!=="paid")||!Number.isFinite(Date.parse(value.revision))||
  typeof value.canRecord!=="boolean"||typeof value.amount!=="number"||!Number.isFinite(value.amount)||
  (value.auditId!==null&&(typeof value.auditId!=="string"||!/^\d+$/.test(value.auditId)))||
  (value.paidOn!==null&&(typeof value.paidOn!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value.paidOn))))
  throw Error("FINANCE_REIMBURSEMENT_UNCONFIRMED");
 return value;
}

export function FinanceExpenseReimbursement({scope,reportId,reportNumber,onRecorded}:{
 scope:Scope;reportId:string;reportNumber:string;onRecorded:()=>void;
}){
 const labels=copy[scope.language];
 const locale=scope.language==="FR"?"fr":"en";
 const cache=useQueryClient();
 const [reference,setReference]=useState("");
 const [bankDate,setBankDate]=useState("");
 const [approved,setApproved]=useState<ApprovedExpenseBankEvidence|null>(null);
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 const pending=useRef<{key:string;command:string}|null>(null);
 const key=["finance-expense-reimbursement",scope.organizationId,scope.actorId,reportId] as const;
 const query=useQuery({queryKey:key,queryFn:({signal})=>request(scope,reportId,"get",undefined,signal),retry:false,gcTime:0});
 const receipt=query.isSuccess&&!query.isFetching?query.data:null;
 const intake=useQuery({
  queryKey:["finance-expense-bank-scope",scope.organizationId,scope.actorId,reportId],enabled:receipt?.status==="finance_approved",
  queryFn:async({signal})=>{
   const {data,error}=await client.rpc("p6one_finance_expense_bank_evidence" as never,{
    p_tenant:scope.organizationId,p_report:reportId,p_action:"scope",p_reference:null,
   } as never).abortSignal(signal);
   if(error&&["42501","PGRST202","42883"].includes(error.code))return null;
   const capabilities=data as unknown as {organizationId:string;reportId:string;canDeposit:boolean;canReview:boolean};
   if(error||capabilities?.organizationId!==scope.organizationId||capabilities.reportId!==reportId||
     typeof capabilities.canDeposit!=="boolean"||typeof capabilities.canReview!=="boolean")throw Error("FINANCE_BANK_SCOPE_UNCONFIRMED");
   return capabilities;
  },retry:false,gcTime:0,
 });
 const bankScope=intake.isSuccess&&!intake.isFetching?intake.data:null;
 const proofReady=approved?.reference===reference.trim()&&approved.amount===receipt?.amount;

 async function record(){
  const bankReference=reference.trim();
  if(!receipt?.canRecord||!proofReady||busy||failed||!validReference.test(bankReference))return;
  setBusy(true);
  try{
   const operation=JSON.stringify([bankReference,receipt.revision]);
   if(pending.current?.key!==operation)pending.current={key:operation,command:crypto.randomUUID()};
   const saved=await request(scope,reportId,"record",{reference:bankReference,command:pending.current.command,revision:receipt.revision});
   const readback=await request(scope,reportId,"get");
   if(!saved?.auditId||readback?.auditId!==saved.auditId||readback.status!=="paid"||
    readback.paidOn!==saved.paidOn||readback.revision!==saved.revision)throw Error("FINANCE_REIMBURSEMENT_UNCONFIRMED");
   cache.setQueryData(key,readback);
   pending.current=null;
   onRecorded();
  }catch{setFailed(true);}
  finally{setBusy(false);}
 }

 if(!receipt&&!failed&&!query.isError)return null;
 if(receipt?.status==="finance_approved"&&!bankScope?.canDeposit&&!bankScope?.canReview&&!failed)return null;
 if(receipt?.status==="paid"&&!receipt.auditId&&!failed)return null;
 return <P6CoverageNotice title={labels.title} tone={failed||query.isError?"warning":"info"}>
  {receipt?.status==="paid"&&receipt.paidOn&&<p role="status">{labels.paid} · {formatP6Date(receipt.paidOn,{locale})} ·
   {" "}{formatP6Currency(receipt.amount,{locale,currency:"EUR",precision:2})}{receipt.auditId&&<> · {labels.audit} {receipt.auditId}</>}</p>}
  {receipt?.status==="finance_approved"&&(bankScope?.canDeposit||bankScope?.canReview)&&<form className="space-y-2" onSubmit={event=>{event.preventDefault();void record();}}>
   <p>{labels.description}</p>
   <label className="grid gap-1">{labels.reference}
    <input required maxLength={120} className={goldenInputClassName} disabled={busy} value={reference}
     onChange={event=>{setReference(event.target.value);setApproved(null);}} />
   </label>
   {bankScope.canDeposit&&<label className="grid gap-1">{labels.bankDate}
    <input type="date" className={goldenInputClassName} value={bankDate} disabled={busy} onChange={event=>setBankDate(event.target.value)}/>
   </label>}
   <FinanceBankEvidence scope={{tenant:scope.organizationId,id:reportId,locale,kind:"expense",reportNumber}}
    match={{amount:receipt.amount,date:bankDate,reference}} canDeposit={bankScope.canDeposit} onExpenseApproved={setApproved}/>
   {receipt.canRecord&&<P6Button type="submit" disabled={!proofReady||!validReference.test(reference.trim())||busy||failed}>{labels.submit}</P6Button>}
  </form>}
  {(failed||query.isError)&&<p role="alert">{labels.unconfirmed} <P6Button type="button" disabled={busy}
   onClick={()=>void query.refetch().then(result=>{if(result.isSuccess&&result.data)setFailed(false);})}>{labels.reload}</P6Button></p>}
 </P6CoverageNotice>;
}
