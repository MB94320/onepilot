"use client";

import {useRef,useState} from 'react';
import {FileText} from 'lucide-react';
import {goldenPdfButtonClassName} from '@/components/golden/GoldenPage';
import {useP6ExportPolicy} from '@/components/p6/P6ExportPolicy';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {getP6AnalyticsCopy,p6ExportFailure} from '@/lib/p6-ui/analyticsCopy';
import {authorizeP6Export} from '@/lib/p6-ui/exportAuthorization';
import type {OnepilotPdfConfig} from '@/lib/projects/onepilotPdf';

export default function OnepilotPdfButton({config,fileName,disabled=false,describedBy}:Readonly<{
 config:OnepilotPdfConfig;fileName:string;disabled?:boolean;describedBy?:string;
}>){
 const exportPolicy=useP6ExportPolicy();
 const language=useP6SelectorLanguage();
 const copy=getP6AnalyticsCopy(language);
 const inFlight=useRef(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const unavailable=disabled||Boolean(exportPolicy&&!exportPolicy.allowed);

 async function exportPdf(){
  if(unavailable||inFlight.current)return;
  inFlight.current=true;
  setBusy(true);
  setError('');
  try{
   await authorizeP6Export(exportPolicy);
   const {downloadOnepilotPdf}=await import('@/lib/projects/onepilotPdf');
   await downloadOnepilotPdf(config,fileName);
  }catch(cause){
   setError(p6ExportFailure(cause,language));
  }finally{
   inFlight.current=false;
   setBusy(false);
  }
 }

 return <>
  <button type="button" className={goldenPdfButtonClassName} aria-describedby={describedBy} aria-busy={busy}
    disabled={unavailable||busy} onClick={exportPdf}>
    <span data-p6-pdf-icon className="inline-flex shrink-0 rounded bg-red-700 p-0.5 text-white" aria-hidden><FileText className="h-3.5 w-3.5"/></span>
    {busy?copy.preparing:'Export PDF'}
  </button>
  {error&&<span role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</span>}
 </>;
}
