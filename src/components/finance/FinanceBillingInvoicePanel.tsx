'use client';

import {useState} from 'react';
import {useMutation,useQuery} from '@tanstack/react-query';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6PropertyGrid,P6SectionCard} from '@/components/p6/P6Primitives';
import {formatBillingDraftCents} from '@/lib/finance/billingDraftPdf';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {createClient} from '@/lib/supabase/client';

type Kind='invoice'|'deposit'|'credit';
type Totals={netCents:number;taxCents:number;totalCents:number};
type Document=Totals&{reference:string;kind:Kind;currency:string;issuedAt:string};
type SourceLine={lineNumber:number;description:string;totalCents:number};
type Source={currency:string;canIssue:boolean;sourceLines:SourceLine[];documents:Document[]};
type Input={p_kind:Kind;p_tax:number[]|null;p_due:string|null;p_deposit_basis_points:number|null;p_corrects:string|null;p_attestation:string};
type Preview={input:Input;totals:Totals;commandId:string};

const labels={
 FR:{title:'Factures, acomptes et avoirs',show:'Ouvrir les documents de facturation',loading:'Lecture des documents…',
  unavailable:'Les documents de facturation de ce BdF sont indisponibles ou à accès restreint.',
  failure:'La demande a été refusée ou son résultat reste à vérifier. Relisez le document avant de recommencer.',
  empty:'Aucun document émis sur ce BdF.',readonly:'La lecture est disponible pour ce BdF.',kind:'Type de document',
  invoice:'Facture',deposit:'Facture d’acompte',credit:'Avoir intégral',rate:'Taux de TVA (%)',depositRate:'Acompte (%)',
  due:'Échéance',corrects:'Document à créditer',choose:'Choisir une référence',line:'Ligne',net:'Montant HT',tax:'TVA',
  total:'Montant TTC',preview:'Vérifier les montants',issue:'Confirmer l’émission',modify:'Modifier la prévisualisation',
  fiscal:'Attestation des taux et du traitement fiscal',creditReason:'Motif de l’avoir',reference:'Référence',
  warning:'L’émission attribue un numéro définitif, fige les montants et inscrit l’opération dans l’audit.',
  refresh:'Relire les documents'},
 EN:{title:'Invoices, deposits and credit notes',show:'Open billing documents',loading:'Reading billing documents…',
  unavailable:'Billing documents for this request are unavailable or restricted.',
  failure:'The request was refused or its result remains uncertain. Check the document before retrying.',
  empty:'No documents have been issued for this request.',readonly:'Read access is available for this request.',kind:'Document type',
  invoice:'Invoice',deposit:'Deposit invoice',credit:'Full credit note',rate:'VAT rate (%)',depositRate:'Deposit (%)',
  due:'Due date',corrects:'Document to credit',choose:'Choose a reference',line:'Line',net:'Amount excl. tax',tax:'VAT',
  total:'Amount incl. tax',preview:'Review amounts',issue:'Confirm issuance',modify:'Edit preview details',
  fiscal:'Tax rate and treatment attestation',creditReason:'Credit note reason',
  warning:'Issuance assigns a final number, freezes the amounts and records the operation in the audit log.',
  refresh:'Check documents'},
};

function invoiceKind(value:unknown):value is Kind {
 return value==='invoice'||value==='deposit'||value==='credit';
}

function basisPoints(value:string) {
 const normalized=value.trim().replace(',','.');
 if(!/^\d{1,3}(?:\.\d{1,2})?$/.test(normalized))return null;
 const [whole,fraction='']=normalized.split('.');
 const rate=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 return rate<=10_000?rate:null;
}

function readTotals(value:unknown):Totals {
 const row=value as Partial<Totals>|null;
 if(typeof row?.netCents!=='number'||typeof row.taxCents!=='number'||typeof row.totalCents!=='number'
  ||![row.netCents,row.taxCents,row.totalCents].every(Number.isSafeInteger)||row.totalCents!==row.netCents+row.taxCents)
  throw new Error('BILLING_INVOICE_RESPONSE_INVALID');
 return {netCents:row.netCents,taxCents:row.taxCents,totalCents:row.totalCents};
}

