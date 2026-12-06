"use client";

import {useEffect,useRef,useState} from 'react';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Button} from '@/components/p6/P6Primitives';
import {assertBillingBlEvidencePdf} from '@/lib/finance/billingBlEvidenceIntake';
import {formatP6Currency,formatP6Date} from '@/lib/p6-ui/formatters';
import {createClient} from '@/lib/supabase/client';

type Scope={tenant:string;id:string;locale:'fr'|'en'}&({kind?:'period';project:string}|{kind:'invoice'}|{kind:'expense';reportNumber:string});
export type ApprovedBankReceipt={reference:string;versionId:string;invoiceReference:string;amount:number;bookedOn:string;currency:string};
export type ApprovedExpenseBankEvidence={reference:string;versionId:string;amount:number};
type Match={amount:number;date:string;reference:string};
type State='missing'|'reserved'|'uploaded'|'approved'|'rejected'|'expired';
type Evidence={state:State;canUpload:boolean;canReview:boolean;synthetic:boolean;documentId:string;versionId:string;path?:string;
 objectId:string|null;uploadedAt:string|null;reservationCommand:string|null;auditId:string|null;facts:Record<string,unknown>};
type Opened={url:string;evidence:Evidence};
const missing={state:'missing'} as const;
const unavailable={state:'unavailable'} as const;
const client=createClient();
const bucket='p6one-demo360-private';
const id=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

const copy={
 fr:{title:'Attestation bancaire privée',check:'Relire l’attestation',synthetic:'Pièce synthétique de recette',
  upload:'Déposer le PDF',preview:'Préparer l’ouverture du PDF',open:'Ouvrir le PDF',checked:'J’ai vérifié le PDF ouvert et ses références',
  invoice:'Facture liée',expense:'Note de frais liée',receivedOn:'Date du versement',received:'Montant à vérifier',
  approve:'Approuver l’attestation',reject:'Refuser l’attestation',pdf:'PDF (10 Mo maximum)',audit:'Audit',
  guide:'Saisissez la référence bancaire. Pour déposer une pièce, renseignez aussi la date réelle et le montant reçu.',
  expenseGuide:'Saisissez la référence du remboursement. Pour déposer sa preuve, renseignez aussi la date réelle du versement.',
  failure:'La pièce ou la décision n’a pas été confirmée. Relisez l’attestation avant de réessayer.',
  states:{missing:'Aucune attestation pour cette référence',reserved:'Dépôt à terminer',uploaded:'En attente d’une revue indépendante',
   approved:'Attestation approuvée',rejected:'Attestation refusée',expired:'Réservation expirée',unavailable:'Source GED indisponible'}},
 en:{title:'Private bank evidence',check:'Read bank evidence',synthetic:'Synthetic test evidence',
  upload:'Upload PDF',preview:'Prepare PDF preview',open:'Open PDF',checked:'I reviewed the opened PDF and its references',
  invoice:'Linked invoice',expense:'Linked expense report',receivedOn:'Transfer date',received:'Amount to verify',
  approve:'Approve evidence',reject:'Reject evidence',pdf:'PDF (up to 10 MB)',audit:'Audit',
  guide:'Enter the bank reference. To upload, also enter the actual receipt date and amount.',
  expenseGuide:'Enter the reimbursement reference. To upload proof, also enter the date the payment was made.',
  failure:'The upload or decision could not be confirmed. Reload the evidence before retrying.',
  states:{missing:'No evidence for this reference',reserved:'Upload incomplete',uploaded:'Pending independent review',
   approved:'Evidence approved',rejected:'Evidence rejected',expired:'Reservation expired',unavailable:'Document source unavailable'}},
} as const;

