'use client';
import {useId} from 'react';
import type {CommercialTerms} from '@/lib/business/orders';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {P6DateInput} from './P6DateInput';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {commercialTermsCopy} from './p6OrderSheetCopy';

export function P6CommercialTerms({value,onChange}:{value:CommercialTerms;onChange?:(terms:CommercialTerms)=>void}) {
 const id=useId();
 const english=useP6SelectorLanguage()==='EN';
 const copy=commercialTermsCopy[english?'EN':'FR'];
 const fields=Object.keys(copy.fields) as (keyof CommercialTerms)[];
 return <section className="space-y-3">
  <h3 className="text-sm font-semibold">{copy.title}</h3>
  {onChange ? <>
   <p className="text-xs">{copy.guidance}</p>
   <div className="grid gap-3 sm:grid-cols-2">
    {fields.map(key=><div key={key} className="text-sm">
     <label htmlFor={`${id}-${key}`}>{copy.fields[key]}</label>
     {key==='deliveryDate'
      ? <P6DateInput id={`${id}-${key}`} value={value.deliveryDate??''} onValueChange={deliveryDate=>onChange({...value,deliveryDate})}/>
      : <textarea id={`${id}-${key}`} className={goldenInputClassName} value={value[key]??''} onChange={event=>onChange({...value,[key]:event.target.value})}/>}
    </div>)}
   </div>
  </> : <dl className="grid gap-3 text-sm sm:grid-cols-2">
   {fields.map(key=><div key={key}>
    <dt className="font-semibold">{copy.fields[key]}</dt>
    <dd className="whitespace-pre-wrap">{key==='deliveryDate'
     ? formatP6Date(value.deliveryDate,{locale:english?'en':'fr',fallback:copy.missing})
     : value[key]||copy.missing}</dd>
   </div>)}
  </dl>}
 </section>;
}
