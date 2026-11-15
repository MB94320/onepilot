'use client';
import Link from 'next/link';
import {useLayoutEffect,useRef,useState} from 'react';
import {documentCataloguePath} from '@/lib/business/documentReferences';
import {commerceGeneratedDocumentsCopy,requestCommercialGeneratedPdf,type CommercialGeneratedDocumentKind} from '@/lib/business/commerceGeneratedDocuments';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Button} from './P6Primitives';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
type Props={orgId:string;costingId?:string;ptfVersionId?:string;documentId?:string;kind:CommercialGeneratedDocumentKind;catalogueHref?:string;pulseHref?:string;onGenerated?:()=>Promise<unknown>};

export function P6GeneratedDocumentButton(props:Props){
 const {orgId,kind,documentId,costingId,ptfVersionId}=props;
 return <CommercialPdfAction key={JSON.stringify([orgId,kind,documentId,costingId,ptfVersionId])} {...props}/>;
}

function CommercialPdfAction({orgId,costingId,ptfVersionId,documentId,kind,catalogueHref,pulseHref,onGenerated}:Props){
 const language=useP6SelectorLanguage(),copy=commerceGeneratedDocumentsCopy(language);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const intent=useRef<string|null>(null);
 const activeRequest=useRef<AbortController|null>(null);
 useLayoutEffect(()=>()=>activeRequest.current?.abort(),[]);

 async function requestPdf(){
  if(activeRequest.current)return;
  const controller=new AbortController();
  activeRequest.current=controller;
  setBusy(true);
  setError('');
  try{
   if(!documentId)intent.current??=crypto.randomUUID();
   const {blob,fileName}=await requestCommercialGeneratedPdf({orgId,kind,documentId,costingId,ptfVersionId,requestId:intent.current??undefined,language,signal:controller.signal});
   if(controller.signal.aborted)return;
   const url=URL.createObjectURL(blob);
   const link=document.createElement('a');
   link.href=url;
   link.download=fileName;
   link.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
   if(!documentId)await onGenerated?.();
  }catch(e){
   if(!controller.signal.aborted)setError(e instanceof Error?e.message:documentId?copy.unavailable:copy.createUnavailable);
  }finally{
   activeRequest.current=null;
   if(!controller.signal.aborted)setBusy(false);
  }
 }

 return <><P6Button loading={busy} onClick={requestPdf}>{documentId?`${copy.download} · ${copy.kind[kind]}`:kind==='PTF_CLIENT_PROPOSAL'?copy.createPtf:copy.kind[kind]}</P6Button>{documentId&&<Link className={goldenSecondaryButtonClassName} prefetch={false} href={catalogueHref??documentCataloguePath(orgId,documentId)}>{copy.catalogue}</Link>}{error&&<p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}{documentId&&pulseHref?<Link className={goldenSecondaryButtonClassName} prefetch={false} href={pulseHref}>{copy.pulse}</Link>:null}</>;
}
