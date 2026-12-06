"use client";

import {useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {P6Button,P6CoverageNotice,P6SemanticBadge} from "@/components/p6/P6Primitives";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {createClient} from "@/lib/supabase/client";
import {formatP6Date} from "@/lib/p6-ui/formatters";
import {getFinanceExpenseCopy} from "./financeExpenseCopy";
import {FinanceExpenseLineEvidence} from "./FinanceExpenseLineEvidence";
import {FinanceExpenseReimbursement} from "./FinanceExpenseReimbursement";

type WorkflowScope = {organizationId:string;actorId:string;month:string;language:"FR"|"EN"};
type WorkflowAction = "submit"|"manager_approve"|"finance_approve"|"finance_reject"|"resume_correction";
type WorkflowStatus = keyof ReturnType<typeof getFinanceExpenseCopy>["editor"]["statuses"];
type WorkflowRow = {id:string;number:string;status:WorkflowStatus;amount:number;responsibility:"own"|"team"|"finance"|"treasury"};
type WorkflowDetail = {
 reportId:string;reportNumber:string;status:WorkflowStatus;revision:string;auditId:string|null;
 canSubmit:boolean;canManagerApprove:boolean;
 canFinanceApprove:boolean;canFinanceReject:boolean;canResumeCorrection:boolean;financeComment:string|null;
 lines:{id:string|null;date:string;nature:string;justification:string|null;gross:number;receiptStatus:string}[];
};
type WorkflowReply<T> = {kind:"ready";data:T}|{kind:"unavailable"};
const client=createClient();
const idPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const isId=(value:unknown):value is string=>typeof value==="string"&&idPattern.test(value);
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==="object"&&!Array.isArray(value));
const isStatus=(value:unknown):value is WorkflowStatus=>typeof value==="string"&&Object.hasOwn(getFinanceExpenseCopy("FR").editor.statuses,value);
const workflowTarget:Record<WorkflowAction,WorkflowStatus>={
 submit:"submitted",manager_approve:"manager_approved",finance_approve:"finance_approved",finance_reject:"rejected",resume_correction:"draft",
};

const message={
 FR:{title:"Notes transmises",empty:"Aucune note transmise dans ce périmètre.",next:"Page suivante",back:"Page précédente",
  action:"Ouvrir",submit:"Transmettre au manager",approve:"Valider en tant que manager",audit:"Audit",scope:"Responsabilité",
  own:"Ma note",team:"Mon équipe",finance:"Validation Finance",treasury:"Trésorerie",error:"La dernière demande n’a pas été confirmée.",reload:"Relire la note",
  approveFinance:"Valider en tant que Finance",rejectFinance:"Refuser avec un motif",resume:"Reprendre la note en correction",
  reason:"Motif du refus Finance",comment:"Commentaire Finance",receiptRequired:"La validation requiert le justificatif approuvé de chaque ligne.",
  detail:"Suivi de la note",unknown:"L’accès à cette note ou à son état n’a pas été confirmé."},
 EN:{title:"Submitted expense reports",empty:"No submitted report in this scope.",next:"Next page",back:"Previous page",
  action:"Open",submit:"Submit to manager",approve:"Approve as manager",audit:"Audit",scope:"Responsibility",
  own:"My report",team:"My team",finance:"Finance review",treasury:"Treasury",error:"The last request was not confirmed.",reload:"Reload the report",
  approveFinance:"Approve as Finance",rejectFinance:"Reject with a reason",resume:"Reopen the report for correction",
  reason:"Finance rejection reason",comment:"Finance comment",receiptRequired:"Approval requires approved evidence for every line.",
  detail:"Expense report workflow",unknown:"Access to this report or its status could not be confirmed."}
};

