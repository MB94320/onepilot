'use client';

import {useLayoutEffect,useRef,useState} from 'react';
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
  open:'Ouvrir le projet',verify:'Relire le projet lié',checking:'Vérification du rattachement…'},
 EN:{title:'Create the project from presales',status:'Project handover',submit:'Confirm handover',
  prerequisites:'The project uses the reviewed order and approved costing. The accepted quote and valid presales and handover reviews are required.',
  stale:'The handover review or permission is no longer confirmed. Close the form and refresh the dossier.',
  presales:'Check customer acceptance of the quote and the approved presales review before trying again.',
  handover:'Check the approved order review and handover dossier for the current published version.',
  denied:'You no longer have permission to hand over this dossier.',invalid:'Enter a valid reason.',
  unconfirmed:'The handover result could not be confirmed. Read the linked project again before submitting another request.',
  created:'Project created and link confirmed',existing:'Project already linked',linked:'The linked project is accessible. The last handover request is still unconfirmed.',
  open:'Open the project',verify:'Read the linked project again',checking:'Verifying the project link…'},
};

export function CommerceProjectConversion({orgId,opportunityId,title,canSubmit,canReadProject,onSubmit,onClose}:{
 orgId:string;opportunityId:string;title:string;canSubmit:boolean;canReadProject:boolean;onSubmit:(reason:string)=>Promise<unknown>;onClose:()=>void;
}){
 const copy=copies[useP6SelectorLanguage()==='EN'?'EN':'FR'];
 const [reason,setReason]=useState('');
 const [outcome,setOutcome]=useState<{receipt:CommerceProjectConversionReceipt|null;projectId:string|null}|null>(null);
 const [verifying,setVerifying]=useState(false);
 const pending=useRef<AbortController|null>(null);
 const submitting=useRef(false);
 const active=useRef(true);
 useLayoutEffect(()=>{
  active.current=true;
  return ()=>{active.current=false;pending.current?.abort();};
 },[]);

 const valid=Boolean(reason.trim())&&reason.length<=2000;
 async function verify(receipt:CommerceProjectConversionReceipt|null) {
  if(!active.current||!canReadProject||pending.current)return;
  const controller=new AbortController();
  pending.current=controller;
  setVerifying(true);
  setOutcome({receipt,projectId:null});
  try {
   const projectId=await readCommerceConversionProject(orgId,opportunityId,receipt,controller.signal);
   if(!controller.signal.aborted)setOutcome({receipt,projectId});
  }catch{/* Keep the verification state available for a manual read retry. */}
  finally{
   pending.current=null;
   if(!controller.signal.aborted)setVerifying(false);
  }
 }

 async function submit(){
  if(submitting.current||outcome)return;
  if(!canSubmit||!valid)throw Error(canSubmit?copy.invalid:copy.stale);
  submitting.current=true;
  let receipt:CommerceProjectConversionReceipt|null=null;
  try{
   try{receipt=commerceProjectConversionReceipt(await onSubmit(reason.trim()),opportunityId);}
   catch(error){const refusal=commerceConversionRefusal(error);if(refusal)throw Error(copy[refusal]);}
   if(!active.current)return;
   setOutcome({receipt,projectId:null});
   await verify(receipt);
  }finally{submitting.current=false;}
 }

 const projectId=canReadProject?outcome?.projectId:null;
 return <P6Drawer title={outcome?copy.status:copy.title} subtitle={title} onClose={onClose}>
  {outcome?<>
   {projectId?<div className="space-y-3">
    <p role="status">{outcome.receipt?`${outcome.receipt.alreadyCreated?copy.existing:copy.created} · ${outcome.receipt.number}`:copy.linked}</p>
    <Link className={goldenSecondaryButtonClassName} href={`/${encodeURIComponent(orgId)}/projects/${projectId}`} prefetch={false}>{copy.open}</Link>
   </div>:<P6CoverageNotice title={copy.status} tone={verifying?'info':'warning'} action={canReadProject&&
     <P6Button loading={verifying} disabled={verifying} onClick={()=>void verify(outcome.receipt)}>{copy.verify}</P6Button>}>
    {verifying?copy.checking:copy.unconfirmed}
   </P6CoverageNotice>}
  </>:<P6BusinessForm dirty={Boolean(reason)} valid={valid} disabledReason={canSubmit?undefined:copy.stale} submitLabel={copy.submit} onCancel={onClose} onSave={submit}>
   <p className="text-sm">{copy.prerequisites}</p>
   <P6ReasonField value={reason} onChange={setReason}/>
  </P6BusinessForm>}
 </P6Drawer>;
}
