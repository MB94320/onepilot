'use client';
import {useState} from 'react';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {formatP6Date,formatP6DateTime} from '@/lib/p6-ui/formatters';
import {ptfClientAcceptance,type PtfClientEvent,type PtfClientEventType,validatePtfClientEvent} from '@/lib/business/ptf';
import {P6Button,P6EmptyState} from './P6Primitives';
import {P6SemanticBadge} from './P6BusinessBadge';
import {P6BusinessForm} from './P6BusinessForm';
import {P6DateInput} from './P6DateInput';
import {P6DataTable} from './P6DataTable';
const labels={TRANSMITTED:'Remise au client',ACCEPTED:'Acceptation client',REJECTED:'Refus client'};
export function P6PtfClientEvents({versionId,version,events,canWrite,canApprove,onRecord}:{versionId:string;version:number;events:PtfClientEvent[];canWrite:boolean;canApprove:boolean;onRecord:(payload:Record<string,unknown>,reason:string)=>Promise<void>}){
 const [eventType,setEventType]=useState<PtfClientEventType|null>(null),[date,setDate]=useState(''),[mode,setMode]=useState('DOCUMENT_REFERENCE'),[proof,setProof]=useState(''),[comment,setComment]=useState(''),[reason,setReason]=useState('');
 const current=events.filter(e=>e.ptf_version_id===versionId),state=ptfClientAcceptance(current,versionId),terminal=['ACCEPTED','QA_ACCEPTED','REJECTED'].includes(state);
 const payload={eventType,eventDate:date,evidenceMode:mode,evidenceReference:proof,isFixture:mode==='QA_FIXTURE',comment};
 let valid=Boolean(reason.trim());try{validatePtfClientEvent(payload);}catch{valid=false;}
 function begin(type:PtfClientEventType){setEventType(type);setDate('');setProof('');setComment('');setReason('');setMode('DOCUMENT_REFERENCE');}
 return <section aria-label="Décision client de la version PTF" className="mb-4 space-y-3">
  <h3 className="text-sm font-semibold">Remise et décision client · PTF V{version}</h3>
  <p className="text-xs">Approbation interne ≠ remise ≠ acceptation client. Ces événements n’envoient ni ne signent aucun document. Une fixture QA ne constitue pas un accord client réel.</p>
  <P6SemanticBadge tone={state==='ACCEPTED'?'success':state==='REJECTED'?'danger':'neutral'} label={({ACCEPTED:'Acceptée par le client',QA_ACCEPTED:'Acceptée — fixture QA uniquement',REJECTED:'Refusée par le client',TRANSMITTED:'Remise constatée — décision attendue',NOT_RECORDED:'Aucune remise / décision client constatée'})[state]}/>
  {eventType?<P6BusinessForm dirty={Boolean(date||proof||comment||reason)} valid={valid} submitLabel="Enregistrer l’événement client" onCancel={()=>setEventType(null)} onSave={async()=>{await onRecord(payload,reason);setEventType(null);}}>
   <p className="text-sm">{labels[eventType]} de la version exacte V{version} · {versionId}</p>
   <label className="block text-sm">Date de l’événement client *<P6DateInput required aria-label="Date de l’événement client" value={date} onValueChange={setDate}/></label>
   <label className="block text-sm">Mode de preuve *<select className={goldenInputClassName} value={mode} onChange={e=>setMode(e.target.value)}><option value="DOCUMENT_REFERENCE">Référence documentaire</option><option value="EMAIL_REFERENCE">Référence d’un courriel</option><option value="SIGNED_REFERENCE">Référence d’un document signé</option><option value="QA_FIXTURE">Fixture QA — simulation explicite</option></select></label>
   {mode==='QA_FIXTURE'&&<p role="note" className="text-xs">SIMULATION QA UNIQUEMENT : référence commençant par QA-, commentaire explicitement QA. Aucun engagement externe.</p>}
   <label className="block text-sm">Référence de preuve client *<input required maxLength={2000} className={goldenInputClassName} value={proof} onChange={e=>setProof(e.target.value)}/></label>
   <label className="block text-sm">Commentaire client / contexte *<textarea required maxLength={5000} className={goldenInputClassName} value={comment} onChange={e=>setComment(e.target.value)}/></label>
   <label className="block text-sm">Motif de l’enregistrement client *<input required maxLength={2000} className={goldenInputClassName} value={reason} onChange={e=>setReason(e.target.value)}/></label>
  </P6BusinessForm>:<div className="flex flex-wrap gap-2">{canWrite&&!terminal&&<P6Button onClick={()=>begin('TRANSMITTED')}>Constater la remise de cette PTF</P6Button>}{canApprove&&state==='TRANSMITTED'&&<><P6Button onClick={()=>begin('ACCEPTED')}>Constater l’acceptation de cette PTF</P6Button><P6Button onClick={()=>begin('REJECTED')}>Constater le refus de cette PTF</P6Button></>}</div>}
  {current.length?<P6DataTable label="Historique client PTF" rows={current} columns={[{key:'type',label:'Événement',value:e=>labels[e.event_type]},{key:'date',label:'Date',value:e=>e.event_date,render:e=>formatP6Date(e.event_date)},{key:'mode',label:'Preuve',value:e=>e.is_fixture?'Fixture QA — sans accord réel':e.evidence_mode},{key:'reference',label:'Référence',value:e=>e.evidence_reference},{key:'actor',label:'Enregistré par',value:e=>e.recorded_by},{key:'recorded',label:'Enregistrement',value:e=>e.recorded_at,render:e=>formatP6DateTime(e.recorded_at)},{key:'comment',label:'Commentaire',value:e=>e.comment}]}/>:<P6EmptyState title="Aucun événement client pour cette version" description="L’ancienne acceptation du devis ne prouve pas la remise ou l’acceptation de cette PTF exacte."/>}
 </section>;
}
