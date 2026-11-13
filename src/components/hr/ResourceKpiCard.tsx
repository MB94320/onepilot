'use client';
import type {ComponentType,ReactNode} from 'react';
import {P6KpiCard} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import type {KpiMeaning} from '@/lib/p6-ui/kpiSemantics';
/** The caller supplies a semantic meaning, independent from translated labels
 * and card position. Unknown and zero-count states never imply green success. */
export function ResourceKpiCard({label,value,description,icon,formula,meaning='volume',available=true}:{label:string;value:ReactNode;description:string;icon:ComponentType<{className?:string;strokeWidth?:number}>;accent?:string;formula?:string;meaning?:KpiMeaning;available?:boolean}){
 const english=useP6SelectorLanguage()==='EN';
 const display=value===null||value===undefined||typeof value==='number'&&!Number.isFinite(value)?(english?'Measure unavailable':'Mesure non disponible'):typeof value==='string'?value.replace(/Non renseigné h/g,'Non renseigné'):value;
 const semantic=!available||value===null||value===undefined||typeof value==='number'&&!Number.isFinite(value)?'unknown':value===0&&['completed','critical','overdue','missing','review','in_progress'].includes(meaning)?'volume':meaning;
 return <P6KpiCard label={label} value={display} description={description+(formula?` ${english?'Calculation':'Calcul'} · ${formula}`:'')} icon={icon} meaning={semantic}/>;
}
