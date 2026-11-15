'use client';

import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6Button,P6CoverageNotice,P6Drawer} from '@/components/p6/P6Primitives';
import {P6ReasonField} from '@/components/p6/P6ReasonField';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {commerceConversionRefusal,commerceProjectConversionReceipt,readCommerceConversionProject,type CommerceProjectConversionReceipt} from '@/lib/business/commerceProjectConversion';

const copies={
 FR:{title:'Créer le projet issu de l’avant-vente',status:'Transfert vers Projet',submit:'Confirmer le transfert',
  prerequisites:'Le projet reprend la commande revue et le chiffrage approuvé. Le devis accepté et les revues AVV et de transfert valides sont requis.',
  stale:'Les droits ou la revue de transfert ne sont plus confirmés. Fermez le formulaire et actualisez le dossier.',
  presales:'Vérifiez l’accord client sur le devis et le GO de la revue AVV avant de relancer le transfert.',
  handover:'Vérifiez le GO de la revue de commande et le dossier de transfert sur la version publiée courante.',
  denied:'Vous n’avez plus les droits de transfert pour ce dossier.',invalid:'Saisissez un motif valide.',
  unconfirmed:'Le résultat du transfert n’a pas pu être confirmé. Relisez le projet lié avant toute nouvelle demande.',
  created:'Projet créé et rattachement confirmé',existing:'Projet déjà rattaché',linked:'Le projet lié est lisible. La dernière demande de transfert reste non confirmée.',
  open:'Ouvrir le projet',verify:'Relire le projet lié',checking:'Vérification du rattachement…',
  conflict:'La demande a déjà été utilisée avec un autre contenu. Relisez le dossier de transfert.',
  retry:'Relancer la même demande',retrying:'Reprise de la demande de transfert…'},
 EN:{title:'Create the project from presales',status:'Project handover',submit:'Confirm handover',
  prerequisites:'The project uses the reviewed order and approved costing. The accepted quote and valid presales and handover reviews are required.',
  stale:'The handover review or permission is no longer confirmed. Close the form and refresh the dossier.',
  presales:'Check customer acceptance of the quote and the approved presales review before trying again.',
  handover:'Check the approved order review and handover dossier for the current published version.',
  denied:'You no longer have permission to hand over this dossier.',invalid:'Enter a valid reason.',
  unconfirmed:'The handover result could not be confirmed. Read the linked project again before submitting another request.',
  created:'Project created and link confirmed',existing:'Project already linked',linked:'The linked project is accessible. The last handover request is still unconfirmed.',
  open:'Open the project',verify:'Read the linked project again',checking:'Verifying the project link…',
  conflict:'This request was already used with other content. Read the handover dossier again.',
  retry:'Retry the same request',retrying:'Retrying the handover request…'},
};

type ConversionReadScope={orgId:string;opportunityId:string;allowed:boolean};
type ConversionOutcome={
 reason:string;receipt:CommerceProjectConversionReceipt|null;projectId:string|null;verifiedScope:ConversionReadScope|null;
 refusal?:NonNullable<ReturnType<typeof commerceConversionRefusal>>;
};

