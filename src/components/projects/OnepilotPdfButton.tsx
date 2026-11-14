"use client";

import {useState} from 'react';
import {FileText} from 'lucide-react';
import {goldenPdfButtonClassName} from '@/components/golden/GoldenPage';
import {useP6ExportScope} from '@/components/p6/useP6ExportScope';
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
 const [request,setRequest]=useState<{scope:string;signal:AbortSignal;busy:boolean;error:string}|null>(null);
 const unavailable=disabled||Boolean(exportPolicy&&!exportPolicy.allowed);
 const exportScope=useP6ExportScope(JSON.stringify([fileName,config,unavailable]));
 const scope=exportScope.key;
 const current=request?.scope===scope&&!request.signal.aborted?request:null;
 const busy=current?.busy??false;
 const error=current?.error??'';

 async function exportPdf(){
  if(unavailable)return;
  const signal=exportScope.begin();
  if(!signal)return;
  setRequest({scope,signal,busy:true,error:''});
  try{
   await authorizeP6Export(exportPolicy);
   if(signal.aborted)return;
   const {downloadOnepilotPdf}=await import('@/lib/projects/onepilotPdf');
   if(signal.aborted)return;
   await downloadOnepilotPdf(config,fileName,signal);
  }catch(cause){
   if(!signal.aborted)setRequest({scope,signal,busy:false,error:p6ExportFailure(cause,language)});
  }finally{
   exportScope.finish(signal);
   if(!signal.aborted)setRequest(current=>current?.busy?{...current,busy:false}:current);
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
