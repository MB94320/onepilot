'use client';

import {useState} from 'react';
import {useMutation,useQuery} from '@tanstack/react-query';
import {P6Button,P6CoverageNotice} from '@/components/p6/P6Primitives';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {formatP6Currency,formatP6Date} from '@/lib/p6-ui/formatters';

const copy={
 FR:{title:'Historique des budgets approuvés',prompt:'Sélectionnez un projet pour consulter ses budgets approuvés.',
  version:'Version',effective:'Date de référence',approval:'Approbation',budget:'Budget approuvé',
  loading:'Lecture des budgets approuvés…',denied:'Vous ne pouvez pas consulter cet historique sur ce périmètre.',
  error:'Historique des budgets indisponible.',empty:'Aucun budget approuvé visible pour ce projet.',
  draft:'Budget en attente d’approbation',start:'Préparer un budget',update:'Enregistrer la révision',approve:'Approuver cette version',
  amount:'Montant du budget',amountRequired:'Saisissez un montant et une date valides.',
  conflict:'La version du budget a changé. Vérifiez la dernière version avant de reprendre.',badDate:'La date précède un budget déjà approuvé.',
  draftSaved:'Brouillon enregistré',approved:'Budget approuvé',audit:'Audit',
  truncated:'Les 100 dernières versions sont affichées. L’historique est partiel.'},
 EN:{title:'Approved budget history',prompt:'Select a project to see its approved budgets.',
  version:'Version',effective:'Baseline date',approval:'Approval',budget:'Approved budget',
  loading:'Loading approved budgets…',denied:'You cannot read budget history in this scope.',
  error:'Budget history is unavailable.',empty:'No approved budget is visible for this project.',
  draft:'Budget awaiting approval',start:'Prepare a budget',update:'Save the revision',approve:'Approve this version',
  amount:'Budget amount',amountRequired:'Enter a valid amount and date.',
  conflict:'The budget version has changed. Check the latest version before continuing.',badDate:'The date is earlier than an approved budget.',
  draftSaved:'Draft saved',approved:'Budget approved',audit:'Audit',
  truncated:'The latest 100 versions are displayed. The history is partial.'},
} as const;

type BudgetDraft={version:number;revision:number;effectiveOn:string;budget:number;canEdit:boolean;canApprove:boolean};
type BudgetCommand={action:'prepare';version:number;revision:number;effectiveOn:string;budget:string}|{action:'approve';version:number;revision:number};
type BudgetReceipt={projectId:string;version:number;status:'draft'|'approved';auditId:string};
type BudgetHistory={
 organizationId:string;projectId:string;currency:string|null;truncated:boolean;
 latestVersion:number;canPrepare:boolean;draft:BudgetDraft|null;
 versions:{id:string;version:number;effectiveOn:string;approvedAt:string;budget:number|null}[];
};

