'use client';

import {useEffect,useRef,useState} from 'react';
import {useMutation,useQuery} from '@tanstack/react-query';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6CoverageNotice} from '@/components/p6/P6Primitives';
import {assertBillingBlEvidencePdf} from '@/lib/finance/billingBlEvidenceIntake';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {createClient} from '@/lib/supabase/client';

const bucket='p6one-demo360-private';
const filename='finance-source-evidence.pdf';
const purchaseCategories=['purchase_extract','purchase_receipt','supplier_invoice','supplier_credit'] as const;
type PurchaseCategory=(typeof purchaseCategories)[number];
type Category='operating_statement'|PurchaseCategory;
type Locale='FR'|'EN';

const labels={
 FR:{title:'Justificatifs GED',reference:'Référence du justificatif',currency:'Devise ISO',category:'Nature du justificatif',
  project:'Identifiant du projet',supplier:'Identifiant du fournisseur',date:'Date de la pièce',deposit:'Déposer le PDF',
  resume:'Reprendre le dépôt',prepare:'Préparer l’aperçu',open:'Afficher le PDF sur cette page',download:'Télécharger le PDF',preview:'Aperçu PDF',checked:'J’ai vérifié le PDF et les références affichées.',
  approve:'Approuver la pièce',reject:'Refuser la pièce',documentId:'Document',versionId:'Version GED',
  unavailable:'Les justificatifs de cet arrêté sont indisponibles.',empty:'Aucun justificatif accessible pour cet arrêté.',
  failed:'La commande n’a pas pu être confirmée. Relisez le justificatif avant de réessayer.',
  pdf:'Justificatif PDF, 10 Mo maximum.',
  states:{reserved:'Dépôt à terminer',uploaded:'Revue indépendante attendue',approved:'Approuvé',rejected:'Refusé',expired:'Réservation expirée'},
  categories:{operating_statement:'Extrait d’exploitation',purchase_extract:'Extrait achats',
   purchase_receipt:'Réception',supplier_invoice:'Facture fournisseur',supplier_credit:'Avoir fournisseur'}},
 EN:{title:'Private document evidence',reference:'Evidence reference',currency:'ISO currency',category:'Evidence type',
  project:'Project ID',supplier:'Supplier ID',date:'Document date',deposit:'Upload PDF',resume:'Resume upload',
  prepare:'Prepare preview',open:'Show PDF on this page',download:'Download PDF',preview:'PDF preview',checked:'I reviewed the PDF and the displayed references.',
  approve:'Approve evidence',reject:'Reject evidence',documentId:'Document',versionId:'Document version',
  unavailable:'Evidence for this closing period is unavailable.',empty:'There is no accessible evidence for this closing period.',
  failed:'The command could not be confirmed. Reload the evidence before retrying.',pdf:'PDF evidence, up to 10 MB.',
  states:{reserved:'Upload incomplete',uploaded:'Awaiting independent review',approved:'Approved',rejected:'Rejected',expired:'Reservation expired'},
  categories:{operating_statement:'Operating statement',purchase_extract:'Purchase extract',
   purchase_receipt:'Purchase receipt',supplier_invoice:'Supplier invoice',supplier_credit:'Supplier credit note'}},
} as const;

type Scope={tenant:string;period:string;category:Category};
type Evidence={organizationId:string;period:string;commandId:string;category:Category;sourceDate:string;reference:string;
 currency:string;projectId:string|null;supplierId:string|null;documentId:string;versionId:string;bucket:string;path:string;etag:string|null;
 state:keyof typeof labels.FR.states;canUpload:boolean;canReview:boolean};
type Intake={canReserve:boolean;documents:Evidence[]};

const openingValidityMs=15*60*1000;

function evidenceOpeningKey(actor:string,row:Evidence){
 return 'p6one-finance-evidence-open:'+JSON.stringify([actor,row.organizationId,row.versionId,row.etag]);
}

