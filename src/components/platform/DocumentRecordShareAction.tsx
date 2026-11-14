'use client';

import {useLayoutEffect,useRef,useState} from 'react';
import {P6Button} from '@/components/p6/P6Primitives';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {DocumentLinkError,documentSharingCopy,requestDocumentInternalLink} from '@/lib/business/documentSharing';

type Feedback={kind:'copied'}|{kind:'error';reason:DocumentLinkError['reason']}|{kind:'manual';link:string};

type ShareTarget={orgId:string;documentId:string;versionId?:string};

export function DocumentRecordShareAction({orgId,documentId,versionId}:ShareTarget){
 const {active,allowedModules,loading,switching,error}=useP6Tenant();
 if(!active||loading||switching||error||(active.id!==orgId&&active.slug!==orgId)||!allowedModules.includes('documents'))return null;
 return <DocumentRecordShareButton key={`${active.id}:${documentId}:${versionId??''}`} orgId={orgId} documentId={documentId} versionId={versionId}/>;
}

function DocumentRecordShareButton({orgId,documentId,versionId}:ShareTarget){
 const copy=documentSharingCopy(useP6SelectorLanguage());
 const label=versionId?copy.copyVersion:copy.copy;
 const [busy,setBusy]=useState(false);
 const [feedback,setFeedback]=useState<Feedback|null>(null);
 const request=useRef<AbortController|null>(null);
 useLayoutEffect(()=>()=>request.current?.abort(),[]);

 async function copyLink(){
  if(request.current)return;
  const controller=new AbortController();
  request.current=controller;
  setBusy(true);
  setFeedback(null);
  try{
   const href=await requestDocumentInternalLink(orgId,versionId?{documentId,versionId}:documentId,controller.signal);
   if(controller.signal.aborted)return;
   const link=new URL(href,window.location.origin).href;
   try{
    await navigator.clipboard.writeText(link);
    if(!controller.signal.aborted)setFeedback({kind:'copied'});
   }catch{
    if(!controller.signal.aborted)setFeedback({kind:'manual',link});
   }
  }catch(error){
   if(!controller.signal.aborted)setFeedback({kind:'error',reason:error instanceof DocumentLinkError?error.reason:'unavailable'});
  }finally{
   request.current=null;
   if(!controller.signal.aborted)setBusy(false);
  }
 }

 return <section className="min-w-0 space-y-2" aria-label={label}>
  <p className="text-sm">{versionId?`${copy.versionDescription} ${copy.versionScope}`:`${copy.description} ${copy.scope}`}</p>
  <P6Button loading={busy} onClick={copyLink}>{label}</P6Button>
  {feedback?.kind==='copied'&&<p role="status" className="text-sm">{copy.copied}</p>}
  {feedback?.kind==='error'&&<p role="alert" className="text-sm">{versionId&&feedback.reason==='missing'?copy.versionMissing:copy[feedback.reason]}</p>}
  {feedback?.kind==='manual'&&<div className="space-y-1"><p role="status" className="text-sm">{copy.manual}</p>
   <input readOnly aria-label={copy.link} value={feedback.link} onFocus={event=>event.currentTarget.select()} className={goldenInputClassName+' w-full'}/>
  </div>}
 </section>;
}
