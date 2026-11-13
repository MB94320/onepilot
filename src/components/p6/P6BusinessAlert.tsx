"use client";

import type { ReactNode } from "react";
import { AlertTriangle, CircleAlert, CircleCheck, Info, ShieldAlert } from "lucide-react";
import { useP6SelectorLanguage } from "./p6SelectorLanguage";
import { P6SemanticBadge } from "./P6SemanticBadge";

const tones = {
 info: {icon:Info, badge:"info", style:"border-s-sky-500 bg-sky-50/55 dark:bg-sky-950/30"},
 warning: {icon:AlertTriangle, badge:"warning", style:"border-s-amber-500 bg-amber-50/55 dark:bg-amber-950/30"},
 risk: {icon:ShieldAlert, badge:"warning", style:"border-s-orange-500 bg-orange-50/55 dark:bg-orange-950/30"},
 critical: {icon:CircleAlert, badge:"danger", style:"border-s-rose-600 bg-rose-50/55 dark:bg-rose-950/30"},
 resolved: {icon:CircleCheck, badge:"success", style:"border-s-emerald-500 bg-emerald-50/55 dark:bg-emerald-950/30"},
} as const;

const copy = {
 FR: {info:"Information", warning:"Attention", risk:"Risque", critical:"Critique", resolved:"Résolu",
  cause:"Facteur", impact:"Impact", source:"Source", recommendation:"Suite proposée", owner:"Responsable", deadline:"Échéance"},
 EN: {info:"Information", warning:"Attention", risk:"Risk", critical:"Critical", resolved:"Resolved",
  cause:"Factor", impact:"Impact", source:"Source", recommendation:"Recommended next step", owner:"Owner", deadline:"Due date"},
} as const;

type Detail = "cause" | "impact" | "source" | "recommendation" | "owner" | "deadline";
const detailOrder: readonly Detail[] = ["cause","impact","owner","deadline","source","recommendation"];

export function P6BusinessAlert({tone,title,observed,action,...details}: {
 tone: keyof typeof tones;
 title: string;
 observed: ReactNode;
 action?: ReactNode;
} & Partial<Record<Detail,ReactNode>>) {
 const labels = copy[useP6SelectorLanguage()==="EN"?"EN":"FR"];
 const {icon:Icon,badge,style} = tones[tone];
 const fields = detailOrder.filter(key=>details[key]!=null && details[key]!==false && details[key]!=="");
 return <article data-p6-business-alert={tone} className={`min-w-0 rounded-xl border border-slate-200 border-s-4 p-4 dark:border-y-slate-700 dark:border-e-slate-700 ${style}`}>
  <div className="flex items-start gap-3">
   <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-slate-700 dark:text-slate-200"/>
   <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-slate-950 dark:text-white">{title}</h3><P6SemanticBadge label={labels[tone]} tone={badge} semanticValue={tone} badgeColor={tone==="risk"?"provisional":undefined}/></div>
    <div className="mt-2 text-sm text-slate-800 dark:text-slate-100">{observed}</div>
    {fields.length>0 && <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">{fields.map(key=>
     <div key={key} className="min-w-0"><dt className="font-semibold text-slate-800 dark:text-slate-100">{labels[key]}</dt><dd className="mt-1 text-slate-600 dark:text-slate-300">{details[key]}</dd></div>
    )}</dl>}
    {action && <div className="mt-3 flex flex-wrap gap-2">{action}</div>}
   </div>
  </div>
 </article>;
}
