'use client';

import {useRef,useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6SectionCard} from '@/components/p6/P6Primitives';
import {formatP6DateTime} from '@/lib/p6-ui/formatters';
import {createClient} from '@/lib/supabase/client';
import {billingRegisterQueryKey} from '@/lib/finance/billingDocumentRegister';
import type {BillingDraftKind} from '@/lib/finance/billingDraftRead';

const actions=['visa','sign','transmit','cancel','archive'] as const;
type Action=typeof actions[number];
type Scope={organizationId:string;actorId:string;id:string;reference:string;version:number;kind:BillingDraftKind;language:'FR'|'EN'};
type Event={action:Action;evidence:string|null;reason:string;recordedAt:string};
type Lifecycle={history:Partial<Record<Action,Event>>;available:Action[]};
const isAction=(value:unknown):value is Action=>actions.some(action=>action===value);
const attest=(action:Action)=>action==='visa'||action==='sign'||action==='transmit';

function readEvent(value:unknown,scope:Scope,action:Action):Event {
 const row=value as (Partial<Event>&{id?:string;reference?:string;version?:number})|null;
 if(row?.id!==scope.id||row.reference!==scope.reference||row.version!==scope.version||row.action!==action
  ||typeof row.reason!=='string'||typeof row.recordedAt!=='string'||!Number.isFinite(Date.parse(row.recordedAt))
  ||(attest(action)?typeof row.evidence!=='string'||!row.evidence:row.evidence!==null))
  throw new Error('BILLING_LIFECYCLE_UNCONFIRMED');
 return {action,evidence:row.evidence as string|null,reason:row.reason,recordedAt:row.recordedAt};
}

function readLifecycle(value:unknown,scope:Scope):Lifecycle {
 const row=value as (Partial<Lifecycle>&{id?:string;reference?:string;version?:number})|null;
 if(row?.id!==scope.id||row.reference!==scope.reference||row.version!==scope.version
  ||!row.history||typeof row.history!=='object'||Array.isArray(row.history)
  ||!Array.isArray(row.available)||!row.available.every(isAction)||new Set(row.available).size!==row.available.length)
  throw new Error('BILLING_LIFECYCLE_UNCONFIRMED');
 const history:Lifecycle['history']={};
 for(const [action,event] of Object.entries(row.history)){
  if(!isAction(action))throw new Error('BILLING_LIFECYCLE_UNCONFIRMED');
  history[action]=readEvent(event,scope,action);
 }
 return {history,available:row.available};
}

