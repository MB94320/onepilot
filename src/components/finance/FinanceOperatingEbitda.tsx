'use client';
import {useState} from 'react';
import {useMutation,useQuery} from '@tanstack/react-query';
import Link from 'next/link';
import {P6Button,P6CoverageNotice} from '@/components/p6/P6Primitives';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {documentInternalShareHref} from '@/lib/business/documentSharing';
import {formatBillingDraftCents} from '@/lib/finance/billingDraftPdf';
import {useAuth} from '@/lib/AuthContext';
import {createClient} from '@/lib/supabase/client';
import {FinanceSourceEvidence} from './FinanceSourceEvidence';

const labels={
 FR:{title:'EBITDA de l’organisation',monthly:'Mois arrêté',ytd:'Cumul annuel',missing:'Non calculable',cover:'Mois attestés',
  source:'Extrait GED et régularisations du journal rapprochées pour cette révision.',proof:'Ouvrir l’extrait GED',
  note:'Les amortissements et dépréciations sont identifiés et exclus. Les montants ne sont pas convertis.',
  incomplete:'Un extrait d’exploitation attesté et rapproché manque pour une ou plusieurs périodes.',
  noCurrency:'Aucune devise de reporting approuvée ne couvre cet arrêté.',
  mixed:'Le cumul exige une devise homogène et un montant total représentable.',
  organization:'L’EBITDA organisationnel est disponible sur le périmètre complet de l’organisation.',
  import:'Extrait d’exploitation JSON',prepare:'Préparer l’extrait',attest:'Attester la révision',
  draft:'Extrait en attente d’attestation indépendante',error:'Le relevé n’a pas pu être enregistré.',
  loading:'Lecture de l’arrêté…',readError:'L’arrêté EBITDA est temporairement illisible. Relancez la lecture pour vérifier les montants.',
  retryRead:'Relire l’arrêté',readDenied:'Votre accès ne permet pas de consulter cet arrêté EBITDA.',
  writeDenied:'La modification a été refusée. Vérifiez vos droits et l’état de l’arrêté.',
  invalid:'Vérifiez la période, la devise et la version GED. Les lignes doivent couvrir les produits, les charges et les exclusions.',
  conflict:'Le rapprochement ou la révision a changé. Rechargez les données avant de reprendre.',
  help:'L’extrait indique le CA et les charges hors régularisations, amortissements et dépréciations. Les régularisations séparées doivent correspondre au journal.',
  categories:{operatingRevenue:'Produits d’exploitation',directOperatingCharges:'Charges directes',overheads:'Charges de structure',
   depreciation:'Amortissements corporels',amortization:'Amortissements incorporels',impairments:'Dépréciations'}},
 EN:{title:'Organisation EBITDA',monthly:'Closing month',ytd:'Year to date',missing:'Not computable',cover:'Attested months',
  source:'Document extract and reconciled journal adjustments for this revision.',proof:'Open document extract',
  note:'Depreciation, amortisation and impairments are identified and excluded. Amounts are not converted.',
  incomplete:'One or more periods lack an attested, reconciled operating statement.',
  noCurrency:'No approved reporting currency covers this closing date.',
  mixed:'The year-to-date total requires one currency and a representable total amount.',
  organization:'Organisation EBITDA is available for the full organisation scope.',
  import:'Operating statement JSON',prepare:'Prepare statement',attest:'Attest revision',
  draft:'Statement awaiting independent attestation',error:'The statement could not be saved.',
  loading:'Loading the closing statement…',readError:'The EBITDA statement is temporarily unavailable. Reload it to check the amounts.',
  retryRead:'Reload statement',readDenied:'You do not have access to view this EBITDA statement.',
  writeDenied:'The change was refused. Check your permissions and the statement status.',
  invalid:'Check the month, currency and document version. Lines must cover revenue, operating expenses and exclusions.',
  conflict:'The reconciliation or revision changed. Reload the data before continuing.',
  help:'The statement shows revenue and expenses before journal adjustments, depreciation, amortisation and impairments. Separate adjustments must match the journal.',
  categories:{operatingRevenue:'Operating revenue',directOperatingCharges:'Direct costs',overheads:'Overheads',
   depreciation:'Tangible asset depreciation',amortization:'Intangible asset amortisation',impairments:'Impairments'}},
} as const;

type Language=keyof typeof labels;
type OperatingLine={category:keyof typeof labels.FR.categories;sourceLine:string;amountMinor:number};
type Proof={documentId:string;versionId:string;currency:string};
type OperatingStatement={
 reportingCurrency:string|null;currentRevision:number;canPrepare:boolean;
 monthly:(Proof&{revision:number;minorUnits:number})|null;
 ytd:{expected:number;covered:number;minorUnits:number|null;currency:string|null};
 draft:{revision:number;canAttest:boolean;snapshot:Proof&{lines:OperatingLine[];adjustments:Record<'FAE'|'PCA'|'FNP'|'CCA',number>}}|null;
};
type Operation={action:'prepare';file:File;revision:number}|{action:'attest';revision:number};

