'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {useQuery} from '@tanstack/react-query';
import {useSearchParams} from 'next/navigation';
import {Calculator,CheckCircle2} from 'lucide-react';
import {P6CostingSheet} from './P6CostingSheet';
import {P6OrderSheet} from './P6OrderSheet';
import {P6PtfSheet} from './P6PtfSheet';
import {ptfDocumentContext,ptfHistoryContext,ptfHistoryQuery,readPtfDocumentContext,readPtfHistoryContext,type PtfHistorySelection} from '@/lib/business/ptfDocumentNavigation';
import {P6DataTable} from './P6DataTable';
import {useP6ExportPolicy} from './P6ExportPolicy';
import {P6ActionMenu,P6Button,P6CoverageNotice,P6Drawer,P6EmptyState,P6EntityCard,P6KpiCard,P6KpiGrid,P6PageActions,P6PropertyGrid} from './P6Primitives';
import {formatP6Currency,formatP6Date,p6MeasuredNumber} from '@/lib/p6-ui/formatters';
import {P6BusinessForm} from './P6BusinessForm';
import {P6DateInput} from './P6DateInput';
import {P6SemanticBadge} from './P6BusinessBadge';
import {semanticEntry} from '@/lib/business/taxonomies';
import {useWorkspaceQuery} from './useWorkspaceQuery';
import {commercialDocumentPageSize,commercialDocumentSearchLimit,matchesCommercialDocumentKind,type CommercialDocumentRegister,type CommercialDocumentRow} from '@/lib/business/commercialDocumentRegister';
import {commerceDocumentOpportunityHref,commerceRecordId} from '@/lib/business/commerceContinuity';
import {commercialDocumentSelection} from '@/lib/business/commercialDocumentSelection';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {commercialDocumentStatus,getCommercialDocumentsCopy} from './p6CommercialDocumentsCopy';
export type {CommercialDocumentRow} from '@/lib/business/commercialDocumentRegister';
type Fields={type:'quote'|'order'|'contract';title:string;clientId:string;opportunityId:string;amount:string;issuedOn:string;validUntil:string};
const blank:Fields={type:'quote',title:'',clientId:'',opportunityId:'',amount:'',issuedOn:'',validUntil:''};
const input=goldenInputClassName+' mt-1';
const documentIdPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function P6CommercialDocuments({orgId,rows,parties,opportunities,canWrite,total,offset,onOffset,command:executeCommand,document,ptfEnabled=false,sourceReady,sourceFresh}:{orgId:string;rows:CommercialDocumentRow[];parties:{id:string;label:string}[];opportunities:{id:string;title:string;number?:string;reference?:string;third_party_id?:string}[];canWrite:boolean;total:number;offset:number;onOffset:(offset:number)=>void;command:(operation:string,targetId:string|null,payload:Record<string,unknown>,reason:string)=>Promise<unknown>;document?:{id?:string;type:'quote'|'order'|'contract'};ptfEnabled?:boolean;sourceReady:boolean;sourceFresh:boolean}) {
 const params=useSearchParams(),requested=document?.type??params.get('type');
 const language=useP6SelectorLanguage(),locale=language==='EN'?'en':'fr';
 const copy=getCommercialDocumentsCopy(language),labels=copy.types;
 const canExport=useP6ExportPolicy()?.allowed===true;
 const countFormat=new Intl.NumberFormat(locale);
 const euro=(value:unknown)=>formatP6Currency(p6MeasuredNumber(value),{currency:'EUR',locale,precision:2});
 const date=(value:string|null)=>formatP6Date(value,{locale});
 const statusLabel=(value:string)=>commercialDocumentStatus(value,language);
 const allowedTypes:Fields['type'][]=requested==='quote'?['quote']:requested==='order'?['order','contract']:requested==='contract'?['contract']:['quote','order','contract'];
 const scope=requested==='quote'||requested==='order'||requested==='contract'?requested:'all';
 const contextLabel=copy.registry[scope],createLabel=copy.create[scope];
 const orderRegister=requested==='order'||requested==='contract';
 const registerType=orderRegister?'orders':requested==='quote'?'quotes':null;
 const defaultKind=requested==='quote'||requested==='contract'?requested:'all';
 const searchParams=useSearchParams();
 const [context,updateContext]=useWorkspaceQuery({documentKind:defaultKind,documentId:'',documentDetailId:'',documentDetailClosed:'',orderSheetId:'',orderVersionId:'',orderVersionOffset:'',costingQuoteId:'',costingVersionId:'',costingHistoryVersion:'',costingHistoryOffset:'',costingDocumentId:'',quoteOrigin:'',sourceOrderId:'',sourceOrderVersion:'',sourceOrderOffset:'',documentSearch:'',documentOffset:'',...ptfDocumentContext,...ptfHistoryContext});
 const linkedOrderId=requested==='order'&&documentIdPattern.test(context.orderSheetId)?context.orderSheetId.toLowerCase():null;
 const linkedQuoteId=requested==='quote'&&documentIdPattern.test(context.costingQuoteId)?context.costingQuoteId.toLowerCase():null;
 const type:'all'|'quote'|'order'|'contract'=allowedTypes.includes(context.documentKind as Fields['type'])?context.documentKind as Fields['type']:defaultKind;
 const clearDetail={documentId:'',documentDetailId:'',documentDetailClosed:document?.id?'1':''};
 const setType=(value:typeof type)=>updateContext({...clearDetail,documentKind:value===defaultKind?'':value,...(registerType?{documentOffset:''}:{})});
 const search=context.documentSearch.slice(0,commercialDocumentSearchLimit);
 const searchTerm=search.trim();
 const [debouncedSearch,setDebouncedSearch]=useState(searchTerm);
 useEffect(()=>{
  if(!registerType)return;
  const timer=setTimeout(()=>setDebouncedSearch(searchTerm),300);
  return ()=>clearTimeout(timer);
 },[registerType,searchTerm]);
 const rawOffset=Number(context.documentOffset);
 const registerOffset=Number.isSafeInteger(rawOffset)&&rawOffset>=0&&rawOffset%commercialDocumentPageSize===0?rawOffset:0;
 const canReuseSource=sourceReady&&!searchTerm&&registerOffset===0&&offset===0&&total<=commercialDocumentPageSize&&rows.length===total;
 const sourceDocuments=registerType&&canReuseSource?rows.filter(row=>matchesCommercialDocumentKind(row,registerType,type)):[];
 const register=useQuery<CommercialDocumentRegister>({
  queryKey:['p6-commercial-register',orgId,registerType,type,debouncedSearch,registerOffset],
  enabled:Boolean(registerType)&&sourceReady&&!canReuseSource&&searchTerm===debouncedSearch,
  retry:false,staleTime:0,gcTime:0,
  queryFn:async({signal})=>{
   if(!registerType)throw Error(copy.readFailed);
   const params=new URLSearchParams({module:'commerce',documentRegister:registerType,documentKind:type,documentSearch:debouncedSearch,offset:String(registerOffset)});
   const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?${params}`,{signal,cache:'no-store',credentials:'same-origin'});
   const result=await response.json();
   if(!response.ok)throw Error(copy.readFailed);
   return result;
  },
 });
 const visible=registerType?(canReuseSource?sourceDocuments:(register.data?.documents??[]).filter(row=>matchesCommercialDocumentKind(row,registerType,type))):type==='all'?rows:rows.filter(r=>r.document_type===type);
 const pageSize=commercialDocumentPageSize;
 const pagination=registerType
  ? {page:registerOffset/pageSize,pageSize,total:canReuseSource?sourceDocuments.length:register.data?.total??0,totalScopeLabel:searchTerm||type!==defaultKind?copy.filtered:copy.authorized,onPageChange:(page:number)=>updateContext({...clearDetail,documentOffset:page?String(page*pageSize):''})}
  : {page:offset/pageSize,pageSize,total,totalScopeLabel:copy.allAuthorized,onPageChange:(page:number)=>{updateContext(clearDetail);onOffset(page*pageSize);}};
 const searchControl=registerType?{value:search,onChange:(value:string)=>updateContext({...clearDetail,documentSearch:value.slice(0,commercialDocumentSearchLimit),documentOffset:''}),rowsAlreadyFiltered:true}:undefined;
 const command:typeof executeCommand=async(...args)=>{
  const result=await executeCommand(...args);
  if(registerType&&!canReuseSource)await register.refetch();
  return result;
 };
 const formCommand:typeof executeCommand=async(...args)=>{
  try{return await command(...args);}catch(error){throw Error(language==='EN'?copy.writeFailed:error instanceof Error?error.message:copy.writeFailed);}
 };
 const [edit,setEdit]=useState<CommercialDocumentRow|null|undefined>(undefined),[accept,setAccept]=useState<CommercialDocumentRow|null>(null);
 const ptfContext=requested==='quote'&&ptfEnabled?readPtfDocumentContext(searchParams):null;
 const ptfQuote=ptfContext?.source?.quote??null;
 const setPtfQuote=(quote:string|null)=>updateContext({...ptfDocumentContext,...ptfHistoryContext,ptfQuoteId:quote??''});
 const ptfHistory=readPtfHistoryContext(searchParams);
 const setPtfHistory=(selection:PtfHistorySelection)=>updateContext(ptfHistoryQuery(selection));
 const detailReady=registerType&&!canReuseSource
   ?register.isSuccess&&!register.isFetching&&!register.isPlaceholderData&&searchTerm===debouncedSearch
   :sourceFresh;
 const detailSelection=commercialDocumentSelection(params,visible,detailReady,document?.id);
 const detailVisible=!linkedOrderId&&!linkedQuoteId&&!ptfQuote&&edit===undefined&&!accept;
 const detail=detailVisible?detailSelection.row:null;
 const closeDetail=()=>updateContext(clearDetail);
 const setDetail=(row:CommercialDocumentRow)=>{
  const id=commerceRecordId(row.id);
  if(id&&detailReady)updateContext({documentDetailId:id,documentId:'',documentDetailClosed:''});
 };
 const detailOpportunityHref=detail?commerceDocumentOpportunityHref(orgId,detail,{type:scope,kind:type,search,offset:registerType?registerOffset:offset}):null;
 const missingDetail=detailVisible&&detailSelection.requested&&!detail&&(!detailSelection.valid||detailReady);
 const [fields,setFields]=useState(blank),[initial,setInitial]=useState(blank),[reason,setReason]=useState(''),[evidence,setEvidence]=useState('');
 const openOrderSheet=(orderSheetId:string)=>updateContext({orderSheetId,orderVersionId:'',orderVersionOffset:''});
 const closeOrderSheet=()=>updateContext({orderSheetId:'',orderVersionId:'',orderVersionOffset:''});
 const openCostingSheet=(costingQuoteId:string)=>updateContext({costingQuoteId,costingVersionId:'',costingHistoryVersion:'',costingHistoryOffset:'',costingDocumentId:'',quoteOrigin:'',sourceOrderId:'',sourceOrderVersion:'',sourceOrderOffset:''});
 const closeCostingSheet=()=>updateContext({costingQuoteId:'',costingVersionId:'',costingHistoryVersion:'',costingHistoryOffset:'',costingDocumentId:'',quoteOrigin:'',sourceOrderId:'',sourceOrderVersion:'',sourceOrderOffset:''});
 const dirty=JSON.stringify(fields)!==JSON.stringify(initial)||Boolean(reason.trim());
 const valid=Boolean(fields.title.trim()&&fields.clientId&&fields.issuedOn&&fields.amount.trim()&&Number.isFinite(Number(fields.amount))&&Number(fields.amount)>=0&&(!fields.validUntil||fields.validUntil>=fields.issuedOn)&&reason.trim());
 function open(row:CommercialDocumentRow|null){const value=row?{type:row.document_type,title:row.title,clientId:row.third_party_id,opportunityId:row.opportunity_id??'',amount:p6MeasuredNumber(row.amount)?.toString()??'',issuedOn:row.issued_on,validUntil:row.valid_until??''}:{...blank,type:type==='all'?(orderRegister?'order':'quote'):type};setEdit(row);setFields(value);setInitial(value);setReason('');}
 const moduleLabel=(id:string)=>parties.find(p=>p.id===id)?.label??copy.organizationUnavailable;
 const opportunityById=new Map(opportunities.map(item=>[item.id,item]));
 const opportunityLabel=(row:CommercialDocumentRow)=>{
  if(!row.opportunity_id)return copy.noOpportunity;
  const source=opportunityById.get(row.opportunity_id);
  return source?[source.reference||source.number,source.title].filter(Boolean).join(' · ')
   :language==='EN'?'Linked opportunity unavailable':'Opportunité liée indisponible';
 };
 const opportunityHref=(row:CommercialDocumentRow)=>row.opportunity_id&&opportunityById.has(row.opportunity_id)
  ?commerceDocumentOpportunityHref(orgId,row,{type:scope,kind:type,search,offset:registerType?registerOffset:offset}):null;
 function field(key:'title'|'amount'|'issuedOn'|'validUntil',label:string,type='text',required=false){return <label className="block text-sm">{label}{required&&<span className="text-rose-600 dark:text-rose-400"> *</span>}{type==='date'?<P6DateInput required={required} aria-label={label} value={fields[key]} onValueChange={value=>setFields({...fields,[key]:value})}/>:<input required={required} type={type} min={type==='number'?0:undefined} step={type==='number'?'0.01':undefined} value={fields[key]} onChange={e=>setFields({...fields,[key]:e.target.value})} className={input}/>}</label>;}
 return <section data-p6-commercial-documents className="space-y-3">
  <p className="text-xs text-slate-600 dark:text-slate-300">{requested==='quote'?`${copy.quoteGuidance} ${ptfEnabled?copy.ptfEnabled:copy.ptfDisabled}`:requested==='order'?copy.orderGuidance:copy.genericGuidance}</p><P6PageActions>{canWrite&&<P6Button variant="primary" onClick={()=>open(null)}>{createLabel}</P6Button>}</P6PageActions>
  <P6KpiGrid>
    <P6KpiCard label={copy.kpiTotal} value={detailReady?countFormat.format(pagination.total):'—'} description={pagination.totalScopeLabel}/>
    <P6KpiCard label={copy.kpiLoaded} value={detailReady?countFormat.format(visible.length):'—'} description={copy.kpiPageScope}/>
    <P6KpiCard label={copy.kpiDrafts} value={detailReady?countFormat.format(visible.filter(row=>row.status.toUpperCase()==='DRAFT').length):'—'} description={copy.kpiPageScope}/>
    <P6KpiCard label={copy.kpiAcceptance} value={detailReady?countFormat.format(visible.filter(row=>Boolean(row.client_accepted_at)).length):'—'} description={copy.kpiPageScope}/>
  </P6KpiGrid>
  <P6DataTable contextKey="commercial-documents" label={contextLabel} rows={detailReady?visible:[]} searchControl={searchControl} serverPagination={pagination}
    canExport={canExport} canCopy={canExport}
    renderCard={row=><P6EntityCard title={row.title} reference={row.reference} description={moduleLabel(row.third_party_id)}
      onView={()=>setDetail(row)} badges={<P6SemanticBadge label={statusLabel(row.status)} semanticValue={row.status} tone={semanticEntry(row.status)?.tone}/>}>
      <P6PropertyGrid columns={2} items={[
        {label:copy.type,value:labels[row.document_type]},
        {label:copy.amount,value:euro(row.amount)},
        {label:copy.issued,value:date(row.issued_on)},
        {label:copy.opportunity,value:opportunityLabel(row)},
      ]}/>
    </P6EntityCard>}
    onSelect={setDetail} selectedId={detail?.id}
    loading={!sourceReady||(Boolean(registerType)&&!canReuseSource&&(register.isPending||register.isFetching||searchTerm!==debouncedSearch))} error={registerType&&!canReuseSource&&register.error?copy.readFailed:undefined} onRetry={()=>void register.refetch()}
    legend={registerType?copy.fullSearch:copy.localSearch}
    filtersActive={orderRegister&&type!==defaultKind} onResetFilters={orderRegister?()=>setType(defaultKind):undefined}
    filters={<label className="flex items-center gap-2 text-xs">{copy.documentType}<select aria-label={copy.documentType} value={type} onChange={e=>setType(e.target.value as typeof type)} className={goldenDatasetSelectClassName}>{(allowedTypes.length===3||requested==='order')&&<option value="all">{requested==='order'?copy.registry.order:copy.all}</option>}{allowedTypes.map(value=><option key={value} value={value}>{labels[value]}</option>)}</select></label>}
    exportConfig={{fileName:'p6one-documents-commerciaux',sheetName:contextLabel,columns:[
      {key:'reference',label:copy.reference,value:r=>r.reference},{key:'type',label:copy.type,value:r=>labels[r.document_type]},
      {key:'title',label:copy.title,value:r=>r.title},{key:'opportunity',label:copy.opportunity,value:opportunityLabel},{key:'client',label:copy.organization,value:r=>moduleLabel(r.third_party_id)},
      {key:'amount',label:copy.amountEur,value:r=>euro(r.amount)},{key:'issued',label:copy.date,value:r=>date(r.issued_on)},
      {key:'status',label:copy.status,value:r=>statusLabel(r.status)},{key:'acceptance',label:copy.acceptance,value:r=>r.client_accepted_at?copy.accepted:copy.notAccepted},
    ]}} emptyTitle={registerType?copy.empty:copy.emptyLocal} emptyDescription={registerType?copy.emptyDetail:copy.emptyLocalDetail} columns={[
   {key:'reference',label:copy.reference,value:r=>r.reference,filter:{kind:'text'}},{key:'type',label:copy.type,value:r=>r.document_type,displayValue:r=>labels[r.document_type],render:r=><P6SemanticBadge label={labels[r.document_type]} category="commercial-document-type" categoryValue={r.document_type}/>,filter:{kind:'status',options:allowedTypes.map(value=>({value,label:labels[value]}))}},{key:'title',label:copy.title,value:r=>r.title,filter:{kind:'text'}},{key:'opportunity',label:copy.opportunity,value:opportunityLabel,render:r=>{const href=opportunityHref(r);return href?<Link href={href} className='whitespace-normal break-words underline decoration-slate-300 underline-offset-2 hover:decoration-current' prefetch={false}>{opportunityLabel(r)}</Link>:opportunityLabel(r);},filter:{kind:'text'}},{key:'client',label:copy.organization,value:r=>moduleLabel(r.third_party_id),filter:{kind:'organization'}},{key:'amount',label:copy.amountEur,value:r=>p6MeasuredNumber(r.amount),render:r=>euro(r.amount),filter:{kind:'number'}},{key:'issued',label:copy.date,value:r=>r.issued_on,render:r=>date(r.issued_on),filter:{kind:'date'}},{key:'status',label:copy.status,value:r=>r.status,displayValue:r=>statusLabel(r.status),render:r=><P6SemanticBadge label={statusLabel(r.status)} semanticValue={r.status} tone={semanticEntry(r.status)?.tone}/>,filter:{kind:'status',options:[...new Set(visible.map(r=>r.status))].sort().map(value=>({value,label:statusLabel(value)}))}},{key:'acceptance',label:copy.acceptance,value:r=>r.client_accepted_at?'recorded':'unrecorded',displayValue:r=>r.client_accepted_at?copy.accepted:copy.notAccepted,filter:{kind:'status',options:[{value:'recorded',label:copy.accepted},{value:'unrecorded',label:copy.notAccepted}]}},
  ]} actions={row=><P6ActionMenu label={row.title} onView={()=>setDetail(row)} onEdit={row.canWrite?()=>open(row):undefined} extraItems={[...(row.document_type==='quote'?[{label:copy.costing,icon:Calculator,onSelect:()=>openCostingSheet(row.id)},...(ptfEnabled?[{label:copy.ptf,icon:Calculator,onSelect:()=>setPtfQuote(row.id)}]:[])]:[]),...(row.document_type==='order'?[{label:copy.reconcile,icon:Calculator,onSelect:()=>openOrderSheet(row.id)}]:[]),...(row.canAccept?[{label:copy.recordAcceptance,icon:CheckCircle2,onSelect:()=>{setAccept(row);setReason('');setEvidence('');}}]:[])]}/>}/>
  {missingDetail&&<P6EmptyState title={copy.detailUnavailable} description={copy.detailUnavailableDescription} action={<P6Button onClick={closeDetail}>{copy.returnRegister}</P6Button>}/>}
  {detail&&<P6Drawer title={detail.title} subtitle={labels[detail.document_type]} onClose={closeDetail} footer={<P6Button onClick={closeDetail}>{copy.returnRegister}</P6Button>} actions={<>{detailOpportunityHref&&<Link href={detailOpportunityHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.openOpportunity}</Link>}{detail.canWrite&&<P6Button onClick={()=>open(detail)}>{copy.edit}</P6Button>}</>}><dl className="space-y-3 text-sm">{[[copy.reference,detail.reference],[copy.organization,moduleLabel(detail.third_party_id)],[copy.amount,euro(detail.amount)],[copy.issued,date(detail.issued_on)],[copy.validUntil,date(detail.valid_until)],[copy.acceptance,detail.client_accepted_at?copy.acceptedOn(date(detail.client_accepted_at)):copy.notAccepted]].map(([label,value])=><div key={label}><dt className="text-xs text-slate-500 dark:text-slate-300">{label}</dt><dd>{value}</dd></div>)}</dl>{detail.document_type==='quote'&&<p className="mt-4 text-xs">{copy.detail}</p>}</P6Drawer>}
  {edit!==undefined&&<P6Drawer title={edit?`${copy.edit} · ${labels[edit.document_type]}`:createLabel} onClose={()=>setEdit(undefined)}><P6BusinessForm dirty={dirty} valid={valid} onCancel={()=>setEdit(undefined)} onSave={async()=>{const payload={...fields,opportunityId:fields.opportunityId||null,amount:Number(fields.amount),validUntil:fields.validUntil||null};await formCommand(edit?'UPDATE_COMMERCIAL_DOCUMENT':'CREATE_COMMERCIAL_DOCUMENT',edit?.id??null,payload,reason);setEdit(undefined);}}>
   <label className="block text-sm">{copy.type} <span className="text-rose-600">*</span><select value={fields.type} disabled={Boolean(edit)||allowedTypes.length===1} onChange={e=>setFields({...fields,type:e.target.value as Fields['type']})} className={input}>{(edit?[edit.document_type]:allowedTypes).map(value=><option key={value} value={value}>{labels[value]}</option>)}</select></label>
   {field('title',copy.title,'text',true)}<label className="block text-sm">{copy.organization} <span className="text-rose-600">*</span><select required disabled={Boolean(edit)} value={fields.clientId} onChange={e=>setFields({...fields,clientId:e.target.value,opportunityId:''})} className={input}><option value="">{copy.selectOrganization}</option>{parties.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
   <label className="block text-sm">{copy.opportunity}<select disabled={Boolean(edit)} value={fields.opportunityId} onChange={e=>setFields({...fields,opportunityId:e.target.value})} className={input}><option value="">{copy.noOpportunity}</option>{opportunities.filter(o=>o.third_party_id===fields.clientId).map(o=><option key={o.id} value={o.id}>{o.title}</option>)}</select><span className="text-xs text-slate-500">{copy.opportunityHelp}</span></label>
   {field('amount',copy.amountEur,'number',true)}{field('issuedOn',copy.issued,'date',true)}{field('validUntil',copy.validUntil,'date')}
   <label className="block text-sm">{copy.reason} <span className="text-rose-600">*</span><input required value={reason} onChange={e=>setReason(e.target.value)} className={input}/><span className="text-xs text-slate-500">{copy.reasonHelp}</span></label>
  </P6BusinessForm></P6Drawer>}
  {accept&&<P6Drawer title={copy.recordAcceptance} onClose={()=>setAccept(null)}><p className="mb-4 text-sm">{copy.acceptanceHelp(accept.reference)}</p><P6BusinessForm dirty={Boolean(reason||evidence)} valid={Boolean(reason.trim()&&evidence.trim())} onCancel={()=>setAccept(null)} onSave={async()=>{await formCommand('ACCEPT_QUOTE',accept.id,{evidenceReference:evidence.trim()},reason);setAccept(null);}}><label className="block text-sm">{copy.evidence} <span className="text-rose-600">*</span><input required value={evidence} onChange={e=>setEvidence(e.target.value)} className={input}/><span className="text-xs text-slate-500">{copy.evidenceHelp}</span></label><label className="block text-sm">{copy.reason} <span className="text-rose-600">*</span><input required value={reason} onChange={e=>setReason(e.target.value)} className={input}/></label></P6BusinessForm></P6Drawer>}
 {linkedQuoteId&&<P6CostingSheet key={linkedQuoteId} orgId={orgId} quoteId={linkedQuoteId} sourceVersionId={context.costingVersionId} onClearSourceVersion={()=>updateContext({costingVersionId:'',costingDocumentId:''})} command={command} onClose={closeCostingSheet}/>}
 {linkedOrderId&&<P6OrderSheet key={linkedOrderId} orgId={orgId} orderId={linkedOrderId} command={command} onClose={closeOrderSheet} orderVersionId={context.orderVersionId} orderVersionOffset={context.orderVersionOffset} onOrderVersionChange={(orderVersionId,offset)=>updateContext({orderVersionId,orderVersionOffset:offset?String(offset):''})}/>}
 {ptfContext?.present&&!ptfQuote&&<P6CoverageNotice title={language==='EN'?'Source proposal unavailable':'Proposition source indisponible'} tone="warning" action={<P6Button onClick={()=>setPtfQuote(null)}>{copy.returnRegister}</P6Button>}>{language==='EN'?'Check the quote, version and document references.':'Vérifiez les références du devis, de la version et de la fiche.'}</P6CoverageNotice>}
 {ptfQuote&&ptfContext?.source&&<P6PtfSheet key={`${orgId}:${ptfQuote}:${ptfContext.source.document??''}:${ptfContext.source.version??''}`} orgId={orgId} quoteId={ptfQuote} source={ptfContext.source} history={ptfHistory} onHistoryChange={setPtfHistory} command={command} onClose={()=>setPtfQuote(null)}/>}
 </section>;
}
import {goldenInputClassName,goldenDatasetSelectClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
