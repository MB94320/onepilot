'use client';
import Link from 'next/link';
import {useRef,useState} from 'react';
import {documentCataloguePath} from '@/lib/business/documentReferences';
import {commerceGeneratedDocumentsCopy,requestCommercialGeneratedPdf,type CommercialGeneratedDocumentKind} from '@/lib/business/commerceGeneratedDocuments';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Button} from './P6Primitives';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
export function P6GeneratedDocumentButton({orgId,costingId,ptfVersionId,documentId,kind,catalogueHref,onGenerated}:{orgId:string;costingId?:string;ptfVersionId?:string;documentId?:string;kind:CommercialGeneratedDocumentKind;catalogueHref?:string;onGenerated?:()=>Promise<unknown>}){
 const language=useP6SelectorLanguage(),copy=commerceGeneratedDocumentsCopy(language);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const intent=useRef<string|null>(null);
 return <><P6Button loading={busy} onClick={async()=>{setBusy(true);setError('');try{
  if(!documentId)intent.current??=crypto.randomUUID();
  const {blob,fileName}=await requestCommercialGeneratedPdf({orgId,kind,documentId,costingId,ptfVersionId,requestId:intent.current??undefined,language});
  const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=fileName;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  if(!documentId)await onGenerated?.();
 }catch(e){setError(e instanceof Error?e.message:documentId?copy.unavailable:copy.createUnavailable);}finally{setBusy(false);}}}>{documentId?`${copy.download} · ${copy.kind[kind]}`:kind==='PTF_CLIENT_PROPOSAL'?copy.createPtf:copy.kind[kind]}</P6Button>{documentId&&<Link className={goldenSecondaryButtonClassName} prefetch={false} href={catalogueHref??documentCataloguePath(orgId,documentId)}>{copy.catalogue}</Link>}{error&&<p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}</>;
}
