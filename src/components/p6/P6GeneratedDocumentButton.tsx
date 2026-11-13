'use client';
import Link from 'next/link';
import {useRef,useState} from 'react';
import {documentCataloguePath} from '@/lib/business/documentReferences';
import {P6Button} from './P6Primitives';
export function P6GeneratedDocumentButton({orgId,costingId,ptfVersionId,documentId,kind,onGenerated}:{orgId:string;costingId?:string;ptfVersionId?:string;documentId?:string;kind:'TECHNICAL_SHEET'|'CLIENT_PROPOSAL'|'PTF_CLIENT_PROPOSAL';onGenerated?:()=>Promise<unknown>}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const intent=useRef<string|null>(null);
 return <><P6Button loading={busy} onClick={async()=>{setBusy(true);setError('');try{
  intent.current??=crypto.randomUUID();
  const endpoint=`/api/organizations/${encodeURIComponent(orgId)}/generated-documents`;
  const response=await fetch(documentId?`${endpoint}?documentId=${encodeURIComponent(documentId)}`:endpoint,documentId?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...(kind==='PTF_CLIENT_PROPOSAL'?{ptfVersionId}:{costingId}),kind,requestId:intent.current,reason:kind==='PTF_CLIENT_PROPOSAL'?'Génération PTF client depuis sa version approuvée':kind==='TECHNICAL_SHEET'?'Génération fiche technique interne':'Génération proposition client'})});
  if(!response.ok){const result=await response.json();throw Error(result.message??'Génération impossible.');}
  const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`p6one-${kind.toLowerCase()}-${response.headers.get('X-Document-Id')??documentId??costingId}.pdf`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);await onGenerated?.();
 }catch(e){setError(e instanceof Error?e.message:'Génération impossible.');}finally{setBusy(false);}}}>{kind==='PTF_CLIENT_PROPOSAL'?(documentId?'Télécharger la PTF PDF':'Générer la PTF PDF'):kind==='TECHNICAL_SHEET'?'Fiche technique PDF':'Proposition client PDF'}</P6Button>{documentId&&<Link className="text-xs font-semibold text-indigo-700 underline underline-offset-4 dark:text-indigo-300" href={documentCataloguePath(orgId,documentId)}>Ouvrir la fiche dans la GED</Link>}{error&&<p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}</>;
}
