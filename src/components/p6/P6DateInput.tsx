"use client";
import {useCallback,useContext,useEffect,useId,useRef,useState,type InputHTMLAttributes} from 'react';
import {P6FormDraftContext} from './P6FormDraftContext';
import {CalendarDays} from 'lucide-react';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {formatP6Date,type P6Locale} from '@/lib/p6-ui/formatters';
import {parseP6DateInput,dateInputDraftText,type P6DateInputDraft} from '@/lib/p6-ui/dateInput';
import { useP6SelectorLanguage } from './p6SelectorLanguage';

export function P6DateInput({value,onValueChange,resetKey=0,locale: customLocale,className='',disabled,readOnly,min,max,name,...props}: Omit<InputHTMLAttributes<HTMLInputElement>,'value'|'onChange'|'type'>&{value:string;onValueChange:(value:string)=>void;resetKey?:string|number;locale?:P6Locale}) {
  const language=useP6SelectorLanguage();
  const locale=customLocale??(language==='EN'?'en':'fr');
  const formDraft=useContext(P6FormDraftContext),draftId=useId();
  const updateInvalid=formDraft?.updateInvalid;
  const editorResetKey=formDraft?`${resetKey}:${formDraft.resetEpoch}`:resetKey;
  const [draft,setDraft]=useState<P6DateInputDraft|null>(null);
  const textInput=useRef<HTMLInputElement>(null),picker=useRef<HTMLInputElement>(null);
  const pattern=locale==='fr'?'jj/mm/aaaa':locale==='en'?'yyyy/mm/dd':'aaaa/mm/dd';
  const errorFor=useCallback((iso:string|null)=>{
    const english=locale==='en';
    if(iso===null) return english?`Invalid date (${pattern}).`:`Date invalide (${pattern}).`;
    if(!iso||!(min&&iso<min||max&&iso>max))return '';
    const start=min?` · ${english?'from':'à partir du'} ${formatP6Date(min,{locale})}`:'';
    const end=max?` · ${english?'through':'jusqu’au'} ${formatP6Date(max,{locale})}`:'';
    return `${english?'Date outside the allowed range':'Date hors période autorisée'}${start}${end}.`;
  },[pattern,min,max,locale]);
  const draftText=dateInputDraftText(draft,value,locale,editorResetKey);
  const pendingDraftIssue=draftText!==null?errorFor(parseP6DateInput(draftText,locale)):'';
  const errorId=`${draftId}-error`;
  useEffect(()=>{updateInvalid?.(draftId,Boolean(pendingDraftIssue));},[updateInvalid,draftId,pendingDraftIssue]);
  useEffect(()=>()=>updateInvalid?.(draftId,false),[updateInvalid,draftId]);
  // A reset/navigation owns a new editing context. Never resurrect an invalid
  // draft when navigation later returns to its previous canonical value.
  if(draft!==null&&draftText===null)setDraft(null);
  useEffect(()=>{
    const input=textInput.current;
    if(input)input.setCustomValidity(errorFor(parseP6DateInput(input.value,locale)));
  },[value,locale,editorResetKey,errorFor]);
  return <span data-p6-date-input className="block"><span className="relative block">{name&&<input type="hidden" name={name} value={value} disabled={disabled}/>}
    <input {...props} aria-invalid={pendingDraftIssue?true:props['aria-invalid']} aria-describedby={[props['aria-describedby'],pendingDraftIssue?errorId:undefined].filter(Boolean).join(' ')||undefined} ref={textInput} type="text" disabled={disabled} readOnly={readOnly} inputMode="numeric" placeholder={pattern} value={draftText??formatP6Date(value,{locale,fallback:''})} className={`${goldenInputClassName} pr-10 ${className}`} onChange={event=>{
      const raw=event.target.value,iso=parseP6DateInput(raw,locale),issue=errorFor(iso),accepted=iso!==null&&!issue;
      setDraft({text:raw,sourceValue:accepted?iso:value,locale,resetKey:editorResetKey});
      event.target.setCustomValidity(issue);updateInvalid?.(draftId,Boolean(issue));
      if(accepted)onValueChange(iso);
    }} onBlur={event=>{if(!errorFor(parseP6DateInput(event.target.value,locale)))setDraft(null);}}/>
    <button type="button" disabled={disabled||readOnly} aria-label={locale==='en'?'Open calendar':'Ouvrir le calendrier'} className="absolute inset-y-0 right-1 flex w-8 items-center justify-center rounded-lg text-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-slate-300" onClick={()=>{if(picker.current?.showPicker)picker.current.showPicker();else picker.current?.click();}}><CalendarDays aria-hidden size={16}/></button>
    <input ref={picker} type="date" min={min} max={max} aria-hidden tabIndex={-1} disabled={disabled||readOnly} value={value} className="pointer-events-none absolute bottom-0 right-0 h-px w-px opacity-0" onChange={event=>{textInput.current?.setCustomValidity('');updateInvalid?.(draftId,false);onValueChange(event.target.value);setDraft(null);textInput.current?.focus();}}/>
  </span>{pendingDraftIssue&&<span id={errorId} role="alert" className="mt-1 block text-xs text-rose-700 dark:text-rose-300">{pendingDraftIssue}</span>}</span>;
}