export function CommerceProjectConversion({orgId,opportunityId,title,canSubmit,canReadProject,onSubmit,onClose}:{
 orgId:string;opportunityId:string;title:string;canSubmit:boolean;canReadProject:boolean;onSubmit:(reason:string)=>Promise<unknown>;onClose:()=>void;
}){
 const copy=copies[useP6SelectorLanguage()==='EN'?'EN':'FR'];
 const [reason,setReason]=useState('');
 const readScope=useMemo(()=>({orgId,opportunityId,allowed:canReadProject}),[orgId,opportunityId,canReadProject]);
 const [outcome,setOutcome]=useState<ConversionOutcome|null>(null);
 const [verifyingScope,setVerifyingScope]=useState<ConversionReadScope|null>(null);
 const [retrying,setRetrying]=useState(false);
 const pending=useRef<AbortController|null>(null);
 const currentScope=useRef<ConversionReadScope|null>(readScope);
 const submitting=useRef(false);
 const submitAllowed=useRef(canSubmit);
 const active=useRef(true);
 useLayoutEffect(()=>{
  active.current=true;
  return ()=>{active.current=false;};
 },[]);
 useLayoutEffect(()=>{
  currentScope.current=readScope;
  return ()=>{
   currentScope.current=null;
   pending.current?.abort();
   pending.current=null;
  };
 },[readScope]);
 useLayoutEffect(()=>{submitAllowed.current=canSubmit;},[canSubmit]);
 const verifying=verifyingScope===readScope;

 const valid=Boolean(reason.trim())&&reason.length<=2000;
 async function verify(attempt:ConversionOutcome) {
  if(!active.current||!readScope.allowed||currentScope.current!==readScope||pending.current)return;
  const controller=new AbortController();
  pending.current=controller;
  setVerifyingScope(readScope);
  setOutcome({...attempt,projectId:null,verifiedScope:null});
  let projectId:string|null=null;
  try {
   projectId=await readCommerceConversionProject(orgId,opportunityId,attempt.receipt,controller.signal);
  }catch{/* Keep the result unconfirmed and allow the authorized read to be retried. */}
  finally{
   if(pending.current===controller)pending.current=null;
   if(!controller.signal.aborted){
    setOutcome({...attempt,projectId,verifiedScope:readScope});
    setVerifyingScope(null);
   }
  }
 }

 async function send(requestReason:string,previous?:ConversionOutcome){
  if(submitting.current||pending.current||!active.current||currentScope.current!==readScope||!submitAllowed.current)return;
  submitting.current=true;
  if(previous)setRetrying(true);
  let receipt:CommerceProjectConversionReceipt|null=null;
  try{
   // The workspace reuses its request ID for the same opportunity, payload and reason.
   try{receipt=commerceProjectConversionReceipt(await onSubmit(requestReason),opportunityId);}
   catch(error){
    const refusal=commerceConversionRefusal(error);
    if(refusal){
     if(!previous)throw Error(copy[refusal]);
     if(active.current)setOutcome({...previous,refusal});
     return;
    }
   }
   if(!active.current)return;
   const attempt={reason:requestReason,receipt,projectId:null,verifiedScope:null};
   setOutcome(attempt);
   await verify(attempt);
  }finally{
   submitting.current=false;
   if(previous&&active.current)setRetrying(false);
  }
 }

 async function submit(){
  if(outcome)return;
  if(!canSubmit||!valid)throw Error(canSubmit?copy.invalid:copy.stale);
  await send(reason.trim());
 }

 const canRetry=canSubmit&&canReadProject&&Boolean(outcome?.verifiedScope===readScope&&!outcome.receipt&&!outcome.projectId&&!outcome.refusal);
 async function retry(){
  if(canRetry&&outcome)await send(outcome.reason,outcome);
 }

 const projectId=canReadProject&&outcome?.verifiedScope===readScope?outcome.projectId:null;
 return <P6Drawer title={outcome?copy.status:copy.title} subtitle={title} onClose={onClose}>
  {outcome?<>
   {projectId?<div className="space-y-3">
    <p role="status">{outcome.receipt?`${outcome.receipt.alreadyCreated?copy.existing:copy.created} · ${outcome.receipt.number}`:copy.linked}</p>
    <Link className={goldenSecondaryButtonClassName} href={`/${encodeURIComponent(orgId)}/projects/${projectId}`} prefetch={false}>{copy.open}</Link>
   </div>:<P6CoverageNotice title={copy.status} tone={verifying||retrying?'info':'warning'} action={canReadProject&&
     <div className="flex flex-wrap gap-2">
      <P6Button loading={verifying} disabled={verifying||retrying} onClick={()=>{if(!submitting.current)void verify(outcome);}}>{copy.verify}</P6Button>
      {canRetry&&<P6Button loading={retrying} disabled={verifying||retrying} onClick={retry}>{copy.retry}</P6Button>}
     </div>}>
    {retrying?copy.retrying:verifying?copy.checking:outcome.refusal?copy[outcome.refusal]:copy.unconfirmed}
   </P6CoverageNotice>}
  </>:<P6BusinessForm dirty={Boolean(reason)} valid={valid} disabledReason={canSubmit?undefined:copy.stale} submitLabel={copy.submit} onCancel={onClose} onSave={submit}>
   <p className="text-sm">{copy.prerequisites}</p>
   <P6ReasonField value={reason} onChange={setReason}/>
  </P6BusinessForm>}
 </P6Drawer>;
}
