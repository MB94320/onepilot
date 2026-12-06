"use client";

import Link from 'next/link';
import {useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6CoverageNotice} from '@/components/p6/P6Primitives';
import {requestFinanceCollectionPaymentAuthority} from '@/lib/finance/authorization';
import {readFinanceCollectionDso} from '@/lib/finance/collectionDso';
import {createClient} from '@/lib/supabase/client';
import {FinanceBankEvidence} from './FinanceBankEvidence';

const copy = {
  fr: {
    dso:'Délai d’encaissement réalisé (DSO)', days:(days:string)=>days+' jours',
    waiting:'Vérification des encaissements attestés…', off:'Source des encaissements attestés indisponible.',
    empty:'Aucun encaissement daté et attesté dans ce périmètre.',
    incomplete:'Le cumul contient des encaissements sans allocation datée. Le délai ne peut pas être calculé.',
    mixed_currency:'Plusieurs devises sont présentes. Le délai pondéré ne peut pas être consolidé.',
    coverage:(known:number,total:number,receipts:number)=>`${known}/${total} périodes couvertes · ${receipts} versement(s) attesté(s)`,
    record:'Constater un encaissement attesté', amount:'Montant reçu', date:'Date réelle du versement',
    reference:'Référence de l’attestation bancaire approuvée', ged:'Ouvrir la bibliothèque GED',
    description:'Utilisez la référence de la pièce approuvée qui correspond à cette facture, cette date et ce montant.',
    submit:'Enregistrer le versement reçu', saved:'Versement confirmé. Audit', retry:'Relire la période',
    error:'Enregistrement non confirmé. Vérifiez la pièce et le périmètre, puis relisez la période avant de réessayer.',
  },
  en:{
    dso:'Realized collection delay (DSO)',days:(days:string)=>days+' days',
    waiting:'Checking attested collections…',off:'The attested collections source is unavailable.',
    empty:'No dated, attested receipts in this scope.',
    incomplete:'The recorded total includes receipts without dated allocations. The delay cannot be computed.',
    mixed_currency:'Multiple currencies are present. A combined weighted delay is unavailable.',
    coverage:(known:number,total:number,receipts:number)=>`${known}/${total} periods covered · ${receipts} attested receipt(s)`,
    record:'Record an attested receipt',amount:'Amount received',date:'Actual receipt date',
    reference:'Approved bank evidence reference',ged:'Open the document library',
    description:'Use the approved evidence reference that matches this invoice, date and amount.',
    submit:'Save the received amount',saved:'Receipt confirmed. Audit',retry:'Reload period',
    error:'The receipt was not confirmed. Check the evidence and scope, and reload the period before trying again.',
  },
} as const;

const client=createClient();
const dsoKey='finance-collection-dso';
const unavailable=(error:{code:string})=>error.code==='PGRST202'||error.code==='42883';
type Scope={tenant:string;actor:string;locale:'fr'|'en'};
type Period=Scope&{project:string;id:string};
type Readback={collected:number|null;updatedAt:string;allocations:{auditId:string}[]};

async function loadPeriod(scope:Period,signal?:AbortSignal):Promise<Readback|null>{
  const request=client.rpc('p6one_finance_collection_allocation' as never,{
    p_tenant:scope.tenant,p_project:scope.project,p_period:scope.id,p_action:'get',
  } as never);
  const {data,error}=await (signal?request.abortSignal(signal):request);
  if(error){
    if(unavailable(error))return null;
    throw error;
  }
  const body=data as unknown as Readback&{organizationId:string;projectId:string;periodId:string};
  if(body?.organizationId!==scope.tenant||body.projectId!==scope.project||body.periodId!==scope.id||
    typeof body.updatedAt!=='string'||!Number.isFinite(Date.parse(body.updatedAt))||
    (body.collected!==null&&typeof body.collected!=='number')||!Array.isArray(body.allocations))
    throw Error('FINANCE_COLLECTION_SCOPE_UNCONFIRMED');
  return body;
}

export function FinanceCollectionDso({scope,periodIds}:{scope:Scope;periodIds:readonly string[]}){
  const labels=copy[scope.locale];
  const ordered=[...new Set(periodIds)].sort();
  const query=useQuery({
    queryKey:[dsoKey,scope.actor,scope.tenant,ordered],enabled:ordered.length>0,retry:false,gcTime:0,
    queryFn:async({signal})=>{
      const responses:unknown[]=[];
      for(let offset=0;offset<ordered.length;offset+=1000){
        const {data,error}=await client.rpc('p6one_finance_collection_dso' as never,{
          p_tenant:scope.tenant,p_period_ids:ordered.slice(offset,offset+1000),
        } as never).abortSignal(signal);
        if(error)throw error;
        responses.push(data);
      }
      return readFinanceCollectionDso(scope.tenant,ordered,responses);
    },
  });
  const outcome=query.isSuccess&&!query.isFetching?query.data:null;
  return <P6CoverageNotice title={labels.dso} tone={outcome?.reason==='incomplete'?'warning':'info'}>
    {outcome?.days!==null&&outcome?.days!==undefined?
      <p className="font-semibold">{labels.days(new Intl.NumberFormat(scope.locale,{maximumFractionDigits:1}).format(outcome.days))}</p>:
      <p>{outcome&&outcome.reason!=='available'?labels[outcome.reason]:!ordered.length?labels.empty:query.isFetching?labels.waiting:labels.off}</p>}
    {outcome&&<p>{labels.coverage(outcome.coveredPeriods,outcome.totalPeriods,outcome.observedReceipts)}</p>}
  </P6CoverageNotice>;
}

