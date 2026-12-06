'use client';

import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Button} from '@/components/p6/P6Primitives';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useAuth} from '@/lib/AuthContext';
import {resourcePatternForSave, resourceRateFraction} from '@/lib/hr/resourceContracts';
import {createClient} from '@/lib/supabase/client';
import type {DocumentVersionRead} from '@/lib/business/documentReferences';
import HrWeeklyWorkPatternFields, {calculateWeeklyWorkPatternSummary,type WeeklyWorkPatternValue} from './HrWeeklyWorkPatternFields';
import {ResourceFormShell} from './ResourceFormShell';

type Props={
 organizationId:string;employeeId:string;contractId:string;updatedAt:string;activityRate:string;
 startDate:string;endDate?:string|null;pattern:WeeklyWorkPatternValue;onClose:()=>void;onSaved:()=>void|Promise<void>;
};
type GedDocument={id:string;code:string;title:string;module_key:string;category:string;status:string};
const db=createClient();

async function ged<T>(uri:string):Promise<T>{
 const response=await fetch(uri,{cache:'no-store'});
 if(!response.ok)throw Error('GED_REFERENCE_UNAVAILABLE');
 return response.json();
}

/** Record the already approved private GED version and the exact schedule terms. */
export function HrContractAmendmentForm({organizationId,employeeId,contractId,updatedAt,activityRate,startDate,endDate,pattern,onClose,onSaved}:Props){
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const account=useAuth().rawUser?.id;
 const [commandId]=useState(()=>crypto.randomUUID());
 const [effectiveOn,setEffectiveOn]=useState('');
 const [rate,setRate]=useState(activityRate);
 const [days,setDays]=useState(pattern);
 const [documentId,setDocumentId]=useState('');
 const [versionId,setVersionId]=useState('');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [stored,setStored]=useState(false);
 const summary=calculateWeeklyWorkPatternSummary(days);
 const base=`/api/organizations/${encodeURIComponent(organizationId)}/documents`;
 const documents=useQuery({queryKey:['rh-amendment-ged',organizationId,account],enabled:Boolean(account),retry:false,
  queryFn:()=>ged<{rows:GedDocument[]}>(base+'/catalog')});
 const choices=documents.data?.rows.filter(document=>['resources','documents'].includes(document.module_key)
   &&['evidence','record'].includes(document.category)&&['approved','published'].includes(document.status))??[];
 const selectedDocument=choices.some(item=>item.id===documentId);
 const versions=useQuery({queryKey:['rh-amendment-ged-versions',organizationId,account,documentId],enabled:Boolean(account&&selectedDocument),retry:false,
  queryFn:()=>ged<{versions:DocumentVersionRead[]}>(base+'/versions?'+new URLSearchParams({documentId}))});
 const versionChoices=versions.data?.versions.filter(item=>item.status==='ACTIVE'&&item.privateFileReferenced)??[];
 const selectedVersion=versionChoices.some(item=>item.id===versionId);
 const nominal=days.fullTimeReference?Object.values(days.fullTimeReference.dailyHours).reduce((sum,value)=>sum+value,0):null;
 const fraction=resourceRateFraction(rate);
 let durationIssue='';
 if(fraction===null||fraction<=0||fraction>1)durationIssue=text('Renseignez une quotité supérieure à 0 % et au plus égale à 100 %.','Enter an activity rate above 0% and no greater than 100%.');
 else if(!nominal||!Number.isFinite(summary.weeklyHours)||Math.abs(summary.weeklyHours/nominal-fraction)>=0.0005)
  durationIssue=text('Le rythme explicite doit correspondre à la quotité et au rythme de référence.','The declared schedule must match the activity rate and the reference schedule.');
 const dateValid=Boolean(effectiveOn&&effectiveOn>startDate&&(!endDate||effectiveOn<=endDate));
 const canSave=Boolean(dateValid&&selectedDocument&&selectedVersion&&!durationIssue&&!busy&&!stored);
 async function submit(event:React.FormEvent){
  event.preventDefault();
  if(!canSave||fraction===null)return;
  setBusy(true);
  setError('');
  let acknowledged=false;
  try{
   const schedule=resourcePatternForSave(days);
   if(!schedule)throw Error('RH_AMENDMENT_PATTERN_INVALID');
   const result=await db.rpc('p6one_hr_record_contract_amendment' as never,{
    p_organization_id:organizationId,p_employee_id:employeeId,p_contract_id:contractId,
    p_expected_updated_at:updatedAt,p_amendment_id:commandId,p_effective_on:effectiveOn,p_activity_rate:fraction,
    p_days:schedule.days,p_document_id:documentId,p_version_id:versionId,
   } as never);
   if(result.error)throw Error(result.error.message);
   const receipt=result.data as {contractId?:string;employeeId?:string;versionId?:string}|null;
   if(receipt?.contractId!==commandId||receipt.employeeId!==employeeId||receipt.versionId!==versionId)throw Error('RH_AMENDMENT_UNCONFIRMED');
   acknowledged=true;
   setStored(true);
   await onSaved();
  }catch(cause){
   const code=cause instanceof Error?cause.message:'';
   setError(acknowledged
    ?text('Avenant enregistré. Rechargez le contrat pour relire son échéance et sa pièce.','Amendment recorded. Reload the contract to review its effective date and evidence.')
    :code==='RH_AMENDMENT_DATED_SOURCE_CONFLICT'
      ?text('Des temps approuvés, absences engagées ou contrats couvrent déjà la période. Vérifiez la date d’effet.','Approved time, recorded absences or other contracts already cover this period. Check the effective date.')
      :code==='RH_AMENDMENT_STALE_CONTRACT'
       ?text('Le contrat a changé. Rechargez-le avant de reprendre.','The contract changed. Reload it before continuing.')
       :code==='RH_AMENDMENT_DOCUMENT_UNAVAILABLE'||code==='RH_AMENDMENT_DENIED'
        ?text('La version GED est inaccessible ou vos droits ne permettent pas cette action. Vérifiez le périmètre et la version.','The GED version is unavailable or your permissions prevent this action. Check the scope and version.')
        :text('L’avenant n’a pas pu être confirmé. Relisez le contrat avant de modifier cette demande.','The amendment could not be confirmed. Review the contract before changing this request.'));
  }finally{setBusy(false);}
 }
 return <ResourceFormShell title={text('Enregistrer un avenant','Record an amendment')}
  description={text('Rattachez la version privée approuvée dans la GED. La quotité et le rythme s’appliquent à la date d’effet. La rémunération enregistrée est conservée.','Attach the approved private version from the document library. The activity rate and schedule apply from the effective date. Recorded pay is retained.')}
  onClose={onClose} onSubmit={submit} dirty={!stored&&Boolean(effectiveOn||documentId||rate!==activityRate)} busy={busy} valid={canSave}
  disabledReason={durationIssue||text('Choisissez une date d’effet et une version GED éligible.','Select an effective date and an eligible document version.')}
  submitLabel={text('Enregistrer l’avenant','Record amendment')}>
   <div className="space-y-4">
    {error&&<p role="alert">{error}</p>}
    <fieldset disabled={busy||stored} className="grid gap-3 sm:grid-cols-2">
     <label className="text-sm">{text('Date d’effet','Effective date')}<P6DateInput value={effectiveOn} max={endDate??undefined} required onValueChange={setEffectiveOn}/></label>
     <label className="text-sm">{text('Quotité (%)','Activity rate (%)')}<input className={goldenInputClassName+' w-full'} inputMode="decimal" value={rate} onChange={event=>setRate(event.target.value)} required/></label>
     <label className="text-sm">{text('Document approuvé','Approved document')}<select className={goldenInputClassName+' w-full'} value={documentId} onChange={event=>{setDocumentId(event.target.value);setVersionId('');}} required>
      <option value="">{documents.isFetching?text('Chargement…','Loading…'):text('Sélectionner','Select')}</option>
      {choices.map(document=><option key={document.id} value={document.id}>{document.code} · {document.title}</option>)}
     </select></label>
     <label className="text-sm">{text('Version privée active','Active private version')}<select className={goldenInputClassName+' w-full'} value={versionId} onChange={event=>setVersionId(event.target.value)} disabled={!selectedDocument} required>
      <option value="">{versions.isFetching?text('Chargement…','Loading…'):text('Sélectionner','Select')}</option>
      {versionChoices.map(version=><option key={version.id} value={version.id}>{text('Version','Version')} {version.number}</option>)}
     </select></label>
    </fieldset>
    {(documents.isError||versions.isError)&&<div role="alert"><p>{text('Les références GED sont indisponibles.','Document references are unavailable.')}</p>
     <P6Button type="button" onClick={()=>void (documents.isError?documents.refetch():versions.refetch())}>{text('Réessayer','Retry')}</P6Button>
    </div>}
    {!documents.isFetching&&!documents.isError&&!choices.length&&<p role="status">{text('Aucun document RH approuvé n’est disponible dans la GED.','No approved HR document is available in the document library.')}</p>}
    {selectedDocument&&!versions.isFetching&&!versions.isError&&!versionChoices.length&&<p role="status">{text('Ce document ne contient pas de version privée active.','This document has no active private version.')}</p>}
    <fieldset disabled={busy||stored}><HrWeeklyWorkPatternFields value={days} workingTimeType={fraction===1?'full_time':'part_time'} referenceWeeklyHours={nominal}
     onChange={value=>setDays(value)}/></fieldset>
   </div>
 </ResourceFormShell>;
}