function readSource(value:unknown,reference:string):Source {
 const source=value as (Partial<Source>&{bdfReference?:string})|null;
 if(source?.bdfReference!==reference||typeof source.currency!=='string'||!/^[A-Z]{3}$/.test(source.currency)
  ||typeof source.canIssue!=='boolean'||!Array.isArray(source.sourceLines)||source.sourceLines.length<1
  ||source.sourceLines.length>200||!Array.isArray(source.documents)||source.documents.length>4)
  throw new Error('BILLING_INVOICE_RESPONSE_INVALID');
 const sourceLines=source.sourceLines.map((line,i)=>{
  if(line?.lineNumber!==i+1||typeof line.description!=='string'||!Number.isSafeInteger(line.totalCents)||line.totalCents<=0)
   throw new Error('BILLING_INVOICE_RESPONSE_INVALID');
  return {lineNumber:line.lineNumber,description:line.description,totalCents:line.totalCents};
 });
 const documents=source.documents.map(row=>{
  if(!invoiceKind(row?.kind)||row.currency!==source.currency||typeof row.reference!=='string'||!/^FAC-[1-9]\d{3}-\d{3,10}$/.test(row.reference)
   ||typeof row.issuedAt!=='string'||!Number.isFinite(Date.parse(row.issuedAt)))
   throw new Error('BILLING_INVOICE_RESPONSE_INVALID');
  return {...readTotals(row),reference:row.reference,kind:row.kind,currency:row.currency,issuedAt:row.issuedAt};
 });
 return {currency:source.currency,canIssue:source.canIssue,sourceLines,documents};
}