async function request(scope:Scope,reference:string,action:'get'|'reserve'|'approve'|'reject',args:Record<string,unknown>={}){
 const kind=scope.kind??'period';
 const rpc=kind==='expense'?'p6one_finance_expense_bank_evidence':
  kind==='invoice'?'p6one_finance_invoice_bank_evidence':'p6one_finance_bank_evidence';
 const target=scope.kind==='expense'?{p_report:scope.id}:
  scope.kind==='invoice'?{p_invoice:scope.id}:{p_project:scope.project,p_period:scope.id};
 const {data,error}=await client.rpc(rpc as never,{
  p_tenant:scope.tenant,...target,
  p_action:action,p_reference:reference,...args,
 } as never);
 if(error){
  if(action==='get'&&(error.code==='PGRST202'||error.code==='42883'))return unavailable;
  throw error;
 }
 const raw=data as unknown as Evidence&{organizationId:string;projectId:string;periodId:string;invoiceId?:string;reportId?:string;bucket?:string};
 if(raw?.state==='missing'&&action==='get')return missing;
 const matching=scope.kind==='expense'?raw?.reportId===scope.id&&raw.facts?.reportId===scope.id&&raw.facts?.direction==='out'&&
   id(raw.facts?.employeeId)&&typeof raw.facts?.financeAuditId==='string'&&/^\d+$/.test(raw.facts.financeAuditId)
  :scope.kind==='invoice'?raw?.invoiceId===scope.id&&raw.facts?.invoiceId===scope.id&&!raw.facts?.periodId
   :raw?.projectId===scope.project&&raw.periodId===scope.id&&raw.facts?.periodId===scope.id&&raw.facts?.projectId===scope.project;
 if(raw?.organizationId!==scope.tenant||!matching||!id(raw.documentId)||!id(raw.versionId)
  ||!(raw.state in copy.fr.states)||typeof raw.canUpload!=='boolean'||typeof raw.canReview!=='boolean'||
  !raw.facts||
  (kind!=='expense'&&typeof raw.facts.invoiceReference!=='string')||
  typeof raw.facts.bookedOn!=='string'||typeof raw.facts.amount!=='number'||
  typeof raw.facts.currency!=='string'||!/^[A-Z]{3}$/.test(raw.facts.currency)||
  (raw.path!==undefined&&(raw.bucket!==bucket||
    raw.path!==[scope.tenant,raw.documentId,raw.versionId,'bank-attestation.pdf'].join('/'))))
  throw Error('FINANCE_BANK_EVIDENCE_UNCONFIRMED');
 return raw;
}