function wasEvidenceOpened(actor:string,row:Evidence){
 try{
  const time=Number(sessionStorage.getItem(evidenceOpeningKey(actor,row)));
  const age=Date.now()-time;
  return time>0&&age>=0&&age<openingValidityMs;
 }catch{return false;}
}
type Input={reference:string;currency:string;projectId?:string;supplierId?:string;date?:string};
type Operation={action:'upload';file:File;input:Input;commandId:string}|{action:'resume';file:File;row:Evidence}
 |{action:'approve'|'reject';row:Evidence}|{action:'preview';row:Evidence};

const validId=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

function confirmEvidence(value:unknown,scope:Scope):Evidence{
 const row=value as Evidence|null;
 if(!row||row.organizationId!==scope.tenant||row.period!==scope.period||row.category!==scope.category
  ||!validId(row.documentId)||!validId(row.versionId)||!validId(row.commandId)
  ||row.bucket!==bucket||row.path!==[scope.tenant,row.documentId,row.versionId,filename].join('/')
  || !Object.hasOwn(labels.FR.states,row.state)||typeof row.canUpload!=='boolean'||typeof row.canReview!=='boolean'
  ||typeof row.reference!=='string'||typeof row.sourceDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(row.sourceDate)
  ||typeof row.currency!=='string'||!/^[A-Z]{3}$/.test(row.currency)
  ||(row.etag!==null&&(!row.etag||!/^[a-f0-9]{32}$/.test(row.etag)))
  ||(scope.category==='operating_statement'?(row.projectId!==null||row.supplierId!==null):(!validId(row.projectId)||!validId(row.supplierId))))
  throw Error('FINANCE_SOURCE_EVIDENCE_UNCONFIRMED');
 return row;
}

async function request(scope:Scope,action:'list'|'reserve'|'approve'|'reject',command?:string,input?:Input,etag?:string|null,signal?:AbortSignal){
 const rpc=createClient().rpc('p6one_finance_source_evidence' as never,{p_tenant:scope.tenant,p_action:action,p_category:scope.category,
  p_period:scope.period,p_command:command??null,p_input:input??null,p_etag:etag??null} as never);
 const {data,error}=await (signal?rpc.abortSignal(signal):rpc);
 if(error)throw Error(error.code);
 return data;
}

