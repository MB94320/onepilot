'use client';

import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {P6Button,P6Drawer,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {formatBillingDraftCents} from '@/lib/finance/billingDraftPdf';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {createClient} from '@/lib/supabase/client';
import {FinanceIssuedInvoicePayment} from './FinanceIssuedInvoicePayment';

type Mode='billing'|'collections';
type Invoice={
 id:string;reference:string;bdfReference:string;kind:'invoice'|'deposit'|'credit';currency:string;
 issuedAt:string;dueOn:string|null;clientName:string;correctsReference:string|null;
 netCents:number;taxCents:number;totalCents:number;collectedCents:number;creditCents:number;
 outstandingCents:number|null;blReferences:string[];canDeposit?:boolean;canRecord?:boolean;
};
type Window={start:string|null;end:string|null};
const pageSize=25;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const invoiceReference=/^FAC-[1-9]\d{3}-\d{3,10}$/;
const deliveryReference=/^BL-[1-9]\d{3}-\d{3,10}$/;
const billingReference=/^BFA-[1-9]\d{3}-\d{3,10}$/;

function readPage(value:unknown,organizationId:string,mode:Mode){
 const page=value as {organizationId?:string;mode?:Mode;rows?:Invoice[];nextAfter?:string|null}|null;
 if(page?.organizationId!==organizationId||page.mode!==mode||!Array.isArray(page.rows)||page.rows.length>pageSize
  ||(page.nextAfter!==null&&(typeof page.nextAfter!=='string'||!uuid.test(page.nextAfter)||page.rows.at(-1)?.id!==page.nextAfter)))
  throw new Error('BILLING_INVOICE_REGISTER_INVALID');
 const ids=new Set<string>();
 for(const doc of page.rows){
  if(typeof doc.id!=='string'||!uuid.test(doc.id)||ids.has(doc.id)||typeof doc.reference!=='string'||!invoiceReference.test(doc.reference)
   ||typeof doc.bdfReference!=='string'||!billingReference.test(doc.bdfReference)||!['invoice','deposit','credit'].includes(doc.kind)
   ||typeof doc.currency!=='string'||!/^([A-Z]{3})$/.test(doc.currency)||typeof doc.clientName!=='string'
   ||typeof doc.issuedAt!=='string'||!Number.isFinite(Date.parse(doc.issuedAt))
   ||(doc.dueOn!==null&&(typeof doc.dueOn!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(doc.dueOn)))
   ||(doc.correctsReference!==null&&(typeof doc.correctsReference!=='string'||!invoiceReference.test(doc.correctsReference)))
   ||!Array.isArray(doc.blReferences)||doc.blReferences.length>200||doc.blReferences.some(value=>typeof value!=='string'||!deliveryReference.test(value))
   ||![doc.netCents,doc.taxCents,doc.totalCents,doc.collectedCents,doc.creditCents].every(Number.isSafeInteger)
   ||doc.netCents+doc.taxCents!==doc.totalCents
   ||(doc.kind==='credit'?doc.outstandingCents!==null||mode==='collections':
     !Number.isSafeInteger(doc.outstandingCents)||doc.outstandingCents!==Math.max(0,doc.totalCents+doc.creditCents-doc.collectedCents)))
   throw new Error('BILLING_INVOICE_REGISTER_INVALID');
  ids.add(doc.id);
 }
 return {rows:page.rows,nextAfter:page.nextAfter};
}

export function financeIssuedInvoiceWindow(month:string|undefined,year:string|undefined):Window{
 const exactMonth=month&&/^([1-9]\d{3})-(0[1-9]|1[0-2])$/.exec(month);
 if(exactMonth){
  const next=Number(exactMonth[2])+1;
  return {start:exactMonth[0]+'-01',end:next===13?(Number(exactMonth[1])+1)+'-01-01':
   exactMonth[1]+'-'+String(next).padStart(2,'0')+'-01'};
 }
 if(year&&/^[1-9]\d{3}$/.test(year))return {start:year+'-01-01',end:(Number(year)+1)+'-01-01'};
 return {start:null,end:null};
}

export function FinanceIssuedInvoiceRegister({organizationId,actorId,mode,language,projectId,window,referenceFilter,currencyFilter}:{
 organizationId:string;actorId:string;mode:Mode;language:'FR'|'EN';projectId?:string;window:Window;referenceFilter?:string;currencyFilter?:string;
}){
 const [history,setHistory]=useState<(string|null)[]>([null]);
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const after=history.at(-1)??null;
 const text=(fr:string,en:string)=>language==='EN'?en:fr;
 const billing=mode==='billing';
 const title=billing?text('Factures émises depuis un BdF','Invoices issued from billing requests'):
  text('Créances sur factures émises','Receivables from issued invoices');
 const requested=referenceFilter?.trim().toUpperCase();
 const officialReference=Boolean(requested&&invoiceReference.test(requested));
 const requestedCurrency=currencyFilter?.trim().toUpperCase();
 const refArg=officialReference?requested:null;
 const currencyArg=requestedCurrency&&/^[A-Z]{3}$/.test(requestedCurrency)?requestedCurrency:null;
 const request=useQuery({
  queryKey:['finance-official-invoice-register',actorId,organizationId,mode,projectId,window.start,window.end,after,refArg,currencyArg],
  enabled:!requested||officialReference,
  gcTime:0,staleTime:0,retry:false,
  queryFn:async({signal})=>{
   const result=await createClient().rpc('p6one_billing_invoice_register' as never,{p_tenant:organizationId,p_mode:mode,
    p_project:projectId||null,p_after:after,p_start:window.start,p_end:window.end,p_limit:pageSize,
    p_reference:refArg,p_currency:currencyArg} as never).abortSignal(signal);
   if(result.error)throw result.error;
   return readPage(result.data,organizationId,mode);
  },
 });
 const fault=(request.error as {code?:string}|null)?.code;
 if(fault==='PGRST202'||fault==='42883'||(requested&&!officialReference))return null;
 const data=request.data;
 const rows=data?.rows??[];
 const selected=rows.find(row=>row.id===selectedId);
 const date=(value:string|null)=>formatP6Date(value??undefined,{locale:language==='FR'?'fr':'en',fallback:'—'});
 const money=(value:number|null,currency:string)=>value===null?'—':formatBillingDraftCents(value,currency,language);
 const kinds={invoice:text('Facture','Invoice'),deposit:text('Acompte','Deposit'),credit:text('Avoir','Credit note')};
 const page=(cursor:string)=>{setSelectedId(null);setHistory(current=>[...current,cursor]);};
 const previous=()=>{setSelectedId(null);setHistory(current=>current.slice(0,-1));};
 const allowed=!request.isFetching&&!request.isError&&rows.length>0;
 async function authorizeRestitution() {
  const verified=await request.refetch();
  if(verified.isError||JSON.stringify(verified.data?.rows)!==JSON.stringify(rows))
   throw new Error(text('Le registre ou vos droits ont changé.','The register or your permissions have changed.'));
 }
 return <div className="space-y-3">
  <P6ExportPolicyProvider value={{allowed,authorize:authorizeRestitution,copy:{allowed,authorize:authorizeRestitution}}}>
  <P6DataTable label={title} contextKey={'finance-official-invoice-'+mode} rows={rows} pageSize={pageSize}
   loading={request.isPending} initialDensity="compact"
   error={request.isError?text('Lecture des documents émis indisponible ou à accès restreint.',
    'Issued documents are unavailable or restricted.'):undefined} onRetry={()=>void request.refetch()}
   emptyTitle={text('Aucune pièce émise visible','No visible issued documents')}
   emptyDescription={text('Vérifiez les dates et le projet sélectionné.','Check the dates and the selected project.')}
   legend={text('Les montants proviennent des documents émis, de leurs avoirs et du journal des encaissements.',
    'Amounts come from issued documents, their credit notes and the collections ledger.')}
   canCopy={allowed} canExport={allowed}
   actions={row=><P6Button type="button" onClick={()=>setSelectedId(row.id)}>{text('Voir','View')}</P6Button>}
   columns={[
    {key:'reference',label:text('N° de document','Document no.'),value:row=>row.reference},
    {key:'kind',label:text('Type','Type'),value:row=>kinds[row.kind]},
    {key:'bdf',label:text('N° BdF','Billing request no.'),value:row=>row.bdfReference},
    {key:'bl',label:text('BL associés','Related delivery notes'),value:row=>row.blReferences.join(' · ')},
    {key:'client',label:text('Client','Customer'),value:row=>row.clientName},
    {key:'currency',label:text('Devise','Currency'),value:row=>row.currency},
    {key:'issued',label:text('Date d’émission','Issue date'),value:row=>row.issuedAt,render:row=>date(row.issuedAt)},
    {key:'due',label:text('Échéance','Due date'),value:row=>row.dueOn,render:row=>date(row.dueOn)},
    ...(billing?[
     {key:'net',label:text('HT','Excl. tax'),value:(row:Invoice)=>row.netCents,displayValue:(row:Invoice)=>money(row.netCents,row.currency),render:(row:Invoice)=>money(row.netCents,row.currency)},
     {key:'tax',label:text('TVA','VAT'),value:(row:Invoice)=>row.taxCents,displayValue:(row:Invoice)=>money(row.taxCents,row.currency),render:(row:Invoice)=>money(row.taxCents,row.currency)},
    ]:[]),
    {key:'gross',label:text('TTC','Incl. tax'),value:row=>row.totalCents,displayValue:row=>money(row.totalCents,row.currency),render:row=>money(row.totalCents,row.currency)},
    {key:'collected',label:text('Encaissé','Collected'),value:row=>row.collectedCents,displayValue:row=>money(row.collectedCents,row.currency),render:row=>money(row.collectedCents,row.currency)},
    {key:'outstanding',label:text('Reste à encaisser','Outstanding'),value:row=>row.outstandingCents,displayValue:row=>money(row.outstandingCents,row.currency),render:row=>money(row.outstandingCents,row.currency)},
   ]}/>
  </P6ExportPolicyProvider>
  {(history.length>1||data?.nextAfter)&&<nav aria-label={text('Pages des factures','Invoice pages')} className="flex items-center justify-end gap-3">
   <P6Button type="button" disabled={history.length<=1||request.isFetching} onClick={previous}>{text('Précédente','Previous')}</P6Button>
   <span role="status">{text('Page','Page')} {history.length}</span>
   <P6Button type="button" disabled={!data?.nextAfter||request.isFetching} onClick={()=>{if(data?.nextAfter)page(data.nextAfter);}}>
    {text('Suivante','Next')}</P6Button>
  </nav>}
  {selected&&<P6Drawer title={selected.reference} subtitle={kinds[selected.kind]} onClose={()=>setSelectedId(null)} size="large">
   <div className="space-y-5 p-5">
    <P6PropertyGrid columns={2} items={[
     {label:text('Client','Customer'),value:selected.clientName},
     {label:text('N° BdF','Billing request no.'),value:selected.bdfReference},
     {label:text('BL associés','Related delivery notes'),value:selected.blReferences.join(' · ')},
     {label:text('Référence corrigée','Corrected reference'),value:selected.correctsReference??'—'},
     {label:text('Montant HT','Amount excl. tax'),value:money(selected.netCents,selected.currency)},
     {label:text('TVA','VAT'),value:money(selected.taxCents,selected.currency)},
     {label:text('Montant TTC','Amount incl. tax'),value:money(selected.totalCents,selected.currency)},
     {label:text('Avoirs','Credit notes'),value:money(selected.creditCents,selected.currency)},
     {label:text('Encaissé','Collected'),value:money(selected.collectedCents,selected.currency)},
     {label:text('Reste à encaisser','Outstanding'),value:money(selected.outstandingCents,selected.currency)},
    ]}/>
    {!billing&&selected.outstandingCents!==null&&selected.outstandingCents>0&&typeof selected.canRecord==='boolean'&&
     <FinanceIssuedInvoicePayment key={selected.id} organizationId={organizationId} invoiceId={selected.id}
      reference={selected.reference} currency={selected.currency} outstanding={selected.outstandingCents}
      language={language} canDeposit={selected.canDeposit===true} canRecord={selected.canRecord} onRecorded={()=>void request.refetch()}/>}
   </div>
  </P6Drawer>}
 </div>;
}
