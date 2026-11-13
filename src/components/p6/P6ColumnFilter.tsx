"use client";
import { Filter } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { columnFilterPosition } from "@/lib/p6-ui/columnFilterPosition";
import { goldenInputClassName } from "@/components/golden/GoldenPage";
import { P6Button } from "./P6Primitives";
import {P6DateInput} from './P6DateInput';
import { isColumnFilterActive, type ColumnFilter, type ColumnFilterValue } from "@/lib/p6-ui/columnFilters";
import { getP6SurfaceCopy } from "@/lib/p6-ui/surfaceCopy";
import { useP6SelectorLanguage } from "./p6SelectorLanguage";

const columnFilterCopy = {
  FR: {
    apply: (label: string) => `Filtrer ${label}`,
    active: (label: string) => `Filtre actif pour ${label}`,
    dialog: (label: string) => `Filtre pour ${label}`,
    minimum: "De",
    maximum: "À",
    contains: "Contient",
    search: (label: string) => `Rechercher dans ${label}`,
    searchOptions: (label: string) => `Rechercher les valeurs de ${label}`,
    selection: (count: number) => `Valeurs distinctes (${count} sélection)${count > 1 ? "s" : ""}`,
    noOptions: "Aucune valeur dans le périmètre.",
    previousOptions: "Valeurs précédentes",
    nextOptions: "Valeurs suivantes",
  },
  EN: {
    apply: (label: string) => `Filter ${label}`,
    active: (label: string) => `Active filter for ${label}`,
    dialog: (label: string) => `Filter for ${label}`,
    minimum: "From",
    maximum: "To",
    contains: "Contains",
    search: (label: string) => `Search ${label}`,
    searchOptions: (label: string) => `Search values for ${label}`,
    selection: (count: number) => `Distinct values (${count} selected)`,
    noOptions: "No values in scope.",
    previousOptions: "Previous values",
    nextOptions: "Next values",
  },
};