export function FinanceSourceEvidence({tenant,actor,period,language,kind}:{
 tenant:string;actor:string;period:string;language:Locale;kind:'operating'|'purchase';
}){
 const copy=labels[language],isPurchase=kind==='purchase';
 const [expanded,setExpanded]=useState(false),[category,setCategory]=useState<PurchaseCategory>('purchase_extract');
 const [file,setFile]=useState<File|null>(null),[resumeRow,setResumeRow]=useState<Evidence|null>(null);
 const [reference,setReference]=useState(''),[currency,setCurrency]=useState('');
 const [project,setProject]=useState(''),[supplier,setSupplier]=useState(''),[date,setDate]=useState('');
 const [preview,setPreview]=useState<{row:Evidence;url:string;inline:boolean}|null>(null),[opened,setOpened]=useState(false),[checked,setChecked]=useState(false);
 const attempt=useRef<{signature:string;file:File;id:string}|null>(null);
 const fileInput=useRef<HTMLInputElement|null>(null);
 const scope:Scope={tenant,period,category:isPurchase?category:'operating_statement'};
 const previewUrl=preview?.url;
 useEffect(()=>()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);},[previewUrl]);
 const evidence=useQuery({enabled:expanded,queryKey:['finance-source-evidence',actor,tenant,period,scope.category],gcTime:0,retry:false,
  queryFn:async({signal})=>{
   const response=await request(scope,'list',undefined,undefined,null,signal) as Intake|null;
   if(!response||typeof response.canReserve!=='boolean'||!Array.isArray(response.documents))
    throw Error('FINANCE_SOURCE_EVIDENCE_UNCONFIRMED');
   return {...response,documents:response.documents.map(row=>confirmEvidence(row,scope))};
  }});
 const operation=useMutation({retry:false,mutationFn:async(action:Operation)=>{
  const db=createClient();
  if(action.action==='preview'){
   const {data,error}=await db.storage.from(bucket).download(action.row.path);
   if(error||!data)throw Error('FINANCE_SOURCE_EVIDENCE_UNAVAILABLE');
   await assertBillingBlEvidencePdf(data);
   setPreview({row:action.row,url:URL.createObjectURL(data),inline:false});
   setOpened(wasEvidenceOpened(actor,action.row));setChecked(false);
   return;
  }
  if(action.action==='approve'||action.action==='reject'){
   confirmEvidence(await request(scope,action.action,action.row.commandId,undefined,action.row.etag),scope);
   try{sessionStorage.removeItem(evidenceOpeningKey(actor,action.row));}catch{/* storage can be disabled */}
   setPreview(null);setOpened(false);setChecked(false);
   return;
  }
  if(action.action!=='upload'&&action.action!=='resume')return;
  await assertBillingBlEvidencePdf(action.file);
  const reservation=action.action==='resume'?action.row:
   confirmEvidence(await request(scope,'reserve',action.commandId,action.input),scope);
  if(reservation.canUpload){
   const {error}=await db.storage.from(bucket).upload(reservation.path,action.file,{contentType:'application/pdf',upsert:false});
   if(error){
    const fresh=await evidence.refetch();
    if(!fresh.data?.documents.some(row=>row.versionId===reservation.versionId&&row.state==='uploaded'))throw error;
   }
  }else if(reservation.state!=='uploaded')throw Error('FINANCE_SOURCE_EVIDENCE_UNAVAILABLE');
  setFile(null);setResumeRow(null);attempt.current=null;
  if(fileInput.current)fileInput.current.value='';
 },onSettled:(_,__,action)=>{if(action.action!=='preview')void evidence.refetch();}});
 const eligible=Boolean(file)&&Boolean(evidence.data?.canReserve)&&/^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$/.test(reference.trim())
  &&/^[A-Z]{3}$/.test(currency)&&(!isPurchase||(validId(project)&&validId(supplier)&&Boolean(date)));
 const activePreview=preview?.row.category===scope.category?preview:null;
 const markOpened=(row:Evidence)=>{
  try{sessionStorage.setItem(evidenceOpeningKey(actor,row),String(Date.now()));}catch{/* keep the current review usable */}
  setOpened(true);
 };
 const submit=(selected:File)=>{
  const input={reference:reference.trim(),currency,...(isPurchase?{projectId:project,supplierId:supplier,date}:{})};
  const signature=JSON.stringify([scope.category,input]);
  if(attempt.current?.signature!==signature||attempt.current.file!==selected)
   attempt.current={signature,file:selected,id:crypto.randomUUID()};
  operation.mutate({action:'upload',file:selected,input,commandId:attempt.current.id});
 };
 return <details onToggle={event=>setExpanded(event.currentTarget.open)} className="space-y-2 rounded border p-2 dark:border-slate-700">
  <summary className="cursor-pointer font-semibold">{copy.title}</summary>
  {expanded&&<>
   {isPurchase&&<label className="block">{copy.category}<select className={goldenInputClassName} value={category}
    disabled={operation.isPending} onChange={event=>{
     setCategory(event.target.value as PurchaseCategory);setResumeRow(null);setPreview(null);
    }}>{purchaseCategories.map(key=><option key={key} value={key}>{copy.categories[key]}</option>)}</select></label>}
   {evidence.isError&&<P6CoverageNotice title={copy.title} tone="warning">{copy.unavailable}</P6CoverageNotice>}
   {operation.error&&<p role="alert">{copy.failed}</p>}
   {evidence.data?.canReserve&&<div className="grid items-end gap-2 sm:grid-cols-2 lg:grid-cols-3">
    <label>{copy.reference}<input className={goldenInputClassName} value={reference} maxLength={120} disabled={operation.isPending}
     onChange={event=>setReference(event.target.value)}/></label>
    <label>{copy.currency}<input className={goldenInputClassName} value={currency} maxLength={3} disabled={operation.isPending}
     onChange={event=>setCurrency(event.target.value.toUpperCase())}/></label>
    {isPurchase&&<>
     <label>{copy.project}<input className={goldenInputClassName} value={project} maxLength={36} disabled={operation.isPending}
      onChange={event=>setProject(event.target.value.trim())}/></label>
     <label>{copy.supplier}<input className={goldenInputClassName} value={supplier} maxLength={36} disabled={operation.isPending}
      onChange={event=>setSupplier(event.target.value.trim())}/></label>
     <label>{copy.date}<input className={goldenInputClassName} type="date" value={date} disabled={operation.isPending}
      onChange={event=>setDate(event.target.value)}/></label>
    </>}
    <label>{copy.pdf}<input ref={fileInput} className={goldenInputClassName} type="file" accept=".pdf,application/pdf" disabled={operation.isPending}
     onChange={event=>setFile(event.target.files?.[0]??null)}/></label>
    <P6Button disabled={!eligible||!file||operation.isPending} onClick={()=>file&&submit(file)}>{copy.deposit}</P6Button>
    {resumeRow&&<P6Button disabled={!file||operation.isPending} onClick={()=>file&&operation.mutate({action:'resume',file,row:resumeRow})}>
     {copy.resume} · {resumeRow.reference}</P6Button>}
   </div>}
   {evidence.data?.documents.length===0&&<p>{copy.empty}</p>}
   {evidence.data?.documents.map(row=><details key={row.versionId} className="rounded border p-2 dark:border-slate-700">
    <summary className="cursor-pointer">{row.reference} · {copy.states[row.state]} · {formatP6Date(row.sourceDate,{locale:language==='FR'?'fr':'en'})} · {row.currency}</summary>
    {row.projectId&&<p className="break-all">{copy.project} {row.projectId} · {copy.supplier} {row.supplierId}</p>}
    <p className="break-all">{copy.documentId} {row.documentId} · {copy.versionId} {row.versionId}</p>
    {row.canUpload&&<P6Button disabled={operation.isPending} onClick={()=>{
     setResumeRow(row);fileInput.current?.focus();
    }}>{copy.resume}</P6Button>}
    {row.etag&&(row.canReview||row.state==='approved')&&<P6Button disabled={operation.isPending}
     onClick={()=>operation.mutate({action:'preview',row})}>{copy.prepare}</P6Button>}
    {activePreview?.row.versionId===row.versionId&&activePreview.row.etag===row.etag&&<div className="space-y-2">
     <div className="flex flex-wrap items-center gap-2">
      {!activePreview.inline&&<P6Button disabled={operation.isPending}
       onClick={()=>setPreview({...activePreview,inline:true})}>{copy.open}</P6Button>}
      <a className="underline" href={activePreview.url} download={row.reference+".pdf"}
       onClick={()=>markOpened(row)}>{copy.download}</a>
     </div>
     {row.canReview&&<>
      <label className="block"><input type="checkbox" checked={checked} disabled={!opened||operation.isPending}
       onChange={event=>setChecked(event.target.checked)}/> {copy.checked}</label>
      <div className="flex flex-wrap gap-2">
       <P6Button disabled={!checked||operation.isPending} onClick={()=>operation.mutate({action:'approve',row})}>{copy.approve}</P6Button>
       <P6Button disabled={!checked||operation.isPending} onClick={()=>operation.mutate({action:'reject',row})}>{copy.reject}</P6Button>
      </div>
     </>}
     {activePreview.inline&&<iframe className="h-[65vh] min-h-72 w-full rounded border dark:border-slate-700"
      title={copy.preview+" · "+row.reference} src={activePreview.url} onLoad={()=>markOpened(row)}/>}
    </div>}
   </details>)}
  </>}
 </details>;
}