export function FinanceOperatingEbitda({reference,language,organizationScope}:{reference:string|null;language:Language;organizationScope:boolean}){
 const {active}=useP6Tenant(),{rawUser}=useAuth();
 const tenant=active?.id,slug=active?.slug??tenant,actor=rawUser?.id,copy=labels[language];
 const [file,setFile]=useState<File|null>(null);
 async function request(action:'get'|'prepare'|'attest',revision:number|null=null,snapshot:unknown=null,signal?:AbortSignal){
  const rpc=createClient().rpc('p6one_finance_operating_statement' as never,{p_tenant:tenant,p_month:reference+'-01',
   p_action:action,p_revision:revision,p_snapshot:snapshot} as never);
  const {data,error}=await (signal?rpc.abortSignal(signal):rpc);
  if(error)throw Error(error.code);
  return data;
 }
 const source=useQuery({queryKey:['finance-ebitda',actor,tenant,reference],enabled:Boolean(actor&&tenant&&reference&&organizationScope),
  queryFn:async({signal})=>{
   const value=await request('get',null,null,signal) as OperatingStatement|null;
   if(!value||typeof value.canPrepare!=='boolean'||!Number.isInteger(value.ytd?.expected)||!Number.isInteger(value.currentRevision))
    throw Error('FINANCE_EBITDA_RESPONSE');
   return value;
  },retry:false,gcTime:0,refetchOnWindowFocus:false});
 const command=useMutation({retry:false,mutationFn:async(selected:Operation)=>{
  if(selected.action==='attest')return request('attest',selected.revision);
  if(selected.file.size>8192)throw Error('22023');
  let data:unknown;
  try{data=JSON.parse(await selected.file.text());}catch{throw Error('22023');}
  const receipt=await request('prepare',selected.revision,data);
  setFile(null);
  return receipt;
 },onSuccess:()=>source.refetch()});
 if(!organizationScope||!reference||!slug){
  return <P6CoverageNotice tone="info" title={copy.title}>{organizationScope?copy.incomplete:copy.organization}</P6CoverageNotice>;
 }
 if(source.isError){
  const denied=source.error.message==='42501';
  return <P6CoverageNotice tone="warning" title={copy.title} action={denied?undefined:
   <P6Button disabled={source.isFetching} onClick={()=>void source.refetch()}>{copy.retryRead}</P6Button>}>
    {denied?copy.readDenied:copy.readError}
   </P6CoverageNotice>;
 }
 if(source.isPending){
  return <P6CoverageNotice title={copy.title}><span role="status">{copy.loading}</span></P6CoverageNotice>;
 }
 const value=source.data;
 const money=(minor:number|null|undefined,currency:string|null|undefined)=>
  minor===null||minor===undefined||!currency?copy.missing:formatBillingDraftCents(minor,currency,language);
 const proof=(input:Proof)=>documentInternalShareHref(slug,input.documentId,input.versionId);
 return <section className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700" aria-label={copy.title}>
  <h3 className="font-semibold">{copy.title}</h3>
  <dl className="grid gap-2 sm:grid-cols-2">
   <div><dt>{copy.monthly}</dt><dd className="font-semibold tabular-nums">{money(value?.monthly?.minorUnits,value?.monthly?.currency)}</dd></div>
   <div><dt>{copy.ytd}</dt><dd className="font-semibold tabular-nums">{money(value?.ytd.minorUnits,value?.ytd.currency)}</dd>
    {value&&<span className="text-xs">{copy.cover} {value.ytd.covered}/{value.ytd.expected}</span>}</div>
  </dl>
  <p>{value?.reportingCurrency===null?copy.noCurrency:value?.monthly?copy.source:copy.incomplete}</p>
  {value&&value.ytd.minorUnits===null&&value.ytd.expected===value.ytd.covered&&<p>{copy.mixed}</p>}
  {value?.monthly&&<Link className="underline" href={proof(value.monthly)} prefetch={false}>{copy.proof}</Link>}
  <p className="text-xs text-slate-700 dark:text-slate-300">{copy.note}</p>
  {value&&tenant&&actor&&<FinanceSourceEvidence key={actor+':'+tenant+':'+reference} tenant={tenant} actor={actor}
   period={reference+'-01'} language={language} kind="operating"/>}
  {value?.canPrepare&&<div className="flex flex-wrap items-end gap-2">
   <label>{copy.import}<input type="file" className="block" accept=".json,application/json" disabled={command.isPending}
    onChange={event=>setFile(event.target.files?.[0]??null)}/></label>
   <P6Button disabled={!file||command.isPending} onClick={()=>file&&command.mutate({action:'prepare',file,revision:value.currentRevision})}>{copy.prepare}</P6Button>
   <p className="basis-full">{copy.help}</p>
  </div>}
  {value?.draft&&<details className="rounded border p-2 dark:border-slate-700">
   <summary className="cursor-pointer font-semibold">{copy.draft} · {value.draft.revision}</summary>
   <dl className="mt-2 grid gap-2 sm:grid-cols-2">
    {value.draft.snapshot.lines.map(line=><div key={line.category}>
     <dt>{copy.categories[line.category]} · {line.sourceLine}</dt>
     <dd>{money(line.amountMinor,value.draft?.snapshot.currency)}</dd>
    </div>)}
    {Object.entries(value.draft.snapshot.adjustments).map(([kind,amount])=><div key={kind}>
     <dt>{kind}</dt><dd>{money(amount,value.draft?.snapshot.currency)}</dd>
    </div>)}
   </dl>
   <div className="mt-2 flex flex-wrap items-center gap-2">
    <Link className="underline" href={proof(value.draft.snapshot)} prefetch={false}>{copy.proof}</Link>
    {value.draft.canAttest&&<P6Button disabled={command.isPending}
     onClick={()=>value.draft&&command.mutate({action:'attest',revision:value.draft.revision})}>{copy.attest}</P6Button>}
   </div>
  </details>}
  {command.error&&<P6CoverageNotice tone="warning" title={copy.title}>{command.error.message==='PT409'?copy.conflict:
   command.error.message==='22023'?copy.invalid:command.error.message==='42501'?copy.writeDenied:copy.error}</P6CoverageNotice>}
 </section>;
}
