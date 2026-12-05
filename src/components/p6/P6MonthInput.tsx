'use client';
import {P6DateInput} from './P6DateInput';
import {useP6SelectorLanguage} from './p6SelectorLanguage';

/** Locale-aware month selection through the shared date control; storage remains YYYY-MM. */
export function P6MonthInput({value,onValueChange,label,disabled=false,required,min,max}:{
  value:string;onValueChange:(month:string)=>void;label:string;disabled?:boolean;required?:boolean;min?:string;max?:string;
}) {
  const language=useP6SelectorLanguage();
  return <div className="space-y-1">
    <P6DateInput aria-label={label} value={/^\d{4}-\d{2}$/.test(value)?`${value}-01`:''}
      disabled={disabled} required={required} min={min} max={max}
      onValueChange={date=>onValueChange(date?date.slice(0,7):'')}/>
    <p className="text-xs font-normal text-slate-500 dark:text-slate-400">{language==='EN'
      ?'Choose a day in the desired month. The period covers the whole month.'
      :'Choisissez un jour du mois souhaité. La période couvre le mois entier.'}</p>
  </div>;
}
