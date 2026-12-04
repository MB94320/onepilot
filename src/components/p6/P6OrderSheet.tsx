'use client';
import {useLayoutEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import type {CostingLine} from '@/lib/business/costing';
import {orderLineTotal,orderTotal,orderAmountReconciliation,orderLinesFromCosting,readOrderLine,type StoredOrderLine,type OrderLine,type CommercialTerms,type OrderVariance} from '@/lib/business/orders';
import {goldenInputClassName,goldenSecondaryButtonClassName,useGoldenDiscardChanges} from '@/components/golden/GoldenPage';
import {P6DataTable} from './P6DataTable';
import {P6Button,P6ActionMenu,P6CoverageNotice,P6Drawer,P6EmptyState} from './P6Primitives';
import {P6BusinessForm} from './P6BusinessForm';
import {P6SemanticBadge} from './P6BusinessBadge';
import {P6CommercialTerms} from './P6CommercialTerms';
import {P6DateInput} from './P6DateInput';
import {formatP6Currency,formatP6Date,formatP6Number} from '@/lib/p6-ui/formatters';
import {orderSheetCopy,commercialTermsCopy,orderPublishRefusal} from './p6OrderSheetCopy';
import {commerceOrderQuoteHref,commerceOrderVersionOffset,commerceRecordId,readCommerceCostingReference} from '@/lib/business/commerceContinuity';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {useP6Tenant} from './P6TenantContext';
import {confirmOrderDraftReplacement,orderDraftHasReferenceData} from '@/lib/business/orderVersionDraft';
import {orderVersionPageSize,readOrderVersionPage} from '@/lib/business/orderVersionRead';
import {parseP6DateInput} from '@/lib/p6-ui/dateInput';
type Version={id:string;order_id:string;version:number;costing_version_id:string;quote_id:string;quote_reference:string;costing_version:number;ptf_version_id?:string|null;ptf_client_event_id?:string|null;lines:StoredOrderLine[];scope:string;commercial_terms:CommercialTerms;totals:{saleMinor:number;currency:string};variance:OrderVariance;status:'DRAFT'|'PUBLISHED';canPublish:boolean};
type Choice={id:string;quote_id:string;reference:string;title:string;version:number;currency:string};
type Detail={order:{id:string;title:string;reference:string;amount:number|string|null;currency?:string|null};sourceOpportunityId?:string|null;handover?:{projectId:string;versionId:string}|null;versions:Version[];versionsTotal:number;quoteOptions:Choice[];canCreate:boolean};
type Costing={id:string;quote_id:string;lines:CostingLine[];scope:string;commercial_terms:CommercialTerms};
const hasDeliveryDetails=(line:OrderLine)=>/^\d{4}-\d{2}-\d{2}$/.test(line.dueDate)&&parseP6DateInput(line.dueDate.replaceAll('-','/'),'en')!==null&&Boolean(line.deliverable.trim());
export function P6OrderSheet({orgId,orderId,command,onClose,orderVersionId,orderVersionOffset,onOrderVersionChange}:{orgId:string;orderId:string;onClose:()=>void;orderVersionId:string;orderVersionOffset:string;onOrderVersionChange:(versionId:string,offset:number)=>void;command:(operation:string,targetId:string|null,payload:Record<string,unknown>,reason:string)=>Promise<unknown>}){
 const preferredOffset=commerceOrderVersionOffset(orderVersionOffset),versionId=commerceRecordId(orderVersionId);
 const language=useP6SelectorLanguage()==='EN'?'EN':'FR';
 const {active,allowedModules,loading:tenantLoading,switching:tenantSwitching,error:tenantError}=useP6Tenant();
 const handoverContextReady=!tenantLoading&&!tenantSwitching&&!tenantError&&(active?.slug===orgId||active?.id===orgId);
 const copy=orderSheetCopy[language],termsCopy=commercialTermsCopy[language];
 const locale=language==='EN'?'en':'fr';
 const money=(minor:number,currency?:string|null)=>currency?formatP6Currency(minor/100,{locale,currency,precision:2}):formatP6Number(minor/100,{locale,precision:2});
 const termLabel=(field:string)=>Object.hasOwn(termsCopy.fields,field)?termsCopy.fields[field as keyof CommercialTerms]:
  Object.hasOwn(copy.varianceFields,field)?copy.varianceFields[field as keyof typeof copy.varianceFields]:copy.variance;
 const varianceTone=(status:string)=>status==='MATCH'?'success':status==='CRITICAL_VARIANCE'?'danger':status==='MAJOR_VARIANCE'||status==='MINOR_VARIANCE'?'warning':'neutral';
 const varianceLabel=(status:string)=>Object.hasOwn(copy.varianceStatuses,status)?copy.varianceStatuses[status as keyof typeof copy.varianceStatuses]:copy.notAvailable;
 const [editing,setEditing]=useState(false),[costingId,setCostingId]=useState(''),[lines,setLines]=useState<OrderLine[]>([]),[scope,setScope]=useState(''),[terms,setTerms]=useState<CommercialTerms>({}),[reason,setReason]=useState(''),[line,setLine]=useState<OrderLine|null>(null),[lineInitial,setLineInitial]=useState<OrderLine|null>(null),[publishing,setPublishing]=useState<Version|null>(null);
 const [publicationReadback,setPublicationReadback]=useState<string|null>(null);
 const attemptedPublication=useRef<string|null>(null);
 const {request:confirmChange,confirmation}=useGoldenDiscardChanges({title:copy.discardTitle,description:copy.discardBody,confirmLabel:copy.discardConfirm});
 const {request:confirmCopy,confirmation:copyConfirmation}=useGoldenDiscardChanges({title:copy.copyConfirmTitle,description:copy.copyConfirmBody,confirmLabel:copy.copyLines});
 const termsRef=useRef<HTMLDivElement>(null);
 const referenceReplacementPending=useRef(false);
 const [termsRevision,setTermsRevision]=useState(0);
 const endpoint=`/api/organizations/${encodeURIComponent(orgId)}/business`;
 const queryClient=useQueryClient();
 const orderQueryKey=['p6-order',orgId,orderId] as const;
 const query=useQuery({queryKey:[...orderQueryKey,preferredOffset,orderVersionId],retry:false,staleTime:0,queryFn:({signal})=>{
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(12_000)]);
  return readOrderVersionPage(orderId,orderVersionId,preferredOffset,async offset=>{
   const response=await fetch(`${endpoint}?module=commerce&orderDocument=${orderId}&offset=${offset}`,{signal:deadline,cache:'no-store',credentials:'same-origin'});
   if(!response.ok)throw Error('ORDER_VERSION_SOURCE_UNAVAILABLE');
   return await response.json() as Detail;
  },deadline);
 }});
 const result=query.isSuccess&&!query.isFetching&&!query.isPlaceholderData?query.data:null;
 const data=result?.page,offset=result?.offset??preferredOffset;
 const selected=orderVersionId?data?.versions.find(v=>v.id===versionId):data?.versions[0],choice=data?.quoteOptions.find(c=>c.id===costingId);
 const publicationScope=`${orgId}/${orderId}`;
 const publicationReadAllowed=handoverContextReady&&allowedModules.includes('commerce');
 const publishedConsultationHref=publicationReadAllowed&&query.isFetchedAfterMount
  &&data?.order.id===orderId&&selected?.order_id===orderId&&selected.status==='PUBLISHED'
  ? `/${encodeURIComponent(orgId)}/commandes-consultation/${encodeURIComponent(orderId)}`
  : null;
 const publicationCandidate=publicationReadAllowed&&query.isFetchedAfterMount&&query.fetchStatus!=='paused'&&selected?.status==='DRAFT'&&selected.canPublish?selected:null;
 const publicationAuthority=useRef<{scope:string;version:string|null;selection:string|null;canRead:boolean}|null>(null);
 useLayoutEffect(()=>{
  publicationAuthority.current={scope:publicationScope,version:publicationCandidate?.id??null,selection:versionId,canRead:publicationReadAllowed};
  return ()=>{publicationAuthority.current=null;};
 },[publicationScope,publicationCandidate?.id,versionId,publicationReadAllowed]);
 const publicationBound=Boolean(publishing&&publishing.id===versionId&&publishing.id===publicationCandidate?.id&&publishing.order_id===orderId);
 const publicationNotice=Boolean(publishing&&publicationReadback===publicationScope&&publishing.order_id===orderId&&publishing.id===versionId);
 const publicationConfirmed=publicationNotice&&publicationReadAllowed&&query.isFetchedAfterMount&&selected?.status==='PUBLISHED'&&selected.order_id===orderId;
 const validPublishReason=Boolean(reason.trim())&&reason.length<=2000;
 const sourceQuoteHref=selected?commerceOrderQuoteHref(orgId,selected.quote_id,orderId,selected.id,offset,selected.costing_version_id):null;
 const handover=handoverContextReady&&allowedModules.includes('projects')&&query.isFetchedAfterMount?data?.handover:null;
 const transferredProjectId=commerceRecordId(handover?.projectId),transferredVersionId=commerceRecordId(handover?.versionId);
 const selectedWasTransferred=selected?.id===transferredVersionId&&selected?.status==='PUBLISHED';
 const commerceWorkflow=`/${encodeURIComponent(orgId)}/commerce/workflow`;
 const quoteQuery=useQuery({queryKey:[...orderQueryKey,'reference-costing',choice?.quote_id,costingId],enabled:editing&&Boolean(choice),retry:false,staleTime:0,gcTime:0,
  queryFn:({signal})=>{
   const quoteId=choice?.quote_id;
   if(!quoteId)return null;
   const deadline=AbortSignal.any([signal,AbortSignal.timeout(12_000)]);
   return readCommerceCostingReference(quoteId,costingId,async pageOffset=>{
    const query=new URLSearchParams({module:'commerce',costingQuote:quoteId,offset:String(pageOffset)});
    const response=await fetch(`${endpoint}?${query}`,{signal:deadline,cache:'no-store'});
    if(!response.ok)throw Error('COSTING_SCOPE_UNAVAILABLE');
    return await response.json() as {quote:{id:string};versions:Costing[];versionsTotal:number};
   },deadline);
  },
 });
 const matchingCostings=choice&&quoteQuery.isSuccess&&!quoteQuery.isFetching&&!quoteQuery.isPlaceholderData&&quoteQuery.data?.quote.id===choice.quote_id
  ?quoteQuery.data.versions.filter(v=>v.id===choice.id&&v.quote_id===choice.quote_id):undefined;
 const referenceCosting=matchingCostings?.length===1?matchingCostings[0]:null;
 const referenceLoading=Boolean(choice&&(quoteQuery.isPending||quoteQuery.isFetching||quoteQuery.isPlaceholderData));
 const chosenCostingUnavailable=Boolean(costingId&&!referenceLoading&&!referenceCosting);
 const copyScope=useRef<Costing|null>(null);
 useLayoutEffect(()=>{copyScope.current=referenceCosting;return ()=>{copyScope.current=null;};},[referenceCosting,orgId,orderId]);
 const persistedLines=selected?.lines.map(readOrderLine)??[];
 const displayed=editing?lines:persistedLines;
 let total:number|null=null;
 try{if(editing||selected)total=orderTotal(displayed);}catch{}
 const amount=orderAmountReconciliation(total,data?.order.amount,editing?choice?.currency:selected?.totals.currency,data?.order.currency);
 const {minor:orderAmountMinor,recordedCurrency:orderCurrency,lineCurrency:currency}=amount;
 const amountIssue=amount.state==='amount-unavailable'?copy.amountUnavailable
  :amount.state==='currency-unavailable'?copy.amountCurrencyUnavailable
  :amount.state==='currency-mismatch'?copy.amountCurrencyMismatch(currency??'',orderCurrency??'')
  :amount.state==='lines-unavailable'?copy.amountLinesUnavailable
  :amount.state==='amount-mismatch'?(amount.delta===null?copy.amountMismatch:copy.amountDifference(money(Math.abs(amount.delta),orderCurrency),amount.delta>0))
  :null;
 const dirty=editing&&(Boolean(costingId||scope.trim()||reason.trim())||lines.length>0||Object.values(terms).some(Boolean));
 function begin(){setCostingId(selected?.costing_version_id??'');setLines(persistedLines.map(line=>({...line})));setScope(selected?.scope??'');setTerms(selected?.commercial_terms??{});setReason('');setEditing(true);}
 const referenceDataEntered=()=>orderDraftHasReferenceData(lines,scope,terms,Boolean(termsRef.current?.querySelector('[aria-invalid="true"]')));
 async function changeCosting(id:string){
  if(id===costingId)return;
  await confirmOrderDraftReplacement(referenceReplacementPending,referenceDataEntered(),confirmChange,()=>{
   setCostingId(id);setLines([]);setScope('');setTerms({});setTermsRevision(value=>value+1);
  });
 }
 async function fromQuote(){
  if(!referenceCosting||copyScope.current!==referenceCosting||lines.length>0)return;
  await confirmOrderDraftReplacement(referenceReplacementPending,referenceDataEntered(),confirmCopy,()=>{
   if(copyScope.current!==referenceCosting)return;
   setLines(orderLinesFromCosting(referenceCosting.lines,referenceCosting.commercial_terms??{}));
   setScope(referenceCosting.scope);setTerms({...referenceCosting.commercial_terms});setTermsRevision(value=>value+1);
  });
 }
 function editLine(current?:OrderLine){setLine(current?{...current}:{id:crypto.randomUUID(),lot:'',designation:'',quantity:'1',unitPrice:'0.00',dueDate:terms.deliveryDate??'',deliverable:'',status:'PENDING'});setLineInitial(current??null);}
 const incompleteLines=editing?lines.filter(line=>!hasDeliveryDetails(line)):[];
 const versionValid=Boolean(data?.canCreate&&referenceCosting&&amount.state==='matched'&&scope.trim()&&reason.trim()&&!incompleteLines.length);
 async function saveVersion(){
  if(incompleteLines.length)throw Error(copy.completeDeliveryLines);
  if(!data?.canCreate||!referenceCosting||copyScope.current!==referenceCosting||referenceReplacementPending.current)throw Error(copy.missingQuote);
  if(amountIssue)throw Error(amountIssue);
  if(!versionValid)throw Error(copy.missingQuote);
  const saved=await command('CREATE_ORDER_VERSION',orderId,{costingVersionId:costingId,lines,scope:scope.trim(),commercialTerms:terms},reason) as {id:string};
  await queryClient.invalidateQueries({queryKey:orderQueryKey,refetchType:'none'});
  onOrderVersionChange(saved.id,0);
  setEditing(false);
  if(offset===0)await query.refetch();
 }
 function beginPublication(){
  if(!publicationCandidate||publicationAuthority.current?.scope!==publicationScope||publicationAuthority.current.version!==publicationCandidate.id)return;
  attemptedPublication.current=null;
  setPublicationReadback(null);
  setPublishing(publicationCandidate);
  setReason('');
  if(orderVersionId!==publicationCandidate.id)onOrderVersionChange(publicationCandidate.id,offset);
 }
 async function verifyPublication(){
  const authority=publicationAuthority.current;
  if(authority?.scope!==publicationScope||!authority.canRead||!publishing||authority.selection!==publishing.id)return;
  await query.refetch({cancelRefetch:false});
 }
 async function publishVersion(){
  if(!publishing||!publicationBound||!validPublishReason||
     publicationAuthority.current?.scope!==publicationScope||publicationAuthority.current.version!==publishing.id)throw Error(copy.publishUnavailable);
  if(attemptedPublication.current===publishing.id)return;
  attemptedPublication.current=publishing.id;
  try{await command('PUBLISH_ORDER_VERSION',publishing.id,{},reason);}
  catch(error){
   const refusal=orderPublishRefusal(error,language);
   if(refusal){attemptedPublication.current=null;throw Error(refusal);}
  }
  if(publicationAuthority.current?.scope!==publicationScope)return;
  setPublicationReadback(publicationScope);
  await verifyPublication();
 }
 function returnFromPublication(){
  setPublishing(null);
  setPublicationReadback(null);
  setReason('');
 }
 function close(){onClose();} // GoldenDrawer owns the shared dirty-form guard.
 return <P6Drawer title={line?copy.line:publishing?copy.publish:copy.drawer} subtitle={data?.order.reference} onClose={close}>
 {publicationNotice?<P6CoverageNotice title={publicationConfirmed?copy.publishConfirmed:copy.publishUnconfirmed} tone={publicationConfirmed||query.isFetching?'info':'warning'} action={
  publicationConfirmed?<P6Button onClick={returnFromPublication}>{copy.publishReturn}</P6Button>:publicationReadAllowed?<P6Button loading={query.isFetching} disabled={query.isFetching} onClick={()=>void verifyPublication()}>{copy.publishReadback}</P6Button>:undefined
 }>{query.isFetching?copy.publishChecking:publicationConfirmed?copy.publishConfirmedBody:copy.publishUnconfirmedBody}</P6CoverageNotice>:
 query.error?<P6EmptyState title={copy.unavailable} description={copy.unavailableBody} action={<P6Button onClick={()=>void query.refetch()}>{copy.retry}</P6Button>}/>:query.isPending||query.isFetching||query.isPlaceholderData?<p role="status">{copy.loading}</p>:orderVersionId&&!selected?<P6EmptyState title={copy.versionUnavailable} description={copy.versionUnavailableBody} action={<P6Button onClick={()=>onOrderVersionChange('',0)}>{copy.seeVersions}</P6Button>}/>:line?<P6BusinessForm dirty={!lineInitial||JSON.stringify(line)!==JSON.stringify(lineInitial)} valid={(()=>{try{orderLineTotal(line);return hasDeliveryDetails(line);}catch{return false;}})()} onCancel={()=>setLine(null)} onSave={async()=>{setLines(current=>current.some(l=>l.id===line.id)?current.map(l=>l.id===line.id?line:l):[...current,line]);setLine(null);}}>
 <div className="grid gap-3 sm:grid-cols-2">{(['lot','designation','reference','quantity','unitPrice','dueDate','deliverable','milestone','comment'] as const).map(key=><label key={key} className="text-sm">{key==='unitPrice'&&currency?`${copy.fields.unitPrice} (${currency})`:copy.fields[key]}{['lot','designation','quantity','unitPrice','dueDate','deliverable'].includes(key)&&<span className="text-rose-600 dark:text-rose-400"> *</span>}{key==='dueDate'?<P6DateInput aria-label={copy.fields.dueDate} required value={line.dueDate} onValueChange={value=>setLine({...line,dueDate:value})}/>:<input type="text" inputMode={['quantity','unitPrice'].includes(key)?'decimal':undefined} required={['lot','designation','quantity','unitPrice','dueDate','deliverable'].includes(key)} className={goldenInputClassName} value={line[key]??''} onChange={e=>setLine({...line,[key]:e.target.value})}/>}</label>)}<label className="text-sm">{copy.lineOffer}<select className={goldenInputClassName} value={line.quoteLineId??''} onChange={e=>setLine({...line,quoteLineId:e.target.value||undefined})}><option value="">{copy.newLine}</option>{referenceCosting?.lines.map(l=><option key={l.id} value={l.id}>{l.lot} · {l.designation}</option>)}</select></label><label className="text-sm">{copy.fields.status}<select className={goldenInputClassName} value={line.status} onChange={e=>setLine({...line,status:e.target.value as OrderLine['status']})}>{['PENDING','ACTIVE','DELIVERED','CANCELLED'].map(status=><option key={status} value={status}>{copy.statuses[status as OrderLine['status']]}</option>)}</select></label></div>
 </P6BusinessForm>:publishing?<P6BusinessForm dirty={Boolean(reason.trim())} valid={validPublishReason} disabledReason={publicationBound?undefined:copy.publishUnavailable} submitLabel={copy.publishVersion(publishing.version)} onCancel={returnFromPublication} onSave={publishVersion}>
  <p>{copy.publishHelp}</p><label className="block text-sm">{copy.reason} <span className="text-rose-600 dark:text-rose-400">*</span><input name="publicationReason" required maxLength={2000} className={goldenInputClassName} value={reason} onChange={e=>setReason(e.target.value)}/><span className="mt-1 block text-xs">{copy.publishReason}</span></label>
 </P6BusinessForm>:<>
 <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p>{data?.order.title}</p>{!editing&&data?.canCreate&&<P6Button disabled={!data.quoteOptions.length} disabledReason={copy.noEligible} onClick={begin}>{selected?copy.newVersion:copy.create}</P6Button>}</div>
 {!editing&&(data?.sourceOpportunityId||sourceQuoteHref||publishedConsultationHref)&&<nav aria-label={copy.origin} className="mb-3 flex flex-wrap gap-2">
  {data?.sourceOpportunityId&&<Link className={goldenSecondaryButtonClassName} prefetch={false} href={`${commerceWorkflow}?avvOpportunityId=${encodeURIComponent(data.sourceOpportunityId)}`}>{copy.openAvv}</Link>}
  {sourceQuoteHref&&<Link className={goldenSecondaryButtonClassName} prefetch={false} href={sourceQuoteHref}>{copy.openQuote}</Link>}
  {publishedConsultationHref&&<Link className={goldenSecondaryButtonClassName} prefetch={false} href={publishedConsultationHref}>{copy.openPublishedConsultation}</Link>}
 </nav>}
 {!editing&&data&&handoverContextReady&&query.isFetchedAfterMount&&<div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label={copy.handover}>
  {selectedWasTransferred&&transferredProjectId&&
   <Link className={goldenSecondaryButtonClassName} prefetch={false} href={`/${encodeURIComponent(orgId)}/projects/${transferredProjectId}`}>{copy.openTransferredProject}</Link>}
  {transferredProjectId&&transferredVersionId&&selected?.id!==transferredVersionId&&
   <P6Button onClick={()=>onOrderVersionChange(transferredVersionId,offset)}>{copy.openTransferredVersion}</P6Button>}
  {(!transferredProjectId||!transferredVersionId||selected?.id===transferredVersionId&&!selectedWasTransferred)&&
   <p className="text-sm">{copy.handoverUnavailable}</p>}
 </div>}
 {!editing&&<><label className="block text-sm">{copy.version}<select className={goldenInputClassName} value={selected?.id??''} onChange={e=>onOrderVersionChange(e.target.value,offset)}>{data?.versions.map(v=><option key={v.id} value={v.id}>V{v.version} · {v.status==='PUBLISHED'?copy.published:copy.draft} · {v.quote_reference} {copy.costing} V{v.costing_version}</option>)}</select></label><div className="my-3 flex flex-wrap justify-end gap-2"><span className="text-xs">{copy.versionCount(formatP6Number(data?.versionsTotal??0,{locale}),data?.versionsTotal===1)}</span><P6Button disabled={!offset} onClick={()=>onOrderVersionChange('',Math.max(0,offset-orderVersionPageSize))}>{copy.newer}</P6Button><P6Button disabled={offset+orderVersionPageSize>=(data?.versionsTotal??0)} onClick={()=>onOrderVersionChange('',offset+orderVersionPageSize)}>{copy.older}</P6Button>{publicationCandidate&&<P6Button onClick={beginPublication}>{copy.publish}</P6Button>}</div>{!selected&&<P6EmptyState title={copy.empty} description={data?.canCreate&&!data.quoteOptions.length?copy.noEligible:copy.emptyBody}/>}</>}
 {editing&&<div className="my-3 space-y-3"><label className="block text-sm">{copy.referenceOffer} <span className="text-rose-600 dark:text-rose-400">*</span><select required className={goldenInputClassName} value={costingId} onChange={e=>void changeCosting(e.target.value)}><option value="">{copy.chooseOffer}</option>{data?.quoteOptions.map(c=><option key={c.id} value={c.id}>{c.reference} · {c.title} · {copy.costing} V{c.version}</option>)}</select><span className="text-xs">{copy.choiceScope}</span></label>{referenceLoading&&<p role="status">{copy.readingQuote}</p>}{chosenCostingUnavailable&&<div role="alert" className="flex flex-wrap items-center gap-2 text-sm"><p>{copy.missingQuote}</p>{choice&&<P6Button onClick={()=>void quoteQuery.refetch()}>{copy.retry}</P6Button>}</div>}<div className="flex flex-wrap gap-2"><P6Button disabled={!referenceCosting||lines.length>0} onClick={()=>void fromQuote()}>{copy.copyLines}</P6Button><P6Button disabled={!referenceCosting||lines.length>=200} onClick={()=>editLine()}>{copy.addLine}</P6Button></div></div>}
 <P6DataTable label={copy.orderLines} rows={displayed} exportConfig={{fileName:`p6one-commande-${data?.order.reference??'commande'}`}} emptyTitle={copy.noLines} emptyDescription={copy.noLinesBody} columns={[
 {key:'lot',label:copy.fields.lot,value:l=>l.lot,filter:{kind:'text'}},{key:'designation',label:copy.fields.designation,value:l=>l.designation,filter:{kind:'text'}},{key:'reference',label:copy.fields.reference,value:l=>l.reference??'',filter:{kind:'text'}},{key:'quantity',label:copy.fields.quantity,value:l=>Number(l.quantity),filter:{kind:'number'}},{key:'price',label:copy.fields.unitPrice,value:l=>Number(l.unitPrice),render:l=>money(Math.round(Number(l.unitPrice)*100),currency),filter:{kind:'number'}},{key:'total',label:copy.total,value:l=>orderLineTotal(l)/100,render:l=>money(orderLineTotal(l),currency),filter:{kind:'number'}},{key:'dueDate',label:copy.fields.dueDate,value:l=>l.dueDate,render:l=>formatP6Date(l.dueDate,{locale}),filter:{kind:'date'}},{key:'deliverable',label:copy.fields.deliverable,value:l=>l.deliverable,filter:{kind:'text'}},{key:'milestone',label:copy.fields.milestone,value:l=>l.milestone??'',filter:{kind:'text'}},{key:'status',label:copy.fields.status,value:l=>l.status,render:l=><P6SemanticBadge label={copy.statuses[l.status]} tone={l.status==='DELIVERED'?'success':l.status==='CANCELLED'?'neutral':l.status==='ACTIVE'?'info':'warning'}/>,filter:{kind:'status',options:[...new Set(displayed.map(l=>l.status))].sort().map(value=>({value,label:copy.statuses[value]}))}},{key:'comment',label:copy.fields.comment,value:l=>l.comment??'',filter:{kind:'text'}}
 ]} actions={editing?l=><P6ActionMenu label={l.designation} onEdit={()=>editLine(l)} onDelete={()=>setLines(current=>current.filter(v=>v.id!==l.id))}/>:undefined}/>
 {incompleteLines.length>0&&<aside className="my-3 space-y-2" aria-label={copy.completeDeliveryLines}>
  <p role="status" className="text-sm">{copy.completeDeliveryLines}</p>
  <ul className="flex flex-wrap gap-2">{incompleteLines.map(line=><li key={line.id}>
   <P6Button onClick={()=>editLine(line)}>{copy.completeDeliveryLine(line.designation)}</P6Button>
  </li>)}</ul>
 </aside>}
 <div className="my-3 space-y-1 text-sm">
  <p>{copy.totalLines} · {total===null?copy.notAvailable:money(total,currency)} · {copy.orderAmount} · {orderAmountMinor===null?copy.notAvailable:money(orderAmountMinor,orderCurrency)}</p>
  {editing&&referenceCosting&&amountIssue&&<p role="status">{amountIssue}</p>}
  {data&&orderAmountMinor!==null&&!amount.currencyDeclared&&<p>{copy.orderCurrencyMissing}</p>}
 </div>
 {!editing&&selected&&<p className="my-2 break-words text-xs">{selected.ptf_version_id&&selected.ptf_client_event_id?copy.ptf(selected.ptf_version_id,selected.ptf_client_event_id):copy.noPtf}</p>}
 {!editing&&selected&&<section className="my-4 space-y-3"><h3 className="text-sm font-semibold">{copy.reconcile}</h3><P6SemanticBadge label={varianceLabel(selected.variance.status)} tone={varianceTone(selected.variance.status)}/><p className="text-xs">{copy.varianceHelp}</p><P6DataTable label={copy.variances} rows={selected.variance.items.map((item,i)=>({...item,id:String(i)}))} emptyTitle={copy.noVariance} emptyDescription={copy.noVarianceBody} columns={[{key:'field',label:copy.comparison,value:item=>termLabel(item.field)},{key:'status',label:copy.variance,value:item=>varianceLabel(item.status),render:item=><P6SemanticBadge label={varianceLabel(item.status)} tone={varianceTone(item.status)}/>},{key:'quoted',label:copy.quote,value:item=>item.quoted??copy.lineDetails},{key:'ordered',label:copy.order,value:item=>item.ordered??copy.lineDetails},{key:'reason',label:copy.details,value:item=>item.reason??copy.lineChange}]}/></section>}
 {editing?<P6BusinessForm dirty={dirty} valid={versionValid} onCancel={()=>setEditing(false)} onSave={saveVersion}><label className="block text-sm">{copy.editScope} <span className="text-rose-600 dark:text-rose-400">*</span><textarea required className={goldenInputClassName} value={scope} onChange={e=>setScope(e.target.value)}/></label><div ref={termsRef}><P6CommercialTerms key={termsRevision} value={terms} onChange={setTerms}/></div><label className="block text-sm">{copy.reason} <span className="text-rose-600 dark:text-rose-400">*</span><input required className={goldenInputClassName} value={reason} onChange={e=>setReason(e.target.value)}/></label><p className="text-xs">{copy.saveHelp}</p></P6BusinessForm>:selected&&<><h3 className="mt-4 font-semibold">{copy.orderScope}</h3><p className="mb-4 whitespace-pre-wrap text-sm">{selected.scope}</p><P6CommercialTerms value={selected.commercial_terms}/></>}
 </>}
 {confirmation}{copyConfirmation}</P6Drawer>;
}
