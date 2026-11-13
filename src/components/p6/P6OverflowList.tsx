"use client";
import { useRef, useState } from "react";
import { P6Button, P6Drawer } from "./P6Primitives";
import { getP6SurfaceCopy } from "@/lib/p6-ui/surfaceCopy";
import { useP6SelectorLanguage } from "./p6SelectorLanguage";

/** Only the exhaustive values of this cell, never an entity/detail drawer. */
export function P6OverflowList({items,title,emptyLabel}:{items:readonly {id:string;label:string}[];title:string;emptyLabel?:string}) {
 const copy=getP6SurfaceCopy(useP6SelectorLanguage());
 const listLabel=copy.viewList(title);
 const [open,setOpen]=useState(false);const trigger=useRef<HTMLSpanElement>(null);
 const unique=items.filter((item,index)=>items.findIndex(other=>other.id===item.id)===index);
 if(!unique.length)return <span className="text-xs text-slate-500 dark:text-slate-400">{emptyLabel??copy.noItems}</span>;
 return <span className="inline-flex max-w-full items-center gap-1" data-p6-overflow-list onClick={event=>event.stopPropagation()}>
  {unique.slice(0,2).map(item=><span key={item.id} title={item.label} className="max-w-28 truncate rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">{item.label}</span>)}
  {unique.length>2&&<span ref={trigger}><P6Button className="h-7 shrink-0 px-2 text-xs" title={listLabel} aria-label={`${listLabel} (${unique.length})`} aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}>+{unique.length-2}</P6Button></span>}
  {open&&<P6Drawer title={title} onClose={()=>{setOpen(false);requestAnimationFrame(()=>trigger.current?.querySelector<HTMLButtonElement>("button")?.focus());}}><ul className="space-y-2">{unique.map(item=><li key={item.id} className="break-words rounded-lg border border-slate-200 p-2 text-sm dark:border-slate-700">{item.label}</li>)}</ul></P6Drawer>}
 </span>;
}
