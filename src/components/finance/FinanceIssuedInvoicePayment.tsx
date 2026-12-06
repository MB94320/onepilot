'use client';

import {useRef,useState} from 'react';
import {useMutation} from '@tanstack/react-query';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Button} from '@/components/p6/P6Primitives';
import {createClient} from '@/lib/supabase/client';
import {FinanceBankEvidence,type ApprovedBankReceipt} from './FinanceBankEvidence';

export function FinanceIssuedInvoicePayment({organizationId,invoiceId,reference,currency,outstanding,canDeposit,canRecord,language,onRecorded}:{
 organizationId:string;invoiceId:string;reference:string;currency:string;outstanding:number;
 canDeposit:boolean;canRecord:boolean;language:'FR'|'EN';onRecorded:()=>void;
}){
 const [statement,setStatement]=useState('');
 const [amount,setAmount]=useState('');
 const [bookedOn,setBookedOn]=useState('');
 const [approved,setApproved]=useState<ApprovedBankReceipt|null>(null);
 const pending=useRef<{versionId:string;commandId:string}|null>(null);
 const text=(fr:string,en:string)=>language==='EN'?en:fr;
 const normalized=amount.trim().replace(',','.');
 const value=/^\d+(?:\.\d{1,2})?$/.test(normalized)?Number(normalized):0;
 const receipt=approved?.reference===statement.trim()&&approved.invoiceReference===reference&&approved.currency===currency?approved:null;
 const matchesBalance=receipt&&receipt.amount>0&&Math.round(receipt.amount*100)<=outstanding;
 const record=useMutation({
  mutationFn:async(evidence:ApprovedBankReceipt)=>{
   if(pending.current?.versionId!==evidence.versionId)pending.current={versionId:evidence.versionId,commandId:crypto.randomUUID()};
   const {data,error}=await createClient().rpc('p6one_finance_collection_allocation' as never,{
    p_tenant:organizationId,p_issued_invoice:invoiceId,p_command:pending.current.commandId,p_amount:evidence.amount,
    p_booked_on:evidence.bookedOn,p_statement_reference:evidence.reference,p_evidence_version:evidence.versionId,
   } as never);
   if(error)throw error;
   const result=data as {invoiceId?:string;reference?:string;auditId?:number;collectedCents?:number;outstandingCents?:number}|null;
   if(result?.invoiceId!==invoiceId||result.reference!==reference||!Number.isSafeInteger(result.auditId)
    ||!Number.isSafeInteger(result.collectedCents)||!Number.isSafeInteger(result.outstandingCents))
    throw new Error('BILLING_INVOICE_COLLECTION_UNCONFIRMED');
   return result;
  },
  onSuccess:onRecorded,
 });
 return <section className="space-y-3">
  <h4 className="font-semibold">{text('Encaissement constaté','Record a received payment')}</h4>
  <div className="grid gap-3 sm:grid-cols-3">
   <label>{text('Référence bancaire','Bank reference')}<input className={goldenInputClassName} maxLength={120} value={statement}
    onChange={event=>setStatement(event.target.value)} disabled={record.isPending}/></label>
   {canDeposit&&<>
    <label>{text('Montant reçu','Amount received')}<input className={goldenInputClassName} inputMode="decimal" value={amount}
     onChange={event=>setAmount(event.target.value)} disabled={record.isPending}/></label>
    <label>{text('Date de versement','Date received')}<input className={goldenInputClassName} type="date" value={bookedOn}
     onChange={event=>setBookedOn(event.target.value)} disabled={record.isPending}/></label>
   </>}
  </div>
  <FinanceBankEvidence scope={{tenant:organizationId,kind:'invoice',id:invoiceId,locale:language==='FR'?'fr':'en'}}
   match={{amount:value,date:bookedOn,reference:statement}} canDeposit={canDeposit&&Math.round(value*100)<=outstanding}
   onApproved={setApproved}/>
  {canRecord&&matchesBalance&&<P6Button type="button" disabled={record.isPending||record.isSuccess}
   onClick={()=>receipt&&record.mutate(receipt)}>{text('Enregistrer cet encaissement','Record this received payment')}</P6Button>}
  {record.isSuccess&&<p role="status">{text('Encaissement enregistré','Received payment recorded')} · {text('Audit','Audit')} {record.data.auditId}</p>}
  {record.isError&&<p role="alert">{text('Encaissement non confirmé. Relisez la preuve et le solde avant de poursuivre.',
   'Collection was not confirmed. Check the evidence and balance before continuing.')}</p>}
 </section>;
}
