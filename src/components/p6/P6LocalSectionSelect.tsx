"use client";
import {useContext} from 'react';
import {P6FormDraftContext} from './P6FormDraftContext';
import {p6WorkflowLabel} from "@/lib/p6-ui/cellPresentation";

import { goldenDatasetSelectClassName, goldenPanelClassName } from "@/components/golden/GoldenPage";
import {P6Button} from './P6Primitives';
import {p6SelectorLabel,useP6SelectorLanguage} from './p6SelectorLanguage';

export type P6WorkflowItem<T extends string> = Readonly<{key:T;label:string;group?:string}>;

/** Business sub-process navigation. Views of one dataset remain in P6ViewSwitcher. */
export function P6WorkflowSelector<T extends string>({items,value,onChange,label="Section du workflow",description,disabled=false,presentation='select',compact=false}:{items:readonly P6WorkflowItem<T>[];value:T;onChange:(value:T)=>void;label?:string;description?:string;disabled?:boolean;presentation?:'select'|'segmented';compact?:boolean}) {
 const drafts=useContext(P6FormDraftContext);
 const language=useP6SelectorLanguage();
 const displayLabel=p6SelectorLabel(label,language);
 const optionLabel=(option:string)=>p6SelectorLabel(p6WorkflowLabel(option),language);
 function change(next:T){
  if(disabled||next===value||!items.some(item=>item.key===next))return;
  if(!drafts){onChange(next);return;}
  void drafts.canChangeSection().then(allowed=>{if(allowed)onChange(next);});
 }
 const groups=[...new Set(items.map(item=>item.group ?? ''))];
 if(presentation==='segmented')return <fieldset data-p6-workflow-selector disabled={disabled} className="flex min-w-0 flex-wrap items-center gap-1"><legend className="sr-only">{displayLabel}</legend>{items.map(item=><P6Button key={item.key} variant={value===item.key?'secondary':'ghost'} aria-pressed={value===item.key} onClick={()=>change(item.key)}>{optionLabel(item.label)}</P6Button>)}</fieldset>;
 return <fieldset data-p6-workflow-selector className={compact ? "flex min-w-0 flex-wrap items-center gap-2" : `flex w-full min-w-0 flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:gap-3 ${goldenPanelClassName}`}><legend className="sr-only">{displayLabel}</legend><span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{displayLabel}</span>{description&&<span className="hidden min-w-0 truncate text-xs text-slate-500 lg:inline dark:text-slate-400">{description}</span>}<label className={compact ? "min-w-0" : "min-w-0 sm:ml-auto"}><span className="sr-only">{displayLabel}</span><select disabled={disabled} aria-label={displayLabel} value={value} onChange={e=>change(e.target.value as T)} className={`${goldenDatasetSelectClassName} w-full sm:w-56`}>{groups.map(group=>group?<optgroup label={p6SelectorLabel(group,language)} key={group}>{items.filter(item=>item.group===group).map(item=><option key={item.key} value={item.key}>{optionLabel(item.label)}</option>)}</optgroup>:items.filter(item=>!item.group).map(item=><option key={item.key} value={item.key}>{optionLabel(item.label)}</option>))}</select></label></fieldset>;
}

/** Compatibility alias for pages migrated before the canonical name was frozen. */
export const P6LocalSectionSelect = P6WorkflowSelector;
