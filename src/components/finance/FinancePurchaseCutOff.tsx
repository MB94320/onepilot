'use client';
import {useState} from 'react';
import {useMutation,useQuery} from '@tanstack/react-query';
import Link from 'next/link';
import {P6Button,P6CoverageNotice} from '@/components/p6/P6Primitives';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {documentInternalShareHref} from '@/lib/business/documentSharing';
import {formatBillingDraftCents} from '@/lib/finance/billingDraftPdf';
import {closureJournalWriteArgs,closureSourceArgs,confirmClosureJournalWrite,readVerifiedClosureSource,
 type JournalScope,type JournalWrite,type PurchaseCutoffKind} from '@/lib/finance/closureJournalCommands';
import {createClient} from '@/lib/supabase/client';
import {FinanceSourceEvidence} from './FinanceSourceEvidence';

type Evidence={kind:'receipt'|'invoice'|'credit';reference:string;date:string;minorUnits:number;documentId:string;versionId:string};
type PurchaseLine={id:string;kind:PurchaseCutoffKind;reference:string;lineNumber:number;currency:string;signedMinorUnits:number;
 documentId:string;versionId:string;projectCode:string;supplierName:string;attested:boolean;posted:boolean;canAttest:boolean;canOpenEvidence?:boolean;
 source:{coveredThrough:string;serviceStart:string;serviceEnd:string;evidence:Evidence[];}};
type AuthorReference={documentId:string;versionId:string;reference:string;date:string;category:string};
type PurchaseIntake={canPrepare:boolean;locked?:boolean;lines:PurchaseLine[];authorReferences?:AuthorReference[]};
type Operation={action:'prepare';file:File}|{action:'attest';row:PurchaseLine}|{action:'post';row:PurchaseLine};
const labels={
 FR:{title:'Achats · FNP et CCA',empty:'Aucun extrait achats avec preuves GED accessibles pour ce mois.',
  import:'Extrait achats JSON',prepare:'Importer la ligne',pending:'À attester',attested:'Attestée',posted:'Au journal',manifest:'Extrait source',
  covered:'Couverture jusqu’au',service:'Période de prestation',attest:'Attester les pièces et la couverture',post:'Enregistrer au journal',
  references:'Références des pièces approuvées',documentId:'Document',versionId:'Version GED',
  justification:'Justification de l’écriture',receipt:'Réception',invoice:'Facture fournisseur',credit:'Avoir fournisseur',
  failed:'La ligne n’a pas pu être confirmée. Vérifiez le périmètre, les pièces, la couverture et l’état du journal.',
  unconfirmed:'Écriture reçue. Rechargez le journal pour vérifier son état.',many:'Plus de 100 lignes accessibles pour ce mois.',
  info:'Importer une ligne d’extrait avec la période de prestation, la devise, les montants HT en unités mineures et les références GED exactes.'},
 EN:{title:'Purchases · accrued and prepaid expenses',empty:'No purchase extract with accessible document evidence for this month.',
  import:'Purchase extract JSON',prepare:'Import line',pending:'Awaiting attestation',attested:'Attested',posted:'Posted',manifest:'Source extract',
  covered:'Covered through',service:'Service period',attest:'Attest evidence and coverage',post:'Post to the journal',
  references:'Approved evidence references',documentId:'Document',versionId:'GED version',
  justification:'Reason for the journal entry',receipt:'Receipt',invoice:'Supplier invoice',credit:'Supplier credit note',
  failed:'The line could not be confirmed. Check scope, supporting documents, coverage and journal state.',
  unconfirmed:'Entry received. Reload the journal to confirm its state.',many:'More than 100 lines are accessible for this month.',
  info:'Import an extract line with its service period, currency, net amounts in minor units and exact document references.'},
} as const;