export function FinanceBillingLifecyclePanel(scope:Scope){
 const queryClient=useQueryClient();
 const [selected,setSelected]=useState<Action|null>(null);
 const [evidence,setEvidence]=useState('');
 const [reason,setReason]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const pending=useRef<{payload:string;id:string}|null>(null);
 const text=(fr:string,en:string)=>scope.language==='EN'?en:fr;
 const names={
  visa:text('Visa indépendant','Independent visa'),sign:text('Constater la signature','Record signature'),
  transmit:text('Constater la transmission','Record dispatch'),cancel:text('Annuler le document','Cancel document'),
  archive:text('Archiver le document','Archive document'),
 };
 const params={p_tenant:scope.organizationId,p_id:scope.id};
 const query=useQuery({
  queryKey:['finance-billing-lifecycle',scope.actorId,scope.organizationId,scope.id,scope.reference,scope.version],
  gcTime:0,staleTime:0,retry:false,
  queryFn:async({signal})=>{
   const result=await createClient().rpc('p6one_billing_document_lifecycle' as never,{...params,p_action:'read'} as never).abortSignal(signal);
   if(result.error)throw result.error;
   return readLifecycle(result.data,scope);
  },
 });
 const request=useMutation({
  mutationFn:async({action,evidence,reason}:{action:Action;evidence:string|null;reason:string})=>{
   const payload=JSON.stringify([action,evidence,reason]);
   if(pending.current?.payload!==payload)pending.current={payload,id:crypto.randomUUID()};
   const result=await createClient().rpc('p6one_billing_document_lifecycle' as never,{
    ...params,p_action:action,p_command:pending.current.id,p_evidence:evidence,p_reason:reason,
   } as never);
   if(result.error)throw result.error;
   return readEvent(result.data,scope,action);
  },
  onSuccess:()=>{
   setSelected(null);setConfirmed(false);pending.current=null;void query.refetch();
   void queryClient.invalidateQueries({queryKey:billingRegisterQueryKey(scope.actorId,scope.organizationId,scope.kind)});
  },
 });
 const code=(query.error as {code?:string}|null)?.code;
 if(query.isPending||code==='PGRST202'||code==='42883')return null;
 const history=Object.values(query.data?.history??{}).sort((a,b)=>a.recordedAt.localeCompare(b.recordedAt));
 const eligible=(action:Action)=>!query.isError&&query.data?.available.includes(action)===true;
 function configure(action:Action){
  setSelected(action);setEvidence('');setReason('');setConfirmed(false);request.reset();
 }
 return <P6SectionCard title={text('Suivi du document émis','Issued document lifecycle')}>
  {query.isError&&<p role="status">{text('Le suivi du document est indisponible ou à accès restreint.',
   'Document lifecycle is unavailable or restricted.')}</p>}
  {history.length>0&&<ol className="space-y-2 text-sm">
   {history.map(event=><li key={event.action} className="break-words">
    <strong>{names[event.action]}</strong> · {formatP6DateTime(event.recordedAt,{locale:scope.language==='EN'?'en':'fr'})}
    {event.evidence&&<p>{text('Référence de preuve','Evidence reference')} · {event.evidence}</p>}
    <p>{event.reason}</p>
   </li>)}
  </ol>}
  {!query.isError&&history.length===0&&<p>{text('Aucune transition constatée.','No transition has been recorded.')}</p>}
  {!selected&&<div className="flex flex-wrap gap-2">
   {actions.filter(eligible).map(action=><P6Button type="button" key={action} onClick={()=>configure(action)}>{names[action]}</P6Button>)}
  </div>}
  {selected&&<div className="space-y-2">
   <h4 className="font-semibold">{names[selected]}</h4>
   {(selected==='sign'||selected==='transmit')&&<p>{text(
    'Consignez une opération déjà réalisée à partir de sa preuve. Cette commande enregistre le constat.',
    'Record a previously completed operation using its evidence reference. This action records the attestation.')}</p>}
   {selected==='cancel'&&<p>{text('Cette opération annule l’usage futur du document. La version émise reste disponible dans l’historique.',
    'This action prevents future use of the document. The issued version remains available in the history.')}</p>}
   {attest(selected)&&<label className="block">{text('Référence de preuve','Evidence reference')}
    <input className={goldenInputClassName} maxLength={145} value={evidence} onChange={e=>setEvidence(e.target.value)} disabled={request.isPending}/>
   </label>}
   <label className="block">{text('Motif','Reason')}
    <textarea className={goldenInputClassName} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} disabled={request.isPending}/>
   </label>
   <label className="flex items-center gap-2"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}
    disabled={request.isPending}/>{text('Je confirme cette opération sur la version émise.','I confirm this action on the issued version.')}</label>
   <div className="flex flex-wrap gap-2">
    <P6Button type="button" disabled={!eligible(selected)||!confirmed||!reason.trim()||(attest(selected)&&!evidence.trim())||request.isPending}
     onClick={()=>request.mutate({action:selected,evidence:attest(selected)?evidence.trim():null,reason:reason.trim()})}>
     {text('Enregistrer','Record')}
    </P6Button>
    <P6Button type="button" variant="secondary" disabled={request.isPending}
     onClick={()=>{setSelected(null);request.reset();}}>{text('Fermer','Close')}</P6Button>
   </div>
  </div>}
  {request.isSuccess&&<p role="status">{text('Opération enregistrée.','Action recorded.')}</p>}
  {request.isError&&<p role="alert">{text('Opération refusée ou non confirmée. Relisez le suivi avant de réessayer.',
   'The action was refused or remains unconfirmed. Check the lifecycle before retrying.')}</p>}
  {query.isError&&<P6Button type="button" variant="secondary" onClick={()=>void query.refetch()}>{text('Relire le suivi','Check lifecycle')}</P6Button>}
 </P6SectionCard>;
}