async function readRegister(scope:WorkflowScope,cursor:string|null,signal:AbortSignal):Promise<WorkflowReply<{rows:WorkflowRow[];next:string|null}>> {
 const {data:value,error}=await client.rpc("p6one_finance_expense_workflow_list" as never,{
  p_tenant:scope.organizationId,p_month:scope.month+"-01",p_before:cursor,
 } as never).abortSignal(signal);
 const data:unknown=value;
 if(error?.code==="42501"||error?.code==="PGRST202")return {kind:"unavailable"};
 if(error||!object(data)||data.organizationId!==scope.organizationId||data.month!==scope.month+"-01"||
   !Array.isArray(data.rows)||data.rows.length>25||(data.next!==null&&!isId(data.next)))throw Error("WORKFLOW_UNCONFIRMED");
 const rows=data.rows.map((row:unknown):WorkflowRow=>{
  if(!object(row)||!isId(row.report_id)||typeof row.report_number!=="string"||!isStatus(row.status)||
    (row.responsibility!=="own"&&row.responsibility!=="team"&&row.responsibility!=="finance"&&row.responsibility!=="treasury")||typeof row.total_amount!=="number"||
    !Number.isFinite(row.total_amount))throw Error("WORKFLOW_UNCONFIRMED");
  return {id:row.report_id,number:row.report_number,status:row.status,amount:row.total_amount,responsibility:row.responsibility};
 });
 return {kind:"ready",data:{rows,next:data.next}};
}
async function requestWorkflow(scope:WorkflowScope,reportId:string,action:"get"|WorkflowAction,
  options?:{command:string;revision:string;comment?:string},signal?:AbortSignal):Promise<WorkflowReply<WorkflowDetail>> {
 const request=client.rpc("p6one_finance_expense_workflow" as never,{
  p_tenant:scope.organizationId,p_report:reportId,p_action:action,
  ...(options?{p_command:options.command,p_revision:options.revision,...(options.comment?{p_comment:options.comment}:{})}:{}),
 } as never);
 const {data:value,error}=await(signal?request.abortSignal(signal):request);
 const data:unknown=value;
 if((error?.code==="42501"||error?.code==="PGRST202")&&action==="get")return {kind:"unavailable"};
 if(error||!object(data)||data.organizationId!==scope.organizationId||data.reportId!==reportId||
   typeof data.reportNumber!=="string"||!isStatus(data.status)||typeof data.revision!=="string"||
   !Number.isFinite(Date.parse(data.revision))||typeof data.canSubmit!=="boolean"||typeof data.canManagerApprove!=="boolean"||
   (data.auditId!==null&&(typeof data.auditId!=="string"||!/^\d+$/.test(data.auditId))))throw Error("WORKFLOW_UNCONFIRMED");
 if(!Array.isArray(data.lineSummary)||data.lineSummary.length>500)throw Error("WORKFLOW_UNCONFIRMED");
 const lines=data.lineSummary.map((line:unknown)=>{
  if(!object(line)||typeof line.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(line.date)||typeof line.nature!=="string"||
    (line.justification!==null&&typeof line.justification!=="string")||typeof line.gross!=="number"||
    !Number.isFinite(line.gross)||typeof line.receiptStatus!=="string")throw Error("WORKFLOW_UNCONFIRMED");
  return {id:isId(line.id)?line.id:null,date:line.date,nature:line.nature,justification:line.justification,gross:line.gross,receiptStatus:line.receiptStatus};
 });
 return {kind:"ready",data:{reportId,reportNumber:data.reportNumber,status:data.status,revision:data.revision,
  auditId:data.auditId,canSubmit:data.canSubmit,canManagerApprove:data.canManagerApprove,lines,
  canFinanceApprove:data.canFinanceApprove===true,canFinanceReject:data.canFinanceReject===true,
  canResumeCorrection:data.canResumeCorrection===true,financeComment:typeof data.financeComment==="string"?data.financeComment:null}};
}

