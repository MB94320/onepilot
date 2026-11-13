'use client';
import {P6DateInput} from './P6DateInput';
/** Locale-aware month selection through the shared date control; storage remains YYYY-MM. */
export function P6MonthInput({value,onValueChange,label,disabled=false}:{value:string;onValueChange:(month:string)=>void;label:string;disabled?:boolean}){
 return <div className="space-y-1"><P6DateInput aria-label={label} value={/^\d{4}-\d{2}$/.test(value)?`${value}-01`:''} disabled={disabled} onValueChange={date=>onValueChange(date?date.slice(0,7):'')}/><p className="text-xs font-normal text-slate-500 dark:text-slate-400">Choisissez un jour du mois souhaité ; la période enregistrée est le mois entier.</p></div>;
}
