'use client';

import {useEffect, useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Button} from '@/components/p6/P6Primitives';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useAuth} from '@/lib/AuthContext';
import {assertBillingBlEvidencePdf} from '@/lib/finance/billingBlEvidenceIntake';
import {documentCataloguePath} from '@/lib/business/documentReferences';
import {resourcePatternForSave, resourceRateFraction} from '@/lib/hr/resourceContracts';
import {createClient} from '@/lib/supabase/client';
import HrWeeklyWorkPatternFields, {calculateWeeklyWorkPatternSummary,type WeeklyWorkPatternValue} from './HrWeeklyWorkPatternFields';
import {ResourceFormShell} from './ResourceFormShell';

const bucket='p6one-demo360-private';
const week=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
type Terms={contractId:string;employeeId:string;effectiveOn:string;activityRate:number;days:Record<string,{morningHours:number|string;afternoonHours:number|string}>};
type Receipt={documentId:string;versionId:string;state:'PENDING'|'ACTIVE'|'REJECTED';terms:Terms;contractUpdatedAt:string;
 uploaded?:boolean;registered?:boolean;registrationAvailable?:boolean;bucket?:string;path?:string;etag?:string;objectId?:string};
type Context={employeeId:string;ongoing?:boolean;role:'deposit'|'review';contractId:string;versionId:string;current:Receipt|null};
type Contract={updatedAt:string;activityRate:string;startDate:string;endDate?:string|null;pattern:WeeklyWorkPatternValue};
type Props={organizationId:string;employeeId:string;context:Context;contract?:Contract;refresh:()=>Promise<unknown>;onClose:()=>void;onSaved:()=>void|Promise<void>};
const db=createClient();

async function call<T>(name:string,parameters:Record<string,unknown>):Promise<T>{
 const {data,error}=await db.rpc(name as never,parameters as never);
 if(error)throw Error(error.message,{cause:error});
 return data as T;
}

function checkReceipt(receipt:Receipt,employeeId:string,contractId:string,versionId:string,documentId?:string){
 if(!receipt||receipt.versionId!==versionId||!uuid.test(receipt.documentId)||documentId&&receipt.documentId!==documentId
  ||!['PENDING','ACTIVE','REJECTED'].includes(receipt.state)||receipt.terms?.employeeId!==employeeId||receipt.terms.contractId!==contractId){
  throw Error('RH_AMENDMENT_UNCONFIRMED');
 }
 return receipt;
}

export function useHrContractAmendmentContext(organizationId:string,employeeId:string|null|undefined,enabled:boolean,reviewVersion?:string|null){
 const actor=useAuth().rawUser?.id;
 return useQuery({
  queryKey:['hr-contract-amendment-context',organizationId,employeeId,actor,reviewVersion],
  enabled:Boolean(enabled&&organizationId&&actor&&(employeeId||reviewVersion&&uuid.test(reviewVersion))),retry:false,gcTime:0,refetchOnWindowFocus:false,
  queryFn:async()=>{
   try{
    const context=await call<Context|null>('p6one_hr_amendment_ged_context',{p_tenant:organizationId,p_employee:employeeId??null,p_review_version:reviewVersion??null});
    if(!context)return null;
    if(!uuid.test(context.employeeId)||employeeId&&context.employeeId!==employeeId||reviewVersion&&context.versionId!==reviewVersion||!uuid.test(context.versionId)||!uuid.test(context.contractId)||!['deposit','review'].includes(context.role))throw Error('RH_AMENDMENT_UNCONFIRMED');
    if(context.current)checkReceipt(context.current,context.employeeId,context.contractId,context.versionId);
    return context;
   }catch(cause){
    if(cause instanceof Error&&typeof cause.cause==='object'&&cause.cause&&'code' in cause.cause&&cause.cause.code==='PGRST202')return null;
    throw cause;
   }
  },
 });
}