export function FinanceExpenseWorkflowDetail({scope,reportId,onUpdated}:{scope:WorkflowScope;reportId:string;onUpdated?:()=>void}) {
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 const [reason,setReason]=useState("");
 const pending=useRef<{key:string;command:string}|null>(null);
 const copy=message[scope.language];
 const expenses=getFinanceExpenseCopy(scope.language);
 const statuses=expenses.editor.statuses;
 const currency=new Intl.NumberFormat(scope.language==="FR"?"fr-FR":"en-GB",{style:"currency",currency:"EUR"});
 const queryClient=useQueryClient();
 const identity=["finance-expense-workflow",scope.organizationId,scope.actorId,reportId] as const;
 const query=useQuery({queryKey:identity,queryFn:({signal})=>requestWorkflow(scope,reportId,"get",undefined,signal),retry:false});
 const detail=query.data?.kind==="ready"?query.data.data:null;

 async function transition(action:WorkflowAction) {
  if(!detail||busy||failed||query.isFetching)return;
  const comment=action==="finance_reject"?reason.trim():undefined;
  if(action==="finance_reject"&&!comment)return;
  setBusy(true);
  try{
   const key=JSON.stringify([action,detail.revision,comment]);
   if(pending.current?.key!==key)pending.current={key,command:crypto.randomUUID()};
   const recorded=await requestWorkflow(scope,reportId,action,{command:pending.current.command,revision:detail.revision,comment});
   if(recorded.kind!=="ready"||recorded.data.auditId===null)throw Error("WORKFLOW_UNCONFIRMED");
   const reread=await requestWorkflow(scope,reportId,"get");
   if(reread.kind!=="ready"||reread.data.auditId!==recorded.data.auditId||reread.data.revision!==recorded.data.revision||
     reread.data.status!==workflowTarget[action])throw Error("WORKFLOW_UNCONFIRMED");
   queryClient.setQueryData(identity,reread);
   await queryClient.invalidateQueries({queryKey:["finance-expense-workflow-list",scope.organizationId,scope.actorId]});
   pending.current=null;
   setReason("");
   onUpdated?.();
  }catch{setFailed(true);}finally{setBusy(false);}
 }
 if(!detail&&!query.isError)return null;
 return <P6CoverageNotice title={copy.detail} tone={failed||query.isError?"warning":"info"}>
  {detail&&<div className="flex flex-wrap items-center gap-2">
   <strong>{detail.reportNumber}</strong><P6SemanticBadge tone="info" semanticValue={detail.status} label={statuses[detail.status]}/>
   {detail.auditId&&<span>{copy.audit} {detail.auditId}</span>}
   {detail.canSubmit&&!failed&&<P6Button disabled={busy||query.isFetching} onClick={()=>void transition("submit")}>{copy.submit}</P6Button>}
   {detail.canManagerApprove&&!failed&&<P6Button disabled={busy||query.isFetching} onClick={()=>void transition("manager_approve")}>{copy.approve}</P6Button>}
   {detail.canFinanceApprove&&!failed&&<P6Button disabled={busy||query.isFetching} onClick={()=>void transition("finance_approve")}>{copy.approveFinance}</P6Button>}
   {detail.canResumeCorrection&&!failed&&<P6Button disabled={busy||query.isFetching} onClick={()=>void transition("resume_correction")}>{copy.resume}</P6Button>}
  </div>}
 {detail?.financeComment&&<p className="mt-2 text-sm"><strong>{copy.comment}</strong> · {detail.financeComment}</p>}
 {detail&&(detail.status==="finance_approved"||detail.status==="paid")&&<FinanceExpenseReimbursement scope={scope} reportId={reportId} reportNumber={detail.reportNumber}
  onRecorded={()=>{
    void query.refetch();
    void queryClient.invalidateQueries({queryKey:["finance-expense-workflow-list",scope.organizationId,scope.actorId]});
  }}/>}
 {detail?.canFinanceReject&&!failed&&<div className="mt-3 flex flex-wrap items-end gap-2">
   {!detail.canFinanceApprove&&<p className="w-full text-sm">{copy.receiptRequired}</p>}
   <label className="grid grow gap-1">{copy.reason}<textarea className={goldenInputClassName} rows={2}
     maxLength={1000} disabled={busy} value={reason} onChange={event=>setReason(event.target.value)}/></label>
   <P6Button variant="secondary" disabled={busy||query.isFetching||!reason.trim()}
     onClick={()=>void transition("finance_reject")}>{copy.rejectFinance}</P6Button>
 </div>}
  {detail&&detail.lines.length>0&&<dl className="mt-2 space-y-2" aria-label={expenses.editor.lineTitle}>
   {detail.lines.map((line,index)=><div key={line.id??line.date+"-"+index} className="grid gap-1">
    <dt className="font-semibold">{formatP6Date(line.date,{locale:scope.language==="FR"?"fr":"en"})} · {line.nature} · {currency.format(line.gross)}</dt>
    <dd>{line.justification??"—"}</dd>
    <dd>{expenses.editor.receipt} · {Object.hasOwn(expenses.editor.receipts,line.receiptStatus)
      ?expenses.editor.receipts[line.receiptStatus as keyof typeof expenses.editor.receipts]:line.receiptStatus}</dd>
    {line.id&&detail.status!=="draft"&&<dd><FinanceExpenseLineEvidence scope={{...scope,lineId:line.id}}
      onReviewed={()=>void query.refetch()}/></dd>}
   </div>)}
  </dl>}
  {(failed||query.isError)&&<div className="mt-2 flex flex-wrap items-center gap-2">
   <p role="status">{failed?copy.error:copy.unknown}</p>
   <P6Button disabled={query.isFetching} onClick={()=>void query.refetch().then(result=>{
    if(result.isSuccess&&result.data.kind==="ready"){setFailed(false);onUpdated?.();}
   })}>{copy.reload}</P6Button>
  </div>}
 </P6CoverageNotice>;
}