export function FinanceBankEvidence({scope,match,canDeposit,onApproved,onExpenseApproved}:{
 scope:Scope;match:Match;canDeposit:boolean;onApproved?:(receipt:ApprovedBankReceipt|null)=>void;
 onExpenseApproved?:(receipt:ApprovedExpenseBankEvidence|null)=>void;
}){
 const labels=copy[scope.locale];
 const reference=match.reference.trim();
 const [observation,setObservation]=useState<{reference:string;evidence:Awaited<ReturnType<typeof request>>}|null>(null);
 const [file,setFile]=useState<File|null>(null);
 const [synthetic,setSynthetic]=useState(false);
 const [preview,setPreview]=useState<Opened|null>(null);
 const [viewed,setViewed]=useState(false);
 const [checked,setChecked]=useState(false);
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 const pending=useRef<{key:string;command:string}|null>(null);
 const current=observation?.reference===reference?observation?.evidence:null;
 const evidence=current&&'versionId' in current?current:null;
 useEffect(()=>{
  const url=preview?.url;
  return ()=>{if(url)URL.revokeObjectURL(url);};
 },[preview?.url]);
 const shown=preview?.evidence.versionId===evidence?.versionId?preview:null;
 const validReference=/^[A-Za-z0-9][A-Za-z0-9._:/-]{1,119}$/.test(reference);
 const canUpload=canDeposit&&validReference&&match.amount>0&&Boolean(match.date)&&
  (current?.state==='missing'||(evidence?.canUpload===true&&
   evidence.facts.amount===match.amount&&evidence.facts.bookedOn===match.date));

 async function run(operation:()=>Promise<void>){
  if(busy)return;
  setBusy(true);setFailed(false);
  try{await operation();}catch{setFailed(true);}finally{setBusy(false);}
 }
 async function reload(){
  onApproved?.(null);
  onExpenseApproved?.(null);
  const fresh=await request(scope,reference,'get');
  setObservation({reference,evidence:fresh});
  if('versionId' in fresh&&fresh.state==='approved'&&fresh.auditId){
   if(scope.kind==='expense')onExpenseApproved?.({reference,versionId:fresh.versionId,amount:Number(fresh.facts.amount)});
   else onApproved?.({
    reference,versionId:fresh.versionId,invoiceReference:String(fresh.facts.invoiceReference),
    amount:Number(fresh.facts.amount),bookedOn:String(fresh.facts.bookedOn),currency:String(fresh.facts.currency),
   });
  }
  return fresh;
 }
 function command(key:string){
  if(pending.current?.key!==key)pending.current={key,command:crypto.randomUUID()};
  return pending.current.command;
 }
 async function upload(selected:File){
  await assertBillingBlEvidencePdf(selected);
  const isSynthetic=evidence?.synthetic??synthetic;
  const key=JSON.stringify(['reserve',reference,match.amount,match.date,isSynthetic]);
  const reserved=await request(scope,reference,'reserve',{
   p_amount:match.amount,p_booked_on:match.date,p_command:evidence?.reservationCommand??command(key),p_synthetic:isSynthetic,
  });
  if(!('versionId' in reserved)||reserved.state!=='reserved'||!reserved.path||!reserved.canUpload)
   throw Error('FINANCE_BANK_EVIDENCE_UNCONFIRMED');
  const {error}=await client.storage.from(bucket).upload(reserved.path,selected,{contentType:'application/pdf',upsert:false});
  if(error)throw error;
  const fresh=await reload();
  if(!('versionId' in fresh)||fresh.versionId!==reserved.versionId||fresh.state!=='uploaded'||!id(fresh.objectId))
   throw Error('FINANCE_BANK_EVIDENCE_UNCONFIRMED');
  setFile(null);
  pending.current=null;
 }
 async function open(current:Evidence){
  if(!current.path||!id(current.objectId)||!current.uploadedAt)throw Error('FINANCE_BANK_EVIDENCE_UNCONFIRMED');
  const {data,error}=await client.storage.from(bucket).download(current.path);
  if(error||!data)throw error??Error('FINANCE_BANK_EVIDENCE_UNCONFIRMED');
  await assertBillingBlEvidencePdf(data);
  setViewed(false);setChecked(false);setPreview({url:URL.createObjectURL(data),evidence:current});
 }
 async function decide(action:'approve'|'reject',current:Evidence){
  const result=await request(scope,reference,action,{
   p_version:current.versionId,p_object:current.objectId,p_uploaded_at:current.uploadedAt,
   p_command:command(JSON.stringify([action,current.versionId,current.objectId])),
  });
  const fresh=await reload();
  if(!('versionId' in result)||!('versionId' in fresh)||result.versionId!==current.versionId||fresh.versionId!==result.versionId||
   !result.auditId||fresh.auditId!==result.auditId||fresh.state!==(action==='approve'?'approved':'rejected'))
   throw Error('FINANCE_BANK_EVIDENCE_UNCONFIRMED');
  pending.current=null;setPreview(null);
 }
 return <section className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
  <h4 className="font-semibold">{labels.title}</h4>
  <p>{scope.kind==='expense'?labels.expenseGuide:labels.guide}</p>
  <P6Button type="button" disabled={!validReference||busy} variant="secondary"
   onClick={()=>void run(async()=>{setPreview(null);await reload();})}>{labels.check}</P6Button>
  {current&&<p role="status">{labels.states[current.state]}{evidence?.synthetic&&<> · {labels.synthetic}</>}
    {evidence?.auditId&&<> · {labels.audit} {evidence.auditId}</>}</p>}
  {evidence&&<dl className="grid gap-2 sm:grid-cols-3">
   <div><dt>{scope.kind==='expense'?labels.expense:labels.invoice}</dt>
    <dd className="font-medium">{scope.kind==='expense'?scope.reportNumber:String(evidence.facts.invoiceReference)}</dd></div>
   <div><dt>{labels.receivedOn}</dt><dd className="font-medium">{formatP6Date(String(evidence.facts.bookedOn),{locale:scope.locale})}</dd></div>
   <div><dt>{labels.received}</dt><dd className="font-medium">{formatP6Currency(Number(evidence.facts.amount),{
    locale:scope.locale,currency:String(evidence.facts.currency),precision:2,
   })}</dd></div>
  </dl>}
  {canUpload&&<div className="flex flex-wrap items-end gap-3">
   <label className="grid gap-1">{labels.pdf}<input type="file" accept=".pdf,application/pdf" className={goldenInputClassName} disabled={busy}
    onChange={event=>setFile(event.target.files?.[0]??null)}/></label>
   <label className="flex items-center gap-1"><input type="checkbox" checked={evidence?.synthetic??synthetic} disabled={busy||Boolean(evidence)}
    onChange={event=>setSynthetic(event.target.checked)}/>{labels.synthetic}</label>
   <P6Button type="button" disabled={!file||busy} onClick={()=>file&&void run(()=>upload(file))}>{labels.upload}</P6Button>
  </div>}
  {evidence?.canReview&&<P6Button type="button" disabled={busy} onClick={()=>void run(()=>open(evidence))}>{labels.preview}</P6Button>}
  {shown&&evidence?.canReview&&<div className="space-y-2">
   <a className="underline" href={shown.url} target="_blank" rel="noopener noreferrer" onClick={()=>setViewed(true)}>{labels.open}</a>
   <label className="flex items-center gap-1"><input type="checkbox" checked={checked} disabled={!viewed||busy}
    onChange={event=>setChecked(event.target.checked)}/>{labels.checked}</label>
   <div className="flex flex-wrap gap-2">
    <P6Button type="button" disabled={!checked||busy} onClick={()=>void run(()=>decide('approve',shown.evidence))}>{labels.approve}</P6Button>
    <P6Button type="button" variant="secondary" disabled={!checked||busy} onClick={()=>void run(()=>decide('reject',shown.evidence))}>{labels.reject}</P6Button>
   </div>
  </div>}
  {failed&&<p role="alert">{labels.failure}</p>}
 </section>;
}
