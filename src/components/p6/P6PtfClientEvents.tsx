'use client';
import {useState} from 'react';
import {goldenDatasetSelectClassName,goldenInputClassName} from '@/components/golden/GoldenPage';
import {formatP6Date,formatP6DateTime} from '@/lib/p6-ui/formatters';
import {ptfClientAcceptance,type PtfClientEvent,type PtfClientEventType,validatePtfClientEvent} from '@/lib/business/ptf';
import {getPtfClientEventsCopy,ptfClientEvidenceLabel,ptfClientEventError,type PtfClientEvidenceMode} from '@/lib/business/ptfClientEventsCopy';
import {P6Button,P6EmptyState} from './P6Primitives';
import {P6SemanticBadge} from './P6BusinessBadge';
import {P6BusinessForm} from './P6BusinessForm';
import {P6DateInput} from './P6DateInput';
import {P6DataTable} from './P6DataTable';
import {useP6SelectorLanguage} from './p6SelectorLanguage';

const defaultMode='DOCUMENT_REFERENCE';

export function P6PtfClientEvents({versionId,version,events,canWrite,canApprove,onRecord}:{
 versionId:string;version:number;events:PtfClientEvent[];canWrite:boolean;canApprove:boolean;
 onRecord:(payload:Record<string,unknown>,reason:string)=>Promise<void>;
}){
 const language=useP6SelectorLanguage(),locale=language==='EN'?'en':'fr',copy=getPtfClientEventsCopy(language);
 const [eventType,setEventType]=useState<PtfClientEventType|null>(null);
 const [date,setDate]=useState(''),[mode,setMode]=useState<PtfClientEvidenceMode>(defaultMode);
 const [proof,setProof]=useState(''),[comment,setComment]=useState(''),[reason,setReason]=useState('');
 const current=events.filter(event=>event.ptf_version_id===versionId);
 const state=ptfClientAcceptance(current,versionId);
 const terminal=state==='ACCEPTED'||state==='QA_ACCEPTED'||state==='REJECTED';
 const mayDeliver=canWrite&&!terminal,mayDecide=canApprove&&state==='TRANSMITTED';
 const payload={eventType,eventDate:date,evidenceMode:mode,evidenceReference:proof,isFixture:mode==='QA_FIXTURE',comment};
 let valid=Boolean(reason.trim()),fixtureError=false;
 if(eventType){
  try{validatePtfClientEvent(payload);}
  catch(error){valid=false;fixtureError=error instanceof Error&&error.message==='PTF_FIXTURE_LABEL_REQUIRED';}
 }
 const allowed=eventType==='TRANSMITTED'?mayDeliver:mayDecide;
 const disabledReason=!allowed?copy.denied:fixtureError?copy.fixtureHelp:undefined;
 const dirty=Boolean(date||proof||comment||reason||mode!==defaultMode);
 function begin(type:PtfClientEventType){
  setEventType(type);
  setDate('');
  setProof('');
  setComment('');
  setReason('');
  setMode(defaultMode);
 }
 async function record(){
  if(!eventType||!allowed||!valid)return;
  try{await onRecord(payload,reason);}
  catch(error){throw Error(ptfClientEventError(error,language));}
  setEventType(null);
 }
 return <section aria-label={copy.section} className="mb-4 space-y-3">
  <h3 className="text-sm font-semibold">{copy.heading(version)}</h3>
  <p className="text-xs">{copy.scope}</p>
  <P6SemanticBadge tone={state==='ACCEPTED'?'success':state==='REJECTED'?'danger':'neutral'} semanticValue={state} label={copy.states[state]}/>
  {eventType?<P6BusinessForm dirty={dirty} valid={valid} disabledReason={disabledReason} submitLabel={copy.save} onCancel={()=>setEventType(null)} onSave={record}>
   <p className="break-words text-sm">{copy.record(copy.events[eventType],version,versionId)}</p>
   <label className="block text-sm">{copy.eventDate} *<P6DateInput name="eventDate" required aria-label={copy.eventDate} value={date} onValueChange={setDate}/>
    <span className="mt-1 block text-xs">{copy.dateHelp} {eventType!=='TRANSMITTED'&&copy.decisionHelp}</span>
   </label>
   <label className="block text-sm">{copy.evidenceMode} *<select name="evidenceMode" required className={goldenDatasetSelectClassName} value={mode} onChange={e=>{
    const value=e.target.value;
    if(Object.hasOwn(copy.modes,value))setMode(value as PtfClientEvidenceMode);
   }}>{Object.entries(copy.modes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   {mode==='QA_FIXTURE'&&(!fixtureError||!allowed)&&<p role="note" className="text-xs">{copy.fixtureHelp}</p>}
   <label className="block text-sm">{copy.proof} *<input name="evidenceReference" required maxLength={2000} className={goldenInputClassName} value={proof} onChange={e=>setProof(e.target.value)}/>
    <span className="mt-1 block text-xs">{copy.proofHelp}</span>
   </label>
   <label className="block text-sm">{copy.comment} *<textarea name="comment" required maxLength={5000} className={goldenInputClassName} value={comment} onChange={e=>setComment(e.target.value)}/></label>
   <label className="block text-sm">{copy.reason} *<input name="reason" required maxLength={2000} className={goldenInputClassName} value={reason} onChange={e=>setReason(e.target.value)}/>
    <span className="mt-1 block text-xs">{copy.reasonHelp}</span>
   </label>
  </P6BusinessForm>:<div className="flex flex-wrap gap-2">
   {mayDeliver&&<P6Button onClick={()=>begin('TRANSMITTED')}>{copy.actions.TRANSMITTED}</P6Button>}
   {mayDecide&&<><P6Button onClick={()=>begin('ACCEPTED')}>{copy.actions.ACCEPTED}</P6Button><P6Button onClick={()=>begin('REJECTED')}>{copy.actions.REJECTED}</P6Button></>}
  </div>}
  {current.length?<P6DataTable label={copy.history} rows={current} columns={[
   {key:'type',label:copy.type,value:event=>copy.events[event.event_type]},
   {key:'date',label:copy.date,value:event=>event.event_date,displayValue:event=>formatP6Date(event.event_date,{locale})},
   {key:'mode',label:copy.mode,value:event=>ptfClientEvidenceLabel(event.evidence_mode,event.is_fixture,language)},
   {key:'reference',label:copy.reference,value:event=>event.evidence_reference},
   {key:'actor',label:copy.actor,value:event=>event.recorded_by},
   {key:'recorded',label:copy.recorded,value:event=>event.recorded_at,displayValue:event=>formatP6DateTime(event.recorded_at,{locale})},
   {key:'comment',label:copy.comment,value:event=>event.comment},
  ]}/>:<P6EmptyState title={copy.empty} description={copy.emptyDetail}/>}
 </section>;
}
