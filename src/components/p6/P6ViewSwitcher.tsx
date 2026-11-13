"use client";
import {useContext} from 'react';
import {P6FormDraftContext} from './P6FormDraftContext';
import { LayoutGrid, List, Columns3, type LucideIcon } from "lucide-react";
import { goldenButtonClassName, goldenDatasetSelectClassName, goldenSelectedButtonClassName } from "@/components/golden/GoldenPage";
import { p6SelectorLabel, useP6SelectorLanguage } from "./p6SelectorLanguage";
/** Representation of one dataset, not business navigation. */
export function P6ViewSwitcher<T extends string>({value,onChange,items,label="Vue"}:{value:T;onChange:(value:T)=>void;items:readonly {key:T;label:string;icon?:LucideIcon}[];label?:string}) {
 const drafts=useContext(P6FormDraftContext);
 const language=useP6SelectorLanguage();
 function change(next:T){
  if(next===value||!items.some(item=>item.key===next))return;
  if(!drafts){onChange(next);return;}
  void drafts.canChangeSection().then(allowed=>{if(allowed)onChange(next);});
 }
 const displayLabel=p6SelectorLabel(label,language);
 if(items.length<2)return null;
 return <div data-p6-view-switcher className="min-w-0">
  <label className="flex items-center gap-2 text-xs sm:hidden"><span>{displayLabel}</span><select aria-label={displayLabel} value={value} onChange={event=>change(event.currentTarget.value as T)} className={`${goldenDatasetSelectClassName} max-w-full`}>{items.map(item=><option key={item.key} value={item.key}>{p6SelectorLabel(item.label,language)}</option>)}</select></label>
  <div role="group" aria-label={displayLabel} className="hidden grid-flow-col auto-cols-fr gap-1 sm:inline-grid" onKeyDown={event=>{
   if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
   const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-view]"));
   const index=buttons.indexOf(event.target as HTMLButtonElement);if(index<0)return;
   event.preventDefault();const next=event.key==="Home"?0:event.key==="End"?buttons.length-1:(index+(event.key==="ArrowRight"?1:-1)+buttons.length)%buttons.length;
   buttons[next]?.focus();buttons[next]?.click();
  }}>{items.map(item=>{const Icon=item.icon??({table:List,cards:LayoutGrid,kanban:Columns3} as Record<string,LucideIcon>)[item.key];return <button type="button" key={item.key} data-view={item.key} aria-pressed={value===item.key} onClick={()=>change(item.key)} className={value===item.key?goldenSelectedButtonClassName:`${goldenButtonClassName} border border-transparent text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800`}>{Icon&&<Icon aria-hidden className="h-4 w-4"/>}{p6SelectorLabel(item.label,language)}</button>;})}</div>
 </div>;
}