export function FinanceCollectionEvidence({scope,reference,maximum,canRecord,onRecorded}:{
  scope:Period;reference:string;maximum:number;canRecord:boolean;onRecorded:()=>void;
}){
  const labels=copy[scope.locale];
  const cache=useQueryClient();
  const [open,setOpen]=useState(false);
  const [draft,setDraft]=useState({amount:'',date:'',reference:''});
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState(false);
  const [audit,setAudit]=useState<string|null>(null);
  const pending=useRef<{id:string;payload:string}|null>(null);
  const key=['finance-collection-evidence',scope.actor,scope.tenant,scope.project,scope.id] as const;
  const query=useQuery({queryKey:key,queryFn:({signal})=>loadPeriod(scope,signal),enabled:open,retry:false,gcTime:0});
  const current=query.isSuccess&&!query.isFetching?query.data:null;
  const parsedAmount=Number(draft.amount);
  const ready=canRecord&&current&&Number.isFinite(parsedAmount)&&parsedAmount>0&&parsedAmount<=maximum&&draft.date&&draft.reference.trim();

  async function submit(){
    if(!ready||!current||saving)return;
    setSaving(true);setError(false);setAudit(null);
    try {
      if(!await requestFinanceCollectionPaymentAuthority(scope.tenant))throw Error('FINANCE_COLLECTION_DENIED');
      const draftKey=JSON.stringify(draft);
      if(pending.current?.payload!==draftKey)pending.current={id:crypto.randomUUID(),payload:draftKey};
      const {data,error:failure}=await client.rpc('p6one_finance_collection_allocation' as never,{
        p_tenant:scope.tenant,p_project:scope.project,p_period:scope.id,p_action:'record',
        p_command:pending.current.id,p_expected_updated_at:current.updatedAt,p_amount:parsedAmount,
        p_booked_on:draft.date,p_statement_reference:draft.reference.trim(),
      } as never);
      if(failure)throw failure;
      const receipt=data as unknown as {periodId:string;auditId:string;collected:number};
      if(receipt?.periodId!==scope.id||!/^\d+$/.test(receipt.auditId))throw Error('FINANCE_COLLECTION_WRITE_UNCONFIRMED');
      const confirmed=await loadPeriod(scope);
      if(!confirmed||confirmed.collected!==receipt.collected||
        !confirmed.allocations.some(item=>item.auditId===receipt.auditId))throw Error('FINANCE_COLLECTION_WRITE_UNCONFIRMED');
      cache.setQueryData(key,confirmed);
      setAudit(receipt.auditId);
      setDraft({amount:'',date:'',reference:''});
      pending.current=null;
      void cache.invalidateQueries({queryKey:[dsoKey,scope.actor,scope.tenant]});
      onRecorded();
    }catch{setError(true);}
    finally{setSaving(false);}
  }

  return <details onToggle={event=>setOpen(event.currentTarget.open)} className="mx-5 mt-5 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-700">
    <summary className="cursor-pointer font-semibold">{labels.record}</summary>
    <div className="mt-3 space-y-3">
      {query.isFetching?<p role="status">{labels.waiting}</p>:!current?<p>{labels.off}</p>:<>
        <p>{reference} · {labels.description}</p>
        <Link prefetch={false} href={`/${encodeURIComponent(scope.tenant)}/documents/bibliotheque`} className="underline">{labels.ged}</Link>
        <form className="grid gap-3 sm:grid-cols-3" onSubmit={event=>{event.preventDefault();void submit();}}>
          {canRecord&&<><label className="grid gap-1">{labels.amount}<input className={goldenInputClassName} type="number" step="0.01" min="0.01"
            max={maximum} required disabled={saving} value={draft.amount} onChange={event=>setDraft({...draft,amount:event.target.value})}/></label>
          <label className="grid gap-1">{labels.date}<input className={goldenInputClassName} type="date" required disabled={saving}
            value={draft.date} onChange={event=>setDraft({...draft,date:event.target.value})}/></label></>}
          <label className="grid gap-1">{labels.reference}<input className={goldenInputClassName} required maxLength={120} disabled={saving}
            value={draft.reference} onChange={event=>setDraft({...draft,reference:event.target.value})}/></label>
          {canRecord&&<div className="sm:col-span-3"><P6Button type="submit" disabled={!ready||saving||error}>{labels.submit}</P6Button></div>}
        </form>
        <FinanceBankEvidence scope={scope} match={{amount:parsedAmount,date:draft.date,reference:draft.reference}} canDeposit={canRecord}/>
      </>}
      {audit&&<p role="status">{labels.saved} {audit}</p>}
      {error&&<div role="alert"><p>{labels.error}</p><P6Button type="button" disabled={saving}
        onClick={()=>void query.refetch().then(result=>{if(result.isSuccess&&result.data)setError(false);})}>{labels.retry}</P6Button></div>}
    </div>
  </details>;
}