export function P6ColumnFilter({label,filter,value,onChange}: {label:string;filter:ColumnFilter;value:ColumnFilterValue;onChange:(value:ColumnFilterValue)=>void}) {
  const language=useP6SelectorLanguage()==='EN'?'EN':'FR';
  const copy=columnFilterCopy[language];
  const locale=language==='EN'?'en':'fr';
  const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
  const [portalRoot,setPortalRoot]=useState<Element|null>(null);
  const open=Boolean(portalRoot);
  const panelId=useId();
  const active=isColumnFilterActive(value);
  const [optionSearch,setOptionSearch]=useState(''),[optionPage,setOptionPage]=useState(0);
  const selectedValues=value.values??(filter.kind!=='text'&&value.text?[value.text]:[]);
  const query=optionSearch.toLocaleLowerCase(locale);
  const options=(filter.options??[]).filter(option=>option.label.toLocaleLowerCase(locale).includes(query));
  const pageSize=30;
  const lastPage=Math.max(0,Math.ceil(options.length/pageSize)-1);
  const visiblePage=Math.min(optionPage,lastPage);
  const triggerLabel=active?copy.active(label):copy.apply(label);
  const toggleValue=(item:string)=>{const next=selectedValues.includes(item)?selectedValues.filter(v=>v!==item):[...selectedValues,item];onChange({...value,text:filter.kind==='text'?value.text:undefined,values:next});};
  const close=()=>{setPortalRoot(null);trigger.current?.focus({preventScroll:true});};
  useLayoutEffect(()=>{
    if(!open || !trigger.current || !panel.current)return;
    const node=panel.current;
    const place=()=>{if(!trigger.current)return;const position=columnFilterPosition(trigger.current.getBoundingClientRect(),{width:window.innerWidth,height:window.innerHeight},node.scrollHeight);Object.assign(node.style,{left:`${position.left}px`,top:`${position.top}px`,width:`${position.width}px`,maxHeight:`${position.maxHeight}px`});};
    place();
    node.querySelector<HTMLElement>('input,select,button')?.focus({preventScroll:true});
    const outside=(event:PointerEvent)=>{if(!node.contains(event.target as Node)&&!trigger.current?.contains(event.target as Node))setPortalRoot(null);};
    const layoutChange=(event:Event)=>{if(!(event.target instanceof Node)||!node.contains(event.target))place();};
    window.addEventListener('pointerdown',outside);
    window.addEventListener('scroll',layoutChange,true);
    window.addEventListener('resize',layoutChange);
    return()=>{window.removeEventListener('pointerdown',outside);window.removeEventListener('scroll',layoutChange,true);window.removeEventListener('resize',layoutChange);};
  },[open]);
  return <>
    <button ref={trigger} type="button" aria-label={triggerLabel} title={triggerLabel} aria-haspopup="dialog" aria-expanded={open} aria-controls={open?panelId:undefined} onClick={event=>{event.stopPropagation();if(open)close();else setPortalRoot(event.currentTarget.closest('[data-p6-expanded="app"],[role="dialog"]')??document.body);}} className={`cursor-pointer rounded p-1 font-normal focus-visible:outline-2 focus-visible:outline-indigo-500 ${active ? "text-indigo-700 dark:text-indigo-300" : "text-slate-500 dark:text-slate-400"}`}><Filter aria-hidden size={15}/></button>
    {portalRoot&&createPortal(<div ref={panel} id={panelId} role="dialog" aria-label={copy.dialog(label)} className="fixed z-[400] w-56 space-y-3 overflow-y-auto rounded-xl border border-slate-300 bg-white p-3 font-normal text-slate-900 shadow-lg dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:[color-scheme:dark]" onClick={event=>event.stopPropagation()} onKeyDown={event=>{
      event.stopPropagation();
      if(event.key==='Escape'){event.preventDefault();close();}
      if(event.key==='Tab'){
        const controls=[...event.currentTarget.querySelectorAll<HTMLElement>('input:not([disabled]),select:not([disabled]),button:not([disabled]),summary')].filter(node=>node.getClientRects().length>0);
        const first=controls[0],last=controls.at(-1);
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
      }
    }}>
      <p className="text-xs font-semibold">{label}</p>
      {(filter.kind === "number" || filter.kind === "date") && (["min","max"] as const).map(bound=>{
        const caption=bound==="min"?copy.minimum:copy.maximum;
        const inputLabel=`${caption} · ${label}`;
        return <label key={bound} className="block text-xs">{caption}
          {filter.kind==='date'
            ? <P6DateInput aria-label={inputLabel} value={value[bound]??''} onValueChange={date=>onChange({...value,[bound]:date})}/>
            : <input aria-label={inputLabel} type="number" value={value[bound]??''} className={goldenInputClassName} onChange={event=>onChange({...value,[bound]:event.target.value})}/>}
        </label>;
      })}
      {filter.kind==="text"&&<label className="block text-xs">{copy.contains}
        <input type="search" aria-label={copy.search(label)} className={goldenInputClassName} value={value.text??''} onChange={event=>onChange({text:event.target.value})}/>
      </label>}
      {!!filter.options?.length&&<details open={!['number','date','text'].includes(filter.kind)}>
        <summary className="cursor-pointer text-xs font-medium">{copy.selection(selectedValues.length)}</summary>
        <div className="mt-2 space-y-2">
          <input type="search" aria-label={copy.searchOptions(label)} className={goldenInputClassName} value={optionSearch} onChange={event=>{setOptionSearch(event.target.value);setOptionPage(0);}}/>
          <div className="max-h-40 space-y-1 overflow-auto">
            {options.slice(visiblePage*pageSize,(visiblePage+1)*pageSize).map(option=><label key={option.value} className="flex items-start gap-2 text-xs">
              <input type="checkbox" className="mt-0.5 accent-indigo-600" checked={selectedValues.includes(option.value)} onChange={()=>toggleValue(option.value)}/>
              <span className="min-w-0 break-words">{option.label}</span>
            </label>)}
            {!options.length&&<p className="text-xs">{copy.noOptions}</p>}
          </div>
          {lastPage>0&&<div className="flex items-center justify-between gap-1">
            <P6Button disabled={visiblePage===0} onClick={()=>setOptionPage(visiblePage-1)} aria-label={copy.previousOptions}>‹</P6Button>
            <span className="text-xs">{visiblePage+1} / {lastPage+1}</span>
            <P6Button disabled={visiblePage===lastPage} onClick={()=>setOptionPage(visiblePage+1)} aria-label={copy.nextOptions}>›</P6Button>
          </div>}
        </div>
      </details>}
      <P6Button onClick={()=>onChange({})} disabled={!active}>{getP6SurfaceCopy(language).reset}</P6Button>
    </div>,portalRoot)}
  </>;
}
