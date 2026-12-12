"use client";
import {useId, useRef, useState} from 'react';
import {ChevronDown, Check} from 'lucide-react';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Drawer} from './P6Primitives';
import {normalizeSearch} from '@/lib/p6-ui/search';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {p6SearchableSelectCopy} from '@/config/translations';

export type SearchableOption={value:string;label:string;group?:string;keywords?:string;reference?:string};

/** Large select: value remains canonical; search/grouping are presentation only. */
export function P6SearchableSelect({label,value,options,onChange,disabled=false,loading=false,remoteSearch}:{
 label:string;
 value:string;
 options:readonly SearchableOption[];
 onChange:(value:string)=>void;
 disabled?:boolean;
 loading?:boolean;
 remoteSearch?:{value:string;onChange:(value:string)=>void;loading?:boolean;hint?:string;selected?:SearchableOption};
}) {
 const locale=useP6SelectorLanguage();
 const copy=p6SearchableSelectCopy[locale];
 const id=useId();
 const [open,setOpen]=useState(false);
 const [localQuery,setLocalQuery]=useState('');
 const query=remoteSearch?.value??localQuery;
 const setQuery=remoteSearch?.onChange??setLocalQuery;
 const searchInput=useRef<HTMLInputElement>(null);
 const buttons=useRef(new Map<string,HTMLButtonElement>());
 const search=normalizeSearch(query);
 const groups=new Map<string,SearchableOption[]>();
 for(const option of options){
  if(!remoteSearch&&!normalizeSearch(option.label+' '+option.value+' '+(option.keywords??'')).includes(search))continue;
  const key=option.group??copy.options;
  const group=groups.get(key)??[];
  group.push(option);
  groups.set(key,group);
 }
 const visible=[...groups.values()].flat();
 const selected=options.find(option=>option.value===value)??(remoteSearch?.selected?.value===value?remoteSearch.selected:undefined);
 const dialogId=id+'-dialog';
 const openChoices=()=>{setQuery('');setOpen(true);};
 function focus(index:number) {
  if(!visible.length)return;
  buttons.current.get(visible[(index+visible.length)%visible.length].value)?.focus();
 }

 return <div className="space-y-1 text-sm">
  <span id={id+'-label'}>{label}</span>
  <button type="button" role="combobox" aria-labelledby={id+'-label'} aria-haspopup="dialog" aria-expanded={open}
   aria-busy={loading||undefined} aria-controls={open?dialogId:undefined} disabled={disabled||loading}
   className={goldenInputClassName+' flex items-center justify-between gap-2 text-left'}
   onClick={openChoices} onKeyDown={event=>{
    if(event.key==='ArrowDown'&&!open){event.preventDefault();openChoices();}
   }}>
   <span className="min-w-0 truncate">{loading?copy.loading:selected?.label??(value?copy.unresolved:copy.choose)}</span>
   <ChevronDown aria-hidden className="h-4 w-4 shrink-0"/>
  </button>
  {open&&<P6Drawer id={dialogId} initialFocus={searchInput} title={copy.dialog(label)}
   subtitle={remoteSearch?.hint??copy.description} onClose={()=>setOpen(false)}>
   <label className="block space-y-1 text-sm">
    <span>{copy.search}</span>
    <input ref={searchInput} type="search" aria-label={copy.searchLabel(label)} className={goldenInputClassName}
     value={query} onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{
      if(event.key==='ArrowDown'&&visible.length){event.preventDefault();focus(0);}
     }}/>
   </label>
   <p role="status" className="text-xs text-slate-600 dark:text-slate-300">{remoteSearch?.loading?copy.loading:copy.results(visible.length)}</p>
   <div role="listbox" aria-label={label} className="space-y-3">
    {[...groups].map(([group,entries])=><div role="group" aria-label={group} key={group}>
     <h3 className="sticky top-0 bg-slate-100 px-2 py-1 text-xs font-semibold dark:bg-slate-800">{group}</h3>
     {entries.map(option=><button type="button" role="option" aria-selected={option.value===value} key={option.value}
      ref={element=>{if(element)buttons.current.set(option.value,element);else buttons.current.delete(option.value);}}
      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-slate-100 dark:hover:bg-slate-800"
      onClick={()=>{onChange(option.value);setOpen(false);}} onKeyDown={event=>{
       if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
       event.preventDefault();
       const index=visible.findIndex(item=>item.value===option.value);
       focus(event.key==='Home'?0:event.key==='End'?visible.length-1:index+(event.key==='ArrowDown'?1:-1));
      }}>
      <span className="min-w-0">
       <span className="block">{option.label}</span>
       {option.reference&&<span className="block text-xs text-slate-500 dark:text-slate-400">{option.reference}</span>}
      </span>
      {option.value===value&&<Check aria-hidden className="h-4 w-4"/>}
     </button>)}
    </div>)}
   </div>
   {!visible.length&&!remoteSearch?.loading&&<p className="text-sm">{copy.empty}</p>}
  </P6Drawer>}
 </div>;
}