export function FinanceBudgetHistory({organizationId,projectId,actorId,language}:{
 organizationId:string;projectId?:string;actorId:string;language:'FR'|'EN';
}){
 const [open,setOpen]=useState(false);
 const labels=copy[language],locale=language==='EN'?'en':'fr';
 const history=useQuery({queryKey:['finance-budget-history',organizationId,projectId,actorId],enabled:open&&Boolean(projectId),
  gcTime:0,retry:false,refetchOnWindowFocus:false,
  queryFn:async({signal})=>{
   const query=new URLSearchParams({project:projectId??''});
   const response=await fetch('/api/organizations/'+encodeURIComponent(organizationId)+'/finance/budget-history?'+query,{cache:'no-store',signal});
   if(!response.ok)throw Error(response.status===401||response.status===403?labels.denied:labels.error);
   const payload=await response.json() as BudgetHistory;
   if(payload.organizationId!==organizationId||payload.projectId!==projectId||!Array.isArray(payload.versions))throw Error(labels.error);
   return payload;
  }});
 const mutation=useMutation({
  mutationFn:async(command:BudgetCommand)=>{
   const response=await fetch('/api/organizations/'+encodeURIComponent(organizationId)+'/finance/budget-history',{
    method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({project:projectId,...command}),
   });
   const result=await response.json() as Partial<BudgetReceipt>&{error?:string};
   if(!response.ok)throw Error(response.status===409?labels.conflict:response.status===403?labels.denied:
    result.error==='FINANCE_BASELINE_DATE_BEFORE_APPROVAL'?labels.badDate:response.status===400?labels.amountRequired:labels.error);
   if(result.projectId!==projectId||!result.auditId)throw Error(labels.error);
   return result as BudgetReceipt;
  },
  onSuccess:async()=>{await history.refetch();},
  onError:async(error)=>{if(error.message===labels.conflict)await history.refetch();},
 });
 return <details className="rounded-xl border border-slate-200 px-3 py-2 text-[13px] dark:border-slate-700"
  onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary className="cursor-pointer font-semibold">{labels.title}</summary>
  <div className="mt-2">
   {!projectId?<p>{labels.prompt}</p>:history.isError?<P6CoverageNotice title={labels.title} tone="warning">{history.error.message}</P6CoverageNotice>:
    history.isFetching?<p role="status">{labels.loading}</p>:
    history.data?.versions.length?<div className="overflow-x-auto">
     {history.data.truncated&&<p role="status">{labels.truncated}</p>}
     <table className="w-full">
      <caption className="sr-only">{labels.title}</caption>
      <thead><tr className="border-b border-slate-200 dark:border-slate-700">
       {[labels.version,labels.effective,labels.approval,labels.budget].map(label=><th key={label} scope="col" className="px-2 py-1 text-left">{label}</th>)}
      </tr></thead>
      <tbody>{history.data.versions.map(row=><tr key={row.id} className="border-b border-slate-200 last:border-0 dark:border-slate-700">
       <td className="px-2 py-1">{row.version}</td>
       <td className="px-2 py-1">{formatP6Date(row.effectiveOn,{locale})}</td>
       <td className="px-2 py-1">{formatP6Date(row.approvedAt,{locale})}</td>
       <td className="px-2 py-1 tabular-nums">{history.data.currency
        ?formatP6Currency(row.budget,{locale,currency:history.data.currency,precision:2,fallback:'—'}):'—'}</td>
      </tr>)}</tbody>
     </table>
    </div>:history.isSuccess?<p>{labels.empty}</p>:null}
   {history.data&&!history.isFetching&&!history.isError&&<>
    {history.data.draft&&<div className="my-2 rounded-lg border border-slate-200 p-2 dark:border-slate-700">
     <p className="font-semibold">{labels.draft} · {labels.version} {history.data.draft.version}</p>
     <p>{formatP6Date(history.data.draft.effectiveOn,{locale})} · {history.data.currency
      ?formatP6Currency(history.data.draft.budget,{locale,currency:history.data.currency,precision:2}):'—'}</p>
     {history.data.draft.canApprove&&<P6Button disabled={mutation.isPending} onClick={()=>{
      const draft=history.data?.draft;if(draft)mutation.mutate({action:"approve",version:draft.version,revision:draft.revision});
     }}>{labels.approve}</P6Button>}
    </div>}
    {(history.data.canPrepare||history.data.draft?.canEdit)&&history.data.currency&&<BudgetFields
     key={history.data.latestVersion+':'+(history.data.draft?.revision??0)} labels={labels} currency={history.data.currency}
     draft={history.data.draft} latestVersion={history.data.latestVersion} busy={mutation.isPending} submit={mutation.mutate}/>}
   </>}
   {mutation.isError&&<P6CoverageNotice title={labels.title} tone="warning">{mutation.error.message}</P6CoverageNotice>}
   {mutation.data&&<p role="status">{mutation.data.status==="approved"?labels.approved:labels.draftSaved} · {labels.version} {mutation.data.version} · {labels.audit} {mutation.data.auditId}</p>}
  </div>
 </details>;
}

function BudgetFields({labels,currency,draft,latestVersion,busy,submit}:{
 labels:typeof copy[keyof typeof copy];currency:string;draft:BudgetDraft|null;latestVersion:number;busy:boolean;submit:(value:BudgetCommand)=>void;
}){
 const [effectiveOn,setEffectiveOn]=useState(draft?.effectiveOn??'');
 const [amount,setAmount]=useState(draft?String(draft.budget):'');
 return <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={event=>{
  event.preventDefault();
  submit({action:'prepare',version:latestVersion,revision:draft?.revision??0,effectiveOn,budget:amount});
 }}>
  <label className="grid gap-1">{labels.effective}
   <P6DateInput required aria-label={labels.effective} value={effectiveOn} onValueChange={setEffectiveOn} disabled={busy}/>
  </label>
  <label className="grid gap-1">{labels.amount} ({currency})
   <input required inputMode="decimal" maxLength={16} className={goldenInputClassName} disabled={busy}
    value={amount} onChange={event=>setAmount(event.target.value)}/>
  </label>
  <P6Button type="submit" disabled={busy||!effectiveOn||!amount.trim()}>{draft?labels.update:labels.start}</P6Button>
 </form>;
}
