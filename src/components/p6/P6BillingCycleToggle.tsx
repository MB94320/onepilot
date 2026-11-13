"use client";
import { useId, useRef } from 'react';
export function P6BillingCycleToggle({value,onChange}:{value:'monthly'|'annual';onChange:(value:'monthly'|'annual')=>void}){
 const id=useId();const group=useRef<HTMLDivElement>(null);
 return <div ref={group} role="radiogroup" aria-label="Cycle tarifaire" className="inline-flex rounded-lg border border-slate-300 p-1 dark:border-slate-600">{(['monthly','annual'] as const).map(cycle=><button id={`${id}-${cycle}`} key={cycle} type="button" role="radio" aria-checked={value===cycle} tabIndex={value===cycle?0:-1} className={`rounded-md px-3 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500 ${value===cycle?'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200':'text-slate-600 dark:text-slate-300'}`} onClick={()=>onChange(cycle)} onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?'monthly':e.key==='End'?'annual':cycle==='monthly'?'annual':'monthly';onChange(next);group.current?.querySelector<HTMLButtonElement>(`[id="${id}-${next}"]`)?.focus();}}}>{cycle==='monthly'?'Mensuel':'Annuel'}</button>)}</div>;
}
