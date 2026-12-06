"use client";

import {ReceiptText} from "lucide-react";
import {useQuery} from "@tanstack/react-query";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {P6ExportPolicyProvider,useP6ExportPolicy} from "@/components/p6/P6ExportPolicy";
import {P6SectionCard} from "@/components/p6/P6Primitives";
import {readTreasuryReimbursements,type TreasuryReimbursementPeriod} from "@/lib/finance/treasuryReimbursements";
import {formatP6Currency,formatP6Date} from "@/lib/p6-ui/formatters";
import {createClient} from "@/lib/supabase/client";

const copy={
 FR:{title:"Remboursements attestés",scope:"Vue organisation par date réelle de versement. Ces lignes sont exclues des flux de projet pour éviter les doubles comptes.",
  reference:"Note de frais",paidOn:"Date de valeur",amount:"Montant versé",currency:"Devise",proof:"Audit de la preuve",audit:"Audit du constat",
  empty:"Aucun remboursement attesté sur cette période",error:"Les remboursements attestés n’ont pas pu être vérifiés."},
 EN:{title:"Attested reimbursements",scope:"Organisation view by actual transfer date. These rows are excluded from project cash flows to avoid double counting.",
  reference:"Expense report",paidOn:"Value date",amount:"Amount paid",currency:"Currency",proof:"Evidence audit",audit:"Recording audit",
  empty:"No attested reimbursements for this period",error:"Attested reimbursements could not be verified."},
} as const;

export function FinanceTreasuryReimbursements({organizationId,actorId,period,language}:{
 organizationId:string;actorId:string;period:TreasuryReimbursementPeriod;language:"FR"|"EN";
}){
 const labels=copy[language],locale=language==="FR"?"fr":"en";
 const policy=useP6ExportPolicy();
 async function read(signal?:AbortSignal){
  const rpc=createClient().rpc("p6one_finance_treasury_reimbursements" as never,{
   p_tenant:organizationId,p_from:period.from,p_until:period.until,
  } as never);
  const {data,error}=await (signal?rpc.abortSignal(signal):rpc);
  if(error&&["42501","PGRST202","42883"].includes(error.code))return null;
  if(error)throw new Error(error.code);
  return readTreasuryReimbursements(data,organizationId,period);
 }
 const query=useQuery({
  queryKey:["finance-treasury-reimbursements",organizationId,actorId,period.from,period.until],
  queryFn:({signal})=>read(signal),retry:false,gcTime:0,staleTime:0,
 });
 if(!query.isError&&(!query.isSuccess||query.data===null))return null;
 const rows=query.isSuccess&&!query.isFetching?query.data??[]:[];
 const canCopy=rows.length>0&&policy?.copy?.allowed===true;
 const canExport=rows.length>0&&policy?.allowed===true;
 async function authorizeRestitution(mode:"read"|"export"){
  const authorize=mode==="read"?policy?.copy?.authorize:policy?.authorize;
  if(!authorize)throw new Error(labels.error);
  await authorize();
  const fresh=await read();
  if(JSON.stringify(fresh)!==JSON.stringify(rows))throw new Error(labels.error);
 }
 return <P6SectionCard icon={ReceiptText} title={labels.title} description={labels.scope}>
  <P6ExportPolicyProvider value={{allowed:canExport,authorize:()=>authorizeRestitution("export"),
   copy:{allowed:canCopy,authorize:()=>authorizeRestitution("read")}}}>
  <P6DataTable label={labels.title} contextKey="finance-treasury-reimbursements" rows={rows}
   loading={query.isFetching} error={query.isError?labels.error:undefined} onRetry={()=>void query.refetch()}
   emptyTitle={labels.empty} initialDensity="compact" canCopy={canCopy} canExport={canExport}
   exportConfig={{fileName:"p6one-treasury-reimbursements"}}
   columns={[
    {key:"reference",label:labels.reference,value:row=>row.reference},
    {key:"paidOn",label:labels.paidOn,value:row=>row.paidOn,displayValue:row=>formatP6Date(row.paidOn,{locale})},
    {key:"currency",label:labels.currency,value:row=>row.currency},
    {key:"amount",label:labels.amount,value:row=>Number(row.amountCents)/100,
     displayValue:row=>formatP6Currency(Number(row.amountCents)/100,{locale,currency:row.currency,precision:2})},
    {key:"proof",label:labels.proof,value:row=>row.evidenceAuditId},
    {key:"audit",label:labels.audit,value:row=>row.auditId},
   ]}/>
  </P6ExportPolicyProvider>
 </P6SectionCard>;
}