export function FinancePurchaseCutOff({scope,actorId,revision,canValidate,locked,language,onReadback}:{
 scope:JournalScope;actorId:string;revision:number;canValidate:boolean;locked:boolean;language:keyof typeof labels;
 onReadback:(minimumRevision:number,auditId:string)=>Promise<boolean>;
}){
 const copy=labels[language],tenant=useP6Tenant();
 const reference=tenant.active?.id===scope.organizationId?tenant.active.slug??scope.organizationId:scope.organizationId;
 const [open,setOpen]=useState(false),[file,setFile]=useState<File|null>(null);
 const [justification,setJustification]=useState('');
 const [awaiting,setAwaiting]=useState<{rowId:string;write:JournalWrite}|null>(null);
 const [unconfirmed,setUnconfirmed]=useState(false);
 const args={p_tenant:scope.organizationId,p_month:scope.month};
 async function intake(action:'list'|'prepare'|'attest',input:unknown=null,id:string|null=null,signal?:AbortSignal){
  const request=createClient().rpc('p6one_finance_purchase_cutoff' as never,{...args,p_action:action,p_input:input,p_id:id} as never);
  const {data,error}=await (signal?request.abortSignal(signal):request);
  if(error)throw Error(error.code);
  return data;
 }
 const source=useQuery({queryKey:['finance-purchase-cutoff',actorId,scope],enabled:open,retry:false,gcTime:0,
  queryFn:async({signal})=>{
   const value=await intake('list',null,null,signal) as PurchaseIntake|null;
   if(!value||typeof value.canPrepare!=='boolean'||!Array.isArray(value.lines))throw Error('FINANCE_PURCHASE_UNAVAILABLE');
   return value;
  }});
 const operation=useMutation({retry:false,mutationFn:async(working:Operation)=>{
  if(working.action==='prepare'){
   if(working.file.size>33000)throw Error('FINANCE_PURCHASE_INVALID');
   const json:unknown=JSON.parse(await working.file.text());
   await intake('prepare',json);
   setFile(null);
   return;
  }
  if(working.action==='attest'){await intake('attest',null,working.row.id);return;}
  const db=createClient();
  let write=awaiting?.rowId===working.row.id?awaiting.write:null;
  if(!write){
   if(awaiting)throw Error('FINANCE_PURCHASE_RETRY_REQUIRED');
   const selection={...scope,kind:working.row.kind,reference:working.row.reference,lineNumber:working.row.lineNumber};
   const verified=await db.rpc('p6one_finance_closure_journal' as never,closureSourceArgs(selection) as never);
   if(verified.error)throw Error(verified.error.code);
   const attested=readVerifiedClosureSource(verified.data,selection);
   write={action:'post',scope,commandId:crypto.randomUUID(),revision,source:attested,amount:attested.maximumMinorUnits,justification};
   setAwaiting({rowId:working.row.id,write});
  }
  const posted=await db.rpc('p6one_finance_closure_journal' as never,closureJournalWriteArgs(write) as never);
  if(posted.error){
   if(['42501','22023','PT409','PT404'].includes(posted.error.code))setAwaiting(null);
   throw Error(posted.error.code);
  }
  const receipt=confirmClosureJournalWrite(posted.data,write);
  setAwaiting(null);
  setJustification('');
  setUnconfirmed(!await onReadback(receipt.revision,receipt.auditId).catch(()=>false));
 },onSuccess:()=>void source.refetch()});
 const lines=source.data?.lines??[];
 const monthLocked=locked||source.data?.locked===true;
 return <details onToggle={event=>setOpen(event.currentTarget.open)} className="space-y-2 rounded-lg border p-3 text-sm dark:border-slate-700">
  <summary className="cursor-pointer font-semibold">{copy.title}</summary>
  {source.error&&<P6CoverageNotice title={copy.title} tone="warning">{copy.failed}</P6CoverageNotice>}
  {source.data&&(!lines.length?<p>{copy.empty}</p>:lines.length>100?<p>{copy.many}</p>:null)}
  {open&&source.data&&<FinanceSourceEvidence key={actorId+':'+scope.organizationId+':'+scope.month} tenant={scope.organizationId}
   actor={actorId} period={scope.month} language={language} kind="purchase"/>}
  {!!source.data?.authorReferences?.length&&<details className="space-y-2 rounded border p-2 dark:border-slate-700">
   <summary className="cursor-pointer font-semibold">{copy.references}</summary>
   <ul className="space-y-2">{source.data.authorReferences.map(item=><li key={item.versionId} className="break-all">
    <p>{item.reference} · {item.date}</p>
    <p>{copy.documentId} <code>{item.documentId}</code> · {copy.versionId} <code>{item.versionId}</code></p>
   </li>)}</ul>
  </details>}
  {source.data?.canPrepare&&!monthLocked&&<div className="flex flex-wrap items-end gap-2">
   <label>{copy.import}<input className="block" type="file" accept=".json,application/json" disabled={operation.isPending}
    onChange={event=>setFile(event.target.files?.[0]??null)}/></label>
   <P6Button disabled={!file||operation.isPending} onClick={()=>file&&operation.mutate({action:'prepare',file})}>{copy.prepare}</P6Button>
   <p className="basis-full">{copy.info}</p>
  </div>}
  {canValidate&&!monthLocked&&lines.some(line=>line.attested&&!line.posted)&&<label className="block">
   {copy.justification}<input className="block w-full rounded border px-2 py-1 dark:bg-slate-900" maxLength={1000} value={justification}
     disabled={operation.isPending||!!awaiting} onChange={event=>setJustification(event.target.value)} />
  </label>}
  {lines.slice(0,100).map(row=><details key={row.id} className="space-y-2 rounded border p-2 dark:border-slate-700">
   <summary className="cursor-pointer">{row.kind} · {row.reference} / {row.lineNumber} · {formatBillingDraftCents(row.signedMinorUnits,row.currency,language)} · {row.posted?copy.posted:row.attested?copy.attested:copy.pending}</summary>
   <p>{row.projectCode} · {row.supplierName}</p>
   <p>{copy.service} {row.source.serviceStart} – {row.source.serviceEnd} · {copy.covered} {row.source.coveredThrough}</p>
   {row.canOpenEvidence!==false?<Link href={documentInternalShareHref(reference,row.documentId,row.versionId)} prefetch={false} className="underline">{copy.manifest}</Link>
    :<p>{copy.manifest} · {row.reference}</p>}
   <ul className="space-y-1">
    {row.source.evidence.map(item=><li key={item.kind+':'+item.reference}>
     {row.canOpenEvidence!==false?<Link href={documentInternalShareHref(reference,item.documentId,item.versionId)} prefetch={false} className="underline">
      {copy[item.kind]} · {item.reference}
     </Link>:<span>{copy[item.kind]} · {item.reference}</span>}{' · '}{item.date}{' · '}{formatBillingDraftCents(item.minorUnits,row.currency,language)}
    </li>)}
   </ul>
   {row.canAttest&&!monthLocked&&<P6Button disabled={operation.isPending} onClick={()=>operation.mutate({action:'attest',row})}>{copy.attest}</P6Button>}
   {row.attested&&!row.posted&&canValidate&&!monthLocked&&<P6Button disabled={operation.isPending||
      (awaiting?awaiting.rowId!==row.id:!justification.trim())}
    onClick={()=>operation.mutate({action:'post',row})}>{copy.post}</P6Button>}
  </details>)}
  {operation.error&&<P6CoverageNotice title={copy.title} tone="warning">{copy.failed}</P6CoverageNotice>}
  {unconfirmed&&<p role="status">{copy.unconfirmed}</p>}
 </details>;
}