export function FinanceExpenseWorkflowRegister({scope}:{scope:WorkflowScope}) {
 const [cursors,setCursors]=useState<string[]>([]);
 const [selected,setSelected]=useState<string|null>(null);
 const copy=message[scope.language];
 const expenses=getFinanceExpenseCopy(scope.language);
 const currency=new Intl.NumberFormat(scope.language==="FR"?"fr-FR":"en-GB",{style:"currency",currency:"EUR"});
 const query=useQuery({
  queryKey:["finance-expense-workflow-list",scope.organizationId,scope.actorId,scope.month,cursors.at(-1)??null],
  queryFn:({signal})=>readRegister(scope,cursors.at(-1)??null,signal),retry:false,
 });
 if(query.isError)return <P6CoverageNotice title={copy.title} tone="warning"
   action={<P6Button onClick={()=>void query.refetch()}>{copy.reload}</P6Button>}>{copy.unknown}</P6CoverageNotice>;
 if(!query.data||query.data.kind==="unavailable")return null;
 const {rows,next}=query.data.data;
 return <section className="space-y-3">
  <P6DataTable label={copy.title} emptyTitle={copy.empty} canCopy={false} canExport={false} rows={rows} columns={[
   {key:"number",label:expenses.register.code,value:row=>row.number},
   {key:"responsibility",label:copy.scope,value:row=>copy[row.responsibility]},
   {key:"status",label:expenses.register.status,value:row=>expenses.editor.statuses[row.status]},
   {key:"amount",label:expenses.register.amount,value:row=>currency.format(row.amount)},
  ]} actions={row=><P6Button aria-label={copy.action+" "+row.number} onClick={()=>setSelected(row.id)}>{copy.action}</P6Button>}/>
  {(cursors.length>0||next)&&<div className="flex justify-end gap-2">
   {cursors.length>0&&<P6Button onClick={()=>{setSelected(null);setCursors(cursors.slice(0,-1));}}>{copy.back}</P6Button>}
   {next&&<P6Button onClick={()=>{setSelected(null);setCursors([...cursors,next]);}}>{copy.next}</P6Button>}
  </div>}
  {selected&&<FinanceExpenseWorkflowDetail key={selected} scope={scope} reportId={selected}/>}
 </section>;
}
