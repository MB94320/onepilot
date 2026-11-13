'use client';
import {useId} from 'react';
import {CommercialTermLabels,type CommercialTerms} from '@/lib/business/orders';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6DateInput} from './P6DateInput';
import {formatP6Date} from '@/lib/p6-ui/formatters';
export function P6CommercialTerms({value,onChange}:{value:CommercialTerms;onChange?:(terms:CommercialTerms)=>void}){
 const id=useId();
 return <section className="space-y-3"><h3 className="text-sm font-semibold">Conditions commerciales et livraison</h3>{onChange?<><p className="text-xs">Renseignez explicitement les conditions, ou leur non-applicabilité justifiée. Une condition absente sera signalée comme écart critique lors du rapprochement commande.</p><div className="grid gap-3 sm:grid-cols-2">{Object.entries(CommercialTermLabels).map(([key,label])=><div key={key} className="text-sm"><label htmlFor={`${id}-${key}`}>{label}</label>{key==='deliveryDate'?<P6DateInput id={`${id}-${key}`} value={value.deliveryDate??''} onValueChange={deliveryDate=>onChange({...value,deliveryDate})}/>:<textarea id={`${id}-${key}`} className={goldenInputClassName} value={value[key as keyof CommercialTerms]??''} onChange={e=>onChange({...value,[key]:e.target.value})}/>}</div>)}</div></>:<dl className="grid gap-3 text-sm sm:grid-cols-2">{Object.entries(CommercialTermLabels).map(([key,label])=><div key={key}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap">{key==='deliveryDate'?formatP6Date(value.deliveryDate):value[key as keyof CommercialTerms]||'Non renseigné'}</dd></div>)}</dl>}</section>;
}
