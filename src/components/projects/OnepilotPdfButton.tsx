"use client";
import {useP6ExportPolicy} from '@/components/p6/P6ExportPolicy';
import {authorizeP6Export} from '@/lib/p6-ui/exportAuthorization';
import {useState} from "react";
import {FileText} from "lucide-react";
import {goldenPdfButtonClassName} from "@/components/golden/GoldenPage";
import type {OnepilotPdfConfig} from "@/lib/projects/onepilotPdf";

export default function OnepilotPdfButton({config,fileName,disabled=false,describedBy}:Readonly<{config:OnepilotPdfConfig;fileName:string;disabled?:boolean;describedBy?:string}>){
 const exportPolicy=useP6ExportPolicy();
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 return <><button type="button" className={goldenPdfButtonClassName} aria-describedby={describedBy} disabled={disabled||busy||Boolean(exportPolicy&&!exportPolicy.allowed)} onClick={async()=>{setBusy(true);setError("");try{await authorizeP6Export(exportPolicy);const {downloadOnepilotPdf}=await import("@/lib/projects/onepilotPdf");await downloadOnepilotPdf(config,fileName);}catch(cause){setError(cause instanceof Error?cause.message:"Export PDF impossible");}finally{setBusy(false);}}}><FileText className="h-4 w-4"/>{busy?"Préparation…":"Export PDF"}</button>{error&&<span role="alert" className="text-xs text-rose-700">{error}</span>}</>;
}
