'use client';
import {useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {goldenInputClassName,goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import {formatP6Currency,formatP6Date,formatP6DateTime,formatP6Number} from '@/lib/p6-ui/formatters';
import {ptfChapters,ptfMissingFields,comparePtfContent,type PtfContent,type PtfClientEvent} from '@/lib/business/ptf';
import {P6PtfClientEvents} from './P6PtfClientEvents';
import {P6GeneratedDocumentButton} from './P6GeneratedDocumentButton';
import {P6Accordion,P6Button,P6CoverageNotice,P6Drawer,P6EmptyState,P6PropertyGrid} from './P6Primitives';
import {P6BusinessForm} from './P6BusinessForm';
import {P6SemanticBadge} from './P6BusinessBadge';
import {P6DataTable} from './P6DataTable';
import {ptfCatalogueHref,ptfDocumentCopy,ptfDocumentsForVersion,ptfHistoryCopy,readPtfDocumentVersion,type PtfHistorySelection} from '@/lib/business/ptfDocumentNavigation';
import {useP6Tenant} from './P6TenantContext';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
type Identity={reference:string;client:string|null;opportunity:string|null;amount:number;currency:string;validity:string|null;costingVersion:number|null;costingStatus:string|null;saleLines:{lot:string;designation:string;quantity:string;unit:string;unitSalePrice:string}[]};
type Version={id:string;version:number;revision:number;source_version_id:string|null;content:PtfContent;identity_snapshot:Identity;status:'DRAFT'|'SUBMITTED'|'VALIDATED'|'APPROVED';created_by:string;created_at:string;validated_by:string|null;approved_by:string|null;reason:string;source_stale:boolean};
type Detail={ptfV1:boolean;ptfPdfV1?:boolean;canGeneratePdf?:boolean;currentPtfId?:string;generatedDocuments?:{id:string;ptfVersionId:string;generatedAt:string}[];clientEventsV1?:boolean;clientEvents?:PtfClientEvent[];versions:Version[];total:number;canWrite:boolean;canApprove:boolean;currentIdentity:Identity};
type Command=(operation:string,targetId:string|null,payload:Record<string,unknown>,reason:string)=>Promise<unknown>;
/** The editor consumes only server-projected data. Examples are helpers, never defaults. */
export function P6PtfSheet({orgId,quoteId,command,onClose,source,history,onHistoryChange}:{orgId:string;quoteId:string;command:Command;onClose:()=>void;source:{document:string|null;version:string|null;offset:number};history:PtfHistorySelection|null;onHistoryChange:(selection:PtfHistorySelection)=>void}){
 const language=useP6SelectorLanguage(),locale=language==='EN'?'en':'fr',copy=ptfDocumentCopy(language);
 const historyCopy=ptfHistoryCopy(language),states=historyCopy.states;
 const {active,loading,switching,error,allowedModules}=useP6Tenant();
 const tenantReady=Boolean(active&&(active.id===orgId||active.slug===orgId)&&!loading&&!switching&&!error&&allowedModules.includes('commerce'));
 const documentReady=tenantReady&&allowedModules.includes('documents');
 const offset=history?.offset??0,selectedId=history?.versionId??null,compareId=history?.compareId??null;
 const selectPage=(page:number)=>onHistoryChange({offset:page,versionId:null,compareId:null});
 const [editing,setEditing]=useState(false),[content,setContent]=useState<PtfContent>({}),[initial,setInitial]=useState<PtfContent>({});
 const [pending,setPending]=useState<string|null>(null),[reason,setReason]=useState('');
 const [lockedVersion,setLockedVersion]=useState<Version|null>(null);
 const queryClient=useQueryClient();
 const ptfQueryKey=['p6-ptf',orgId,quoteId] as const;
 async function readPage(offset:number,signal:AbortSignal):Promise<Detail>{
  const r=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?module=commerce&ptfQuote=${encodeURIComponent(quoteId)}&offset=${offset}`,{signal,cache:'no-store',credentials:'same-origin'});
  const data=await r.json();if(!r.ok)throw Error(data.message);return data;
 }
 const query=useQuery<Detail>({queryKey:[...ptfQueryKey,offset],enabled:tenantReady&&!source.document&&Boolean(history),retry:false,staleTime:0,queryFn:({signal})=>readPage(offset,signal)});
 const sourceQuery=useQuery({queryKey:[...ptfQueryKey,'source-document',active?.id,source.document,source.version,source.offset],enabled:documentReady&&Boolean(source.document&&source.version),retry:false,staleTime:0,gcTime:0,queryFn:({signal})=>{
  if(!source.document||!source.version)throw Error('PTF_VERSION_UNAVAILABLE');
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(12_000)]);
  return readPtfDocumentVersion({document:source.document,version:source.version,offset:source.offset},page=>readPage(page,deadline),deadline);
 }});
 const sourceResult=documentReady&&sourceQuery.isSuccess&&!sourceQuery.isFetching&&!sourceQuery.isPlaceholderData?sourceQuery.data:null;
 const sourceSelection=sourceResult?.page.versions.find(version=>version.id===source.version);
 const regularPageReady=tenantReady&&Boolean(history)&&query.isSuccess&&query.isFetchedAfterMount&&!query.isFetching&&!query.isPlaceholderData;
 const data=source.document?sourceResult?.page:regularPageReady?query.data:undefined;
 const matchingVersions=selectedId?data?.versions.filter(v=>v.id===selectedId):undefined;
 const selected=(editing||pending)&&lockedVersion?lockedVersion:source.document?sourceSelection:selectedId?matchingVersions?.length===1?matchingVersions[0]:undefined:data?.versions[0];
 const matchingComparisons=compareId?data?.versions.filter(v=>v.id===compareId):undefined;
 const previous=matchingComparisons?.length===1?matchingComparisons[0]:undefined;
 const identity=selected?.identity_snapshot??(!selectedId?data?.currentIdentity:undefined);
 const shown=editing?content:selected?.content??{},missing=ptfMissingFields(shown);
 const dirty=editing&&(JSON.stringify(content)!==JSON.stringify(initial)||Boolean(reason.trim()));
 const operations=[...(data?.canWrite&&selected?.status==='DRAFT'&&!missing.length?['SUBMIT_PTF']:[]),...(data?.canApprove&&!selected?.source_stale&&identity?.costingStatus==='PUBLISHED'?selected?.status==='SUBMITTED'?['VALIDATE_PTF']:selected?.status==='VALIDATED'?['APPROVE_PTF']:[]:[])];
 const labels:Record<string,string>={CREATE_PTF:'Créer la PTF',CREATE_PTF_VERSION:'Créer une nouvelle version',SUBMIT_PTF:'Soumettre pour validation',VALIDATE_PTF:'Valider',APPROVE_PTF:'Approuver'};
 function edit(){if(!selected||selected.status!=='DRAFT'||!data?.canWrite)return;setLockedVersion(structuredClone(selected));setInitial({...selected.content});setContent({...selected.content});setReason('');setEditing(true);}
 function start(operation:string){setLockedVersion(selected?structuredClone(selected):null);setPending(operation);setReason('');}
 async function execute(operation:string,payload:Record<string,unknown>){
  const result=await command(operation,operation==='CREATE_PTF'?quoteId:selected?.id??null,payload,reason) as {id:string};
  const createsVersion=operation==='CREATE_PTF'||operation==='CREATE_PTF_VERSION';
  if(createsVersion)await queryClient.invalidateQueries({queryKey:ptfQueryKey,refetchType:'none'});
  onHistoryChange({offset:createsVersion?0:offset,versionId:result.id,compareId:createsVersion?null:compareId});
  setPending(null);
  setEditing(false);
  setLockedVersion(null);
  setReason('');
  if(!createsVersion||offset===0)await query.refetch();
 }
 function readonlyValue(key:string):string{
  if(!identity)return 'Non renseigné';
  const values:Record<string,string>={reference:identity.reference,client:identity.client??'Non renseigné',opportunity:identity.opportunity??'Non renseignée',version:selected?`V${selected.version}`:'Non créée',date:selected?formatP6DateTime(selected.created_at):'Non créée',author:selected?.created_by??'Non renseigné',verifier:selected?.validated_by??'Non renseigné',approver:selected?.approved_by??'Non renseigné',version_history:data?.versions.map(v=>`V${v.version} · ${states[v.status]} · ${v.reason}`).join('\n')??'',amount:formatP6Currency(Number(identity.amount),{currency:identity.currency}),currency:identity.currency,validity:formatP6Date(identity.validity,{fallback:'Non renseignée'})};
  return values[key]??shown[key]??'Non renseigné';
 }
 const guide=<div className="space-y-3">{ptfChapters.map((chapter,index)=><P6Accordion key={chapter.id} title={`${index+1}. ${chapter.title}`} defaultOpen={index===0}>
  <p className="mb-3 text-xs text-slate-600 dark:text-slate-300">{chapter.purpose}</p>
  <div className="space-y-4">{chapter.fields.map(field=>{
   const readonly=index===0||['amount','currency','validity'].includes(field.key);
   return <div key={field.key}><label htmlFor={`ptf-${field.key}`} className="block text-sm">{field.label}{field.required&&<span className="text-rose-600 dark:text-rose-400"> *</span>}</label>
    {editing&&!readonly?<textarea id={`ptf-${field.key}`} aria-describedby={`ptf-help-${field.key}`} maxLength={5000} rows={3} className={`${goldenInputClassName} mt-1`} value={shown[field.key]??''} onChange={e=>setContent(current=>({...current,[field.key]:e.target.value}))}/>:<p id={`ptf-${field.key}`} className="mt-1 whitespace-pre-wrap break-words text-sm">{readonlyValue(field.key)||'Non renseigné'}</p>}
    <p id={`ptf-help-${field.key}`} className="mt-1 text-xs text-slate-500 dark:text-slate-400">{field.what} {field.required?'Obligatoire à la soumission.':'Facultatif selon le dossier.'}</p>
    <P6Accordion title={`Aide · ${field.label}`}><P6PropertyGrid columns={2} items={[{label:'Pourquoi',value:field.why},{label:'Exemple — à adapter, non prérempli',value:field.example},{label:'Source possible',value:field.source},{label:'Objet lié',value:field.linkedObject}]}/></P6Accordion>
   </div>;
  })}</div>
  {chapter.id==='financial'&&Boolean(identity?.saleLines.length)&&<P6DataTable label="Postes de vente du snapshot" rows={identity!.saleLines.map((line,index)=>({...line,id:`sale-${index}`}))} columns={[{key:'lot',label:'Lot',value:r=>r.lot},{key:'designation',label:'Désignation',value:r=>r.designation},{key:'quantity',label:'Quantité',value:r=>`${r.quantity} ${r.unit}`},{key:'price',label:`Prix unitaire (${identity!.currency})`,value:r=>Number(r.unitSalePrice),render:r=>formatP6Currency(Number(r.unitSalePrice),{currency:identity!.currency})}]}/>}
 </P6Accordion>)}</div>;
 if(source.document){
  const document=sourceSelection&&sourceResult?ptfDocumentsForVersion(sourceResult.page.generatedDocuments??[],sourceSelection.id).find(doc=>doc.id===source.document):null;
  return <P6Drawer title={copy.title} subtitle={document?identity?.reference:undefined} onClose={onClose}
   footer={<P6Button onClick={onClose}>{copy.close}</P6Button>}>
   {loading||switching||documentReady&&(sourceQuery.isPending||sourceQuery.isFetching)?<p role="status">{copy.loading}</p>:document&&sourceSelection?
    <><p className="text-sm">{copy.snapshot} V{sourceSelection.version} · {formatP6DateTime(document.generatedAt,{locale})}</p>
     <P6GeneratedDocumentButton orgId={orgId} documentId={document.id} kind="PTF_CLIENT_PROPOSAL"
       catalogueHref={ptfCatalogueHref(orgId,quoteId,document.id,sourceSelection.id,sourceResult?.offset??0)??undefined}/>
    </>:<P6EmptyState title={copy.unavailable} description={copy.detail}/>}
  </P6Drawer>;
 }
 return <P6Drawer title={copy.title} subtitle={identity?.reference} onClose={onClose} maxWidthClassName="max-w-5xl">
  {loading||switching?<p role="status">{historyCopy.loading}</p>
  :!tenantReady||query.isError||query.fetchStatus==='paused'?<P6EmptyState title={historyCopy.unavailable} description={historyCopy.unavailableDescription} action={tenantReady&&history?<P6Button onClick={()=>void query.refetch()}>{historyCopy.retry}</P6Button>:undefined}/>
  :!history?<P6EmptyState title={historyCopy.versionUnavailable} description={historyCopy.versionUnavailableDescription} action={<P6Button onClick={()=>selectPage(0)}>{historyCopy.browse}</P6Button>}/>
  :!regularPageReady?<p role="status">{historyCopy.loading}</p>
  :!data?.ptfV1?<P6EmptyState title={historyCopy.disabled} description={historyCopy.disabledDescription}/>
  :selectedId&&!selected||offset>0&&offset>=data.total?<P6EmptyState title={historyCopy.versionUnavailable} description={historyCopy.versionUnavailableDescription} action={<P6Button onClick={()=>selectPage(0)}>{historyCopy.browse}</P6Button>}/>
  :pending?<P6BusinessForm dirty={Boolean(reason.trim())} valid={Boolean(reason.trim())} submitLabel={labels[pending]} onCancel={()=>setPending(null)} onSave={()=>execute(pending,pending==='CREATE_PTF'||pending==='CREATE_PTF_VERSION'?{}:{revision:selected!.revision})}>
   <p className="text-sm">{pending==='CREATE_PTF_VERSION'?'La nouvelle version copie le contenu précédent dans un brouillon et capture les sources courantes ; les validations et approbations ne sont pas copiées.':pending==='CREATE_PTF'?'La PTF est rattachée à ce devis et préremplie uniquement avec les données réelles disponibles.':`${labels[pending]} fige le contenu enregistré. L’acteur, la date, le motif et le snapshot sont conservés.`}</p>
   <label className="block text-sm">Motif <span className="text-rose-600">*</span><input required maxLength={2000} className={`${goldenInputClassName} mt-1`} value={reason} onChange={e=>setReason(e.target.value)}/></label>
  </P6BusinessForm>:<>
   <p className="mb-3 text-xs text-slate-600 dark:text-slate-300">Onze chapitres guidés · exemples non contractuels · signatures issues uniquement des décisions réelles. La génération PDF et le raccordement au Gate 2 restent distincts de cette saisie.</p>
   <div className="mb-3 flex flex-wrap items-center gap-2">{selected&&<P6SemanticBadge label={states[selected.status]}/>}{selected?.source_stale&&<P6SemanticBadge tone="warning" label="Sources modifiées — nouvelle version nécessaire"/>}
    {!editing&&data.canWrite&&(!selected?<P6Button variant="primary" onClick={()=>start('CREATE_PTF')}>Créer la PTF</P6Button>:<><P6Button onClick={()=>start('CREATE_PTF_VERSION')}>Créer une nouvelle version</P6Button>{selected.status==='DRAFT'&&<P6Button onClick={edit}>Modifier</P6Button>}</>)}
    {!editing&&operations.map(operation=><P6Button key={operation} onClick={()=>start(operation)}>{labels[operation]}</P6Button>)}
    {!editing&&selected?.status==='APPROVED'&&!selected.source_stale&&selected.id===data.currentPtfId&&data.canGeneratePdf&&<P6GeneratedDocumentButton key={selected.id} orgId={orgId} ptfVersionId={selected.id} kind="PTF_CLIENT_PROPOSAL" onGenerated={()=>query.refetch()}/>}
   </div>
   {!editing&&selected&&<div className="mb-3 space-y-2">
    <label className="block text-sm">{historyCopy.version}<select className={`${goldenDatasetSelectClassName} ml-2`} value={selected.id} onChange={e=>onHistoryChange({offset,versionId:e.target.value,compareId:e.target.value===compareId?null:compareId})}>{data.versions.map(v=><option key={v.id} value={v.id}>V{v.version} · {states[v.status]}</option>)}</select></label>
    <div className="flex flex-wrap items-center gap-2"><span className="text-xs">{historyCopy.versionCount(formatP6Number(data.total,{locale,precision:0}),data.total===1)}</span><P6Button disabled={!offset} onClick={()=>selectPage(Math.max(0,offset-10))}>{historyCopy.newer}</P6Button><P6Button disabled={offset+10>=data.total} onClick={()=>selectPage(offset+10)}>{historyCopy.older}</P6Button></div>
    <label className="block text-sm">{historyCopy.compare}<select className={`${goldenDatasetSelectClassName} ml-2`} value={previous?.id??''} onChange={e=>onHistoryChange({offset,versionId:selected.id,compareId:e.target.value||null})}><option value="">{historyCopy.noComparison}</option>{data.versions.filter(v=>v.id!==selected.id).map(v=><option key={v.id} value={v.id}>V{v.version} · {states[v.status]}</option>)}</select><span className="ml-2 text-xs">{historyCopy.pageOnly}</span></label>
    {compareId&&!previous&&<P6CoverageNotice title={historyCopy.comparisonUnavailable} tone="warning" action={<P6Button onClick={()=>onHistoryChange({offset,versionId:selected.id,compareId:null})}>{historyCopy.clearComparison}</P6Button>}>{historyCopy.comparisonUnavailableDescription}</P6CoverageNotice>}
   </div>}
   {!editing&&selected&&previous&&<P6DataTable label={historyCopy.differences(previous.version,selected.version)} rows={comparePtfContent(previous.content,selected.content).map(line=>({...line,id:line.key}))} emptyTitle={historyCopy.noDifferences} emptyDescription={historyCopy.snapshotDescription} columns={[{key:'label',label:historyCopy.field,value:r=>r.label},{key:'before',label:historyCopy.before,value:r=>r.before||historyCopy.notEntered},{key:'after',label:historyCopy.after,value:r=>r.after||historyCopy.notEntered}]}/>}
   {!editing&&selected?.status==='APPROVED'&&documentReady&&query.isSuccess&&!query.isFetching&&!query.isPlaceholderData&&ptfDocumentsForVersion(data.generatedDocuments??[],selected.id).map(doc=><div key={doc.id} className="mb-3 flex flex-wrap items-center gap-2 text-xs"><P6GeneratedDocumentButton orgId={orgId} documentId={doc.id} kind="PTF_CLIENT_PROPOSAL" catalogueHref={ptfCatalogueHref(orgId,quoteId,doc.id,selected.id,offset)??undefined}/> <span>{copy.snapshot} V{selected.version} · {formatP6DateTime(doc.generatedAt,{locale})}</span></div>)}
   {!editing&&selected?.status==='APPROVED'&&data.clientEventsV1&&<P6PtfClientEvents key={selected.id} versionId={selected.id} version={selected.version} events={data.clientEvents??[]} canWrite={data.canWrite} canApprove={data.canApprove} onRecord={async(payload,eventReason)=>{await command('RECORD_PTF_CLIENT_EVENT',selected.id,payload,eventReason);await query.refetch();}}/>}
   {!selected?<P6EmptyState title="Aucune PTF" description="La proposition guidée est créée depuis le devis autorisé, sans coût interne copié ni donnée inventée."/>:editing?<P6BusinessForm dirty={dirty} valid={Boolean(reason.trim())} onCancel={()=>setEditing(false)} onSave={()=>execute('SAVE_PTF',{content,revision:selected.revision})}>
    {guide}<label className="block text-sm">Motif <span className="text-rose-600">*</span><input required maxLength={2000} className={`${goldenInputClassName} mt-1`} value={reason} onChange={e=>setReason(e.target.value)}/></label><p className="text-xs">Un brouillon incomplet peut être conservé. {missing.length} champs obligatoires restent à renseigner avant soumission.</p>
   </P6BusinessForm>:guide}
  </>}
 </P6Drawer>;
}