export function HrContractAmendmentReview({organizationId,versionId,onClose}:{organizationId:string;versionId:string;onClose:()=>void}){
 const english=useP6SelectorLanguage()==='EN';
 const actor=useAuth().rawUser?.id;
 const query=useHrContractAmendmentContext(organizationId,null,true,versionId);
 if(query.isPending&&query.fetchStatus==='fetching')return <p role="status">{english?'Loading the assigned review…':'Chargement de la revue attribuée…'}</p>;
 if(query.data?.role!=='review')return <p role="status">{english?'No active review is assigned to this account for this version.':'Aucune revue active de cette version n’est attribuée à ce compte.'}</p>;
 return <HrContractAmendmentForm key={JSON.stringify([organizationId,versionId,actor])} organizationId={organizationId}
  employeeId={query.data.employeeId} context={query.data} refresh={()=>query.refetch()} onClose={onClose} onSaved={onClose}/>;
}

export function HrContractAmendmentForm({organizationId,employeeId,context,contract,refresh,onClose,onSaved}:Props){
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const weekday=new Intl.DateTimeFormat(english?'en':'fr',{weekday:'long',timeZone:'UTC'});
 const {role,contractId,versionId,current}=context;
 const [effectiveOn,setEffectiveOn]=useState('');
 const [rate,setRate]=useState(contract?.activityRate??'');
 const [days,setDays]=useState(contract?.pattern);
 const [file,setFile]=useState<File|null>(null);
 const [preview,setPreview]=useState<{objectId:string;etag:string;url:string}|null>(null);
 const [previewLoaded,setPreviewLoaded]=useState(false);
 const [reviewed,setReviewed]=useState(false);
 const [pending,setPending]=useState(false);
 const [error,setError]=useState('');
 const previewUrl=preview?.url;
 useEffect(()=>()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);},[previewUrl]);
 const nominal=days?.fullTimeReference?Object.values(days.fullTimeReference.dailyHours).reduce((sum,value)=>sum+value,0):null;
 const fraction=resourceRateFraction(rate);
 const schedule=days?resourcePatternForSave(days):null;
 const validTerms=Boolean(contract&&days&&schedule&&fraction&&fraction>0&&fraction<=1&&nominal
  &&Math.abs(calculateWeeklyWorkPatternSummary(days).weeklyHours/nominal-fraction)<0.0005
  &&effectiveOn&&effectiveOn>contract.startDate&&(!contract.endDate||effectiveOn<=contract.endDate));
 const registrationReady=Boolean(role==='deposit'&&current?.state==='ACTIVE'&&current.registrationAvailable&&!current.registered);
 const uploadReady=Boolean(role==='deposit'&&file&&(!current&&validTerms||current?.state==='PENDING'&&!current.uploaded));
 const reviewReady=Boolean(role==='review'&&current?.state==='PENDING'&&preview&&previewLoaded&&reviewed);

 function path(receipt:Receipt){return organizationId+'/'+receipt.documentId+'/'+versionId+'/contract-amendment.pdf';}

 async function command(action:string,input?:Record<string,unknown>,etag?:string){
  const receipt=await call<Receipt>('p6one_hr_amendment_ged_command',{
   p_tenant:organizationId,p_version:versionId,p_action:action,p_input:input??null,p_etag:etag??null,
  });
  return checkReceipt(receipt,employeeId,contractId,versionId,current?.documentId);
 }

 async function run(operation:()=>Promise<void>){
  setPending(true);
  setError('');
  try{await operation();}
  catch(cause){
   const code=cause instanceof Error?cause.message:'';
   setError(code==='RH_AMENDMENT_GED_FILE_CHANGED'
    ?text('Le PDF a changé. Rouvrez la pièce avant de décider.','The PDF changed. Reopen it before making a decision.')
    :code==='RH_AMENDMENT_STALE_CONTRACT'||code==='RH_AMENDMENT_GED_STALE_CONTRACT'
      ?text('Le contrat a changé depuis la préparation. Rechargez la fiche.','The contract changed after preparation. Reload the record.')
      :code==='RH_AMENDMENT_DATED_SOURCE_CONFLICT'
       ?text('Des temps, absences ou contrats couvrent déjà la période choisie.','Time, absences or contracts already cover the selected period.')
       :text('L’action n’a pas pu être confirmée. Relisez le statut avant de réessayer.','The action could not be confirmed. Refresh the status before trying again.'));
  }finally{setPending(false);}
 }

 async function openPreview(){
  setPreview(null);
  setReviewed(false);
  setPreviewLoaded(false);
  await run(async()=>{
   const inspected=await command('inspect');
   if(inspected.state!=='PENDING'||inspected.bucket!==bucket||inspected.path!==path(inspected)
    ||!inspected.etag||!inspected.objectId||!uuid.test(inspected.objectId))throw Error('RH_AMENDMENT_UNCONFIRMED');
   const {data,error:downloadError}=await db.storage.from(bucket).download(inspected.path);
   if(downloadError||!data)throw Error('RH_AMENDMENT_UPLOAD_UNAVAILABLE');
   await assertBillingBlEvidencePdf(data);
   setPreview({url:URL.createObjectURL(data),objectId:inspected.objectId,etag:inspected.etag});
  });
 }

 async function decide(action:'approve'|'reject'){
  if(!reviewReady||!preview)return;
  await run(async()=>{
   const result=await command(action,undefined,preview.etag);
   if(result.state!==(action==='approve'?'ACTIVE':'REJECTED'))throw Error('RH_AMENDMENT_UNCONFIRMED');
   setPreview(null);
   setReviewed(false);
   await refresh();
  });
 }

 function submit(event:React.FormEvent){
  event.preventDefault();
  if(pending)return;
  if(reviewReady){void decide('approve');return;}
  if(registrationReady&&current){
   void run(async()=>{
    const result=await call<{contractId:string;employeeId:string;versionId:string;effectiveOn:string;activityRate:number}>('p6one_hr_record_contract_amendment',{
     p_organization_id:organizationId,p_employee_id:employeeId,p_contract_id:contractId,
     p_expected_updated_at:current.contractUpdatedAt,p_amendment_id:versionId,p_effective_on:current.terms.effectiveOn,
     p_activity_rate:current.terms.activityRate,p_days:current.terms.days,p_document_id:current.documentId,p_version_id:versionId,
    });
    if(!result||result.contractId!==versionId||result.employeeId!==employeeId||result.versionId!==versionId
     ||result.effectiveOn!==current.terms.effectiveOn||result.activityRate!==current.terms.activityRate)throw Error('RH_AMENDMENT_UNCONFIRMED');
    await refresh();
    await onSaved();
   });
  }else if(uploadReady&&file){
   void run(async()=>{
    await assertBillingBlEvidencePdf(file);
    const reserved=current??await command('reserve',{
     effectiveOn,activityRate:fraction,days:schedule?.days,contractUpdatedAt:contract?.updatedAt,
     ...(context.ongoing?{employeeId,contractId}:{}),
    });
    if(reserved.state!=='PENDING'||reserved.bucket&&reserved.bucket!==bucket||reserved.path&&reserved.path!==path(reserved))throw Error('RH_AMENDMENT_UNCONFIRMED');
    const exactPath=path(reserved);
    const {data,error:uploadError}=await db.storage.from(bucket).upload(exactPath,file,{contentType:'application/pdf',upsert:false});
    if(uploadError||data?.path!==exactPath){
     await refresh();
     throw Error('RH_AMENDMENT_UPLOAD_UNCONFIRMED');
    }
    setFile(null);
    await refresh();
   });
  }
 }

 return <ResourceFormShell title={text('Avenant au contrat','Contract amendment')}
  description={role==='review'
   ?text('Lisez le PDF privé sans quitter ce formulaire, puis comparez-le aux conditions affichées avant de rendre votre décision.','Read the private PDF in this form, then compare it with the displayed terms before deciding.')
   :text('Préparez les conditions et déposez le PDF. Un autre compte habilité doit approuver la pièce avant l’enregistrement de l’avenant.','Prepare the terms and upload the PDF. An independent authorized account must approve it before the amendment is recorded.')}
  onClose={onClose} onSubmit={submit} dirty={Boolean(!current&&(effectiveOn||file))} busy={pending}
  valid={!pending&&(registrationReady||uploadReady||reviewReady)}
  submitLabel={role==='review'?text('Approuver la pièce','Approve evidence'):registrationReady?text('Enregistrer l’avenant','Record amendment'):text('Déposer le PDF','Upload PDF')}>
   <div className="space-y-4">
    {error&&<p role="alert">{error}</p>}
    {current&&<p role="status">{current.registered?text('Avenant enregistré.','Amendment recorded.'):current.state==='ACTIVE'
     ?text('Pièce approuvée.','Evidence approved.'):current.state==='REJECTED'?text('Pièce refusée.','Evidence rejected.')
      :current.uploaded?text('PDF déposé. Revue indépendante attendue.','PDF uploaded. Independent review pending.'):text('Version réservée. PDF attendu.','Version reserved. PDF pending.')}</p>}
    {current&&<p>{text('Date d’effet','Effective date')} · <time>{current.terms.effectiveOn}</time> · {Math.round(current.terms.activityRate*1000)/10}%</p>}
    {current&&<dl className="grid gap-2 text-sm sm:grid-cols-2">{week.map((day,index)=><div key={day}>
     <dt className="font-medium">{weekday.format(new Date(Date.UTC(2026,0,5+index)))}</dt>
     <dd>{text('Matin','Morning')} {current.terms.days[day]?.morningHours} h · {text('Après-midi','Afternoon')} {current.terms.days[day]?.afternoonHours} h</dd>
    </div>)}</dl>}
    {role==='deposit'&&current?.state==='PENDING'&&current.uploaded&&
     <label className="block">{text('Lien P6ONE pour le réviseur habilité','P6ONE link for the authorized reviewer')}
      <input className={goldenInputClassName+' w-full'} readOnly value={window.location.origin+documentCataloguePath(organizationId,current.documentId)+'&hr_amendment='+versionId} onFocus={event=>event.target.select()}/>
     </label>}
    {role==='deposit'&&!current&&days&&<fieldset disabled={pending} className="space-y-4">
     <div className="grid gap-3 sm:grid-cols-2">
      <label>{text('Date d’effet','Effective date')}<P6DateInput value={effectiveOn} max={contract?.endDate??undefined} required onValueChange={setEffectiveOn}/></label>
      <label>{text('Quotité (%)','Activity rate (%)')}<input className={goldenInputClassName+' w-full'} inputMode="decimal" value={rate} onChange={event=>setRate(event.target.value)} required/></label>
     </div>
     <HrWeeklyWorkPatternFields value={days} workingTimeType={fraction===1?'full_time':'part_time'} referenceWeeklyHours={nominal} onChange={setDays}/>
    </fieldset>}
    {role==='deposit'&&(!current||current.state==='PENDING'&&!current.uploaded)&&
     <label className="block">{text('Avenant au format PDF','Amendment PDF')}<input className={goldenInputClassName+' w-full'} type="file" accept="application/pdf,.pdf" disabled={pending} onChange={event=>setFile(event.target.files?.[0]??null)}/></label>}
    {role==='review'&&current?.state==='PENDING'&&current.uploaded&&!preview&&
     <P6Button type="button" disabled={pending} onClick={()=>void openPreview()}>{text('Ouvrir le PDF dans ce formulaire','Open the PDF in this form')}</P6Button>}
    {preview&&<>
     <iframe title={text('Aperçu privé de l’avenant','Private amendment preview')} className="h-[65vh] min-h-72 w-full rounded border" src={preview.url} onLoad={()=>setPreviewLoaded(true)}/>
     <label className="flex items-start gap-2"><input type="checkbox" checked={reviewed} disabled={pending||!previewLoaded} onChange={event=>setReviewed(event.target.checked)}/>
      {text('J’ai lu le PDF et comparé ses conditions aux conditions affichées.','I read the PDF and compared its terms with the displayed terms.')}</label>
     <P6Button type="button" disabled={!reviewReady||pending} onClick={()=>void decide('reject')}>{text('Refuser la pièce','Reject evidence')}</P6Button>
    </>}
    {role==='deposit'&&context.ongoing&&current?.state==='PENDING'&&
     <P6Button type="button" disabled={pending} onClick={()=>void run(async()=>{
       const result=await command('cancel');
       if(result.state!=='REJECTED')throw Error('RH_AMENDMENT_UNCONFIRMED');
       await refresh();
     })}>{text('Annuler cette préparation','Cancel this preparation')}</P6Button>}
    {current?.state==='PENDING'&&!preview&&<P6Button type="button" disabled={pending} onClick={()=>void run(async()=>{await refresh();})}>{text('Actualiser le statut','Refresh status')}</P6Button>}
   </div>
 </ResourceFormShell>;
}