export function FinanceBillingInvoicePanel({organizationId,reference,actorId,language}:{
 organizationId:string;reference:string;actorId:string;language:'FR'|'EN';
}) {
 const copy=labels[language];
 const [open,setOpen]=useState(false);
 const [kind,setKind]=useState<Kind>('invoice');
 const [tax,setTax]=useState<Record<number,string>>({});
 const [due,setDue]=useState('');
 const [deposit,setDeposit]=useState('');
 const [corrects,setCorrects]=useState('');
 const [attestation,setAttestation]=useState('');
 const [preview,setPreview]=useState<Preview|null>(null);
 const [issueUnconfirmed,setIssueUnconfirmed]=useState(false);
 const params={p_tenant:organizationId,p_bdf:reference};
 const query=useQuery({
  queryKey:['finance-issued-invoice-source',actorId,organizationId,reference],gcTime:0,staleTime:0,retry:false,
  queryFn:async({signal})=>{
   const result=await createClient().rpc('p6one_billing_invoice' as never,{...params,p_action:'read'} as never).abortSignal(signal);
   if(result.error)throw result.error;
   return readSource(result.data,reference);
  },
 });
 const request=useMutation({
  mutationFn:async({input,issue}:{input:Input;issue?:Preview})=>{
   const totals=issue?.totals;
   const result=await createClient().rpc('p6one_billing_invoice' as never,{
    ...params,...input,p_action:issue?'issue':'preview',
    ...(issue&&totals?{p_command:issue.commandId,p_expected_totals:[totals.netCents,totals.taxCents,totals.totalCents]}:{}),
   } as never);
   if(result.error)throw result.error;
   return readTotals(result.data);
  },
 });
 const source=query.data;
 const rates=source?.sourceLines.map(line=>basisPoints(tax[line.lineNumber]??''))??[];
 const depositRate=basisPoints(deposit);
 const credit=kind==='credit';
 const eligible=source?.canIssue&&attestation.trim()&&(credit?Boolean(corrects):
  Boolean(due)&&rates.length>0&&rates.every(rate=>rate!==null)
   &&(kind!=='deposit'||depositRate!==null&&depositRate>0&&depositRate<10000));
 function prepare() {
  if(!eligible||request.isPending)return;
  const input={p_kind:kind,p_tax:credit?null:rates as number[],p_due:credit?null:due,
   p_deposit_basis_points:kind==='deposit'?depositRate:null,p_corrects:credit?corrects:null,p_attestation:attestation.trim()};
  const commandId=crypto.randomUUID();
  request.mutate({input},{onSuccess:totals=>setPreview({input,totals,commandId})});
 }
 function issue() {
  if(!preview||request.isPending)return;
  request.mutate({input:preview.input,issue:preview},{
   onSuccess:()=>{setPreview(null);setIssueUnconfirmed(false);void query.refetch();},
   onError:error=>{
    const code=(error as {code?:string}).code;
    if(code&&['PT409','42501','22023'].includes(code)){setIssueUnconfirmed(false);void query.refetch();}
    else setIssueUnconfirmed(true);
   },
  });
 }
 const money=(amount:number,currency:string)=>formatBillingDraftCents(amount,currency,language);
 const summary=(totals:Totals,currency:string)=><P6PropertyGrid columns={2} items={[
  {label:copy.net,value:money(totals.netCents,currency)},{label:copy.tax,value:money(totals.taxCents,currency)},
  {label:copy.total,value:money(totals.totalCents,currency)},
 ]}/>;
 const readError=(query.error as {code?:string}|null)?.code;
 if(query.isPending||readError==='PGRST202'||readError==='42883')return null;
 if(!open&&!query.isError)return <P6Button type="button" onClick={()=>setOpen(true)}>{copy.show}</P6Button>;
 return <P6SectionCard title={copy.title}>
  {query.isPending?<p role="status">{copy.loading}</p>:query.isError||!source?<p role="status">{copy.unavailable}</p>:<>
   {source.documents.length===0?<p className="text-sm">{copy.empty}</p>:<ul className="space-y-3">
    {source.documents.map(doc=><li key={doc.reference}>
     <p className="text-sm font-semibold">{doc.reference} · {copy[doc.kind]} · {formatP6Date(doc.issuedAt,{locale:language==='FR'?'fr':'en'})}</p>
     {summary(doc,doc.currency)}
    </li>)}
   </ul>}
   {!source.canIssue?<p className="text-sm">{copy.readonly}</p>:<div className="space-y-3">
    <fieldset disabled={request.isPending||Boolean(preview)} className="grid gap-3 sm:grid-cols-2">
     <label>{copy.kind}<select className={goldenInputClassName} value={kind} onChange={event=>{
      if(invoiceKind(event.target.value))setKind(event.target.value);
     }}><option value="invoice">{copy.invoice}</option><option value="deposit">{copy.deposit}</option>
      <option value="credit">{copy.credit}</option></select></label>
     {credit?<label>{copy.corrects}<select className={goldenInputClassName} value={corrects} onChange={event=>setCorrects(event.target.value)}>
      <option value="">{copy.choose}</option>{source.documents.filter(doc=>doc.kind!=='credit').map(doc=>
       <option value={doc.reference} key={doc.reference}>{doc.reference}</option>)}
     </select></label>:<>
      <label>{copy.due}<input className={goldenInputClassName} type="date" value={due} onChange={event=>setDue(event.target.value)}/></label>
      {kind==='deposit'&&<label>{copy.depositRate}<input className={goldenInputClassName} inputMode="decimal" value={deposit}
       onChange={event=>setDeposit(event.target.value)}/></label>}
      {source.sourceLines.map(line=><label key={line.lineNumber}>{copy.line} {line.lineNumber} · {line.description} · {copy.rate}
       <input className={goldenInputClassName} inputMode="decimal" value={tax[line.lineNumber]??''}
        onChange={event=>setTax({...tax,[line.lineNumber]:event.target.value})}/></label>)}
     </>}
     <label className="sm:col-span-2">{credit?copy.creditReason:copy.fiscal}
      <textarea className={goldenInputClassName} value={attestation} maxLength={500}
       onChange={event=>setAttestation(event.target.value)}/>
     </label>
    </fieldset>
    {preview?<div className="space-y-3">
     {summary(preview.totals,source.currency)}
     <p className="text-sm">{copy.warning}</p>
     <div className="flex flex-wrap gap-2">
      <P6Button type="button" disabled={request.isPending} onClick={issue}>{copy.issue}</P6Button>
      <P6Button type="button" variant="secondary" disabled={request.isPending||issueUnconfirmed}
       onClick={()=>{request.reset();setPreview(null);}}>{copy.modify}</P6Button>
     </div>
    </div>:<P6Button type="button" disabled={!eligible||request.isPending} onClick={prepare}>{copy.preview}</P6Button>}
    {request.isError&&<p role="alert">{copy.failure}</p>}
   </div>}
  </>}
  <P6Button type="button" variant="secondary" disabled={query.isFetching} onClick={()=>void query.refetch()}>{copy.refresh}</P6Button>
 </P6SectionCard>;
}
