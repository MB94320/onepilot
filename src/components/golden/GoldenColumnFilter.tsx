"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Filter, Search } from "lucide-react";
import { goldenInputClassName } from "./GoldenPage";

export function GoldenColumnFilter({ label, values, selected, onChange }: Readonly<{ label: string; values: string[]; selected: string[]; onChange: (values: string[]) => void; compact?: boolean }>) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 8, top: 8 });
  const options = [...new Set(values.map(value => value.trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b, "fr", {numeric:true}));
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!panel.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus({preventScroll:true}); } };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [open]);
  return <><button ref={trigger} type="button" aria-label={`Filtrer la colonne ${label}`} aria-expanded={open} onClick={event => { event.stopPropagation(); const rect = event.currentTarget.getBoundingClientRect(); setPosition({ left: Math.max(8, Math.min(innerWidth-296,rect.right-288)), top: Math.max(8,Math.min(innerHeight-360,rect.bottom+4)) }); setOpen(!open); }} className={`inline-flex h-6 w-6 items-center justify-center rounded ${selected.length ? "bg-indigo-100 text-indigo-700" : "text-slate-400 hover:text-indigo-700"}`}><Filter className="h-3.5 w-3.5" /></button>{open && createPortal(<div ref={panel} role="dialog" aria-label={`Filtre ${label}`} style={{...position,zIndex:400}} className="fixed w-72 rounded-xl border border-slate-200 bg-white p-3 text-xs font-normal text-slate-700 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" onClick={event=>event.stopPropagation()}>
    <label className="flex items-center gap-2"><Search className="h-4 w-4" /><input aria-label="Rechercher dans la colonne" placeholder="Rechercher dans la colonne" className={goldenInputClassName} value={search} onChange={event=>setSearch(event.target.value)} /></label>
    <div className="my-2 flex justify-between"><button type="button" onClick={()=>onChange(options)}>Tout sélectionner</button><button type="button" onClick={()=>onChange([])}>Effacer</button></div>
    <div className="max-h-52 overflow-auto">{options.filter(value=>value.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr"))).map(value=><label key={value} className="flex items-center gap-2 rounded px-2 py-2 hover:bg-indigo-50 dark:hover:bg-indigo-950"><input type="checkbox" checked={selected.includes(value)} onChange={()=>onChange(selected.includes(value)?selected.filter(item=>item!==value):[...selected,value])} />{value}</label>)}</div>
    <div className="mt-2 flex justify-end"><button type="button" onClick={()=>{setOpen(false);trigger.current?.focus({preventScroll:true});}}>Appliquer</button></div>
  </div>, document.fullscreenElement || document.body)}</>;
}

export { filterTableRows } from "@/lib/projects/tableFilters";
