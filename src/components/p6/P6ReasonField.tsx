"use client";
import { useId } from "react";
import { getP6SurfaceCopy } from "@/lib/p6-ui/surfaceCopy";
import { useP6SelectorLanguage } from "./p6SelectorLanguage";
import { goldenInputClassName } from "@/components/golden/GoldenPage";
export function P6ReasonField({value,onChange,disabled=false}:{value:string;onChange:(value:string)=>void;disabled?:boolean}) {
  const id=useId();
  const copy=getP6SurfaceCopy(useP6SelectorLanguage());
  return <div className="space-y-1"><label htmlFor={id} className="block text-sm font-semibold">{copy.auditReason} <span aria-hidden="true" className="text-rose-600 dark:text-rose-400">*</span></label><textarea id={id} required aria-required="true" aria-describedby={`${id}-help`} disabled={disabled} maxLength={2000} className={goldenInputClassName} value={value} onChange={event=>onChange(event.target.value)}/><p id={`${id}-help`} className="text-xs text-slate-600 dark:text-slate-300">{copy.auditReasonHelp}</p></div>;
}
