"use client";
import {createContext,useContext,useState,type ReactNode} from 'react';
import {formatConvertedMoney,moneyStatusLabel,type MoneyValuationContext,type ConvertedMoney} from '@/lib/business/money';
import {valueTimeScope} from '@/lib/hr/resourceTimeValuation';
import type {ResourceTimeMoneyKind} from '@/lib/hr/resourceMoney';
import {P6Drawer,P6Button,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {ResourceDataTable} from './ResourceDataTable';
import {formatP6Date} from '@/lib/p6-ui/formatters';
const rubricLabels:Record<string,string>={avv:'Avant-vente',management:'Management',production:'Production',rework:'Reprise',training:'Formation',intercontract:'Intercontrat',purchase:'Achat',expense:'Frais'};
export type TimeMoneyContext=MoneyValuationContext&{source_currency_filter?:string|null};
const Context=createContext<TimeMoneyContext|null>(null);
export function TimeMoneyProvider({value,children}:{value:TimeMoneyContext;children:ReactNode}){return <Context.Provider value={value}>{children}</Context.Provider>;}
export function useTimeMoney(){const context=useContext(Context);if(!context)throw Error('TIME_MONEY_CONTEXT_REQUIRED');return context;}
export function timeMoneyNumeric(value:string|null){if(value===null)return null;const number=Number(value);return Number.isFinite(number)&&Math.abs(number)<=Number.MAX_SAFE_INTEGER/100?number:null;}
export function TimeMoneyValue({entries,kind='total'}:{entries:readonly Record<string,unknown>[];kind?:ResourceTimeMoneyKind}){
 const context=useTimeMoney(),report=valueTimeScope(entries,context,kind);const [open,setOpen]=useState(false);
 const label=formatConvertedMoney(report),reason=report.status==='REPORTING_NOT_CONFIGURED'?'Devise de reporting non configurée':report.status==='PARTIAL'?'Consolidation incomplète : '+report.converted_count+'/'+report.total_count+' montants valorisés':report.missing_count+' montant(s) incomplet(s)';
 return <><button type="button" className="inline-flex min-h-8 max-w-full items-center justify-end gap-1 rounded px-1 text-right text-xs tabular-nums underline decoration-dotted underline-offset-4 focus-visible:outline-2 focus-visible:outline-indigo-500" title={reason} aria-label={'Détail du coût valorisé : '+reason} onClick={event=>{event.stopPropagation();setOpen(true);}}>{label}{report.missing_count>0&&<span className="text-amber-700 dark:text-amber-300" aria-label={report.missing_count+' montants incomplets'}>· {report.missing_count}</span>}</button>{open&&<TimeCostDetail lines={report.lines} onClose={()=>setOpen(false)}/>}</>;
}
export function TimeCostDetail({lines,onClose}:{lines:ConvertedMoney[];onClose:()=>void}){
 const rows=lines.map(line=>({...line,status:moneyStatusLabel[line.conversion_status],coverage_percent:line.coverage*100}));
 return <P6Drawer title="Détail de valorisation" onClose={onClose} size="xl" expandable><ResourceDataTable label="Traçabilité des montants" rows={rows} contextKey="rh-time-cost-trace" minWidthClassName="min-w-[1600px]" columns={[
 {key:'source',label:'Source',value:r=>r.label??r.id,badge:false},{key:'source-reference',label:'Référence source',value:r=>r.id,badge:false,secondary:true},
 {key:'component',label:'Rubrique',value:r=>(rubricLabels[r.component??'']??r.component??'—')},
 {key:'date',label:'Période',value:r=>r.applicable_date,render:r=>formatP6Date(r.applicable_date),filter:{kind:'date'}},
 {key:'source-amount',label:'Montant source',value:r=>timeMoneyNumeric(r.amount_decimal)??r.amount_decimal,filter:{kind:'number'},cellClassName:'text-right tabular-nums',badge:false},
 {key:'source-currency',label:'Devise source',value:r=>r.currency_code},
 {key:'target-amount',label:'Montant valorisé',value:r=>timeMoneyNumeric(r.target_amount)??r.target_amount,filter:{kind:'number'},cellClassName:'text-right tabular-nums',badge:false},
 {key:'target-currency',label:'Devise de reporting',value:r=>r.target_currency},
 {key:'rate',label:'Taux appliqué',value:r=>r.rate_used,badge:false},
 {key:'rate-date',label:'Date du taux',value:r=>r.rate_date,render:r=>r.rate_date?formatP6Date(r.rate_date):'—',filter:{kind:'date'}},
 {key:'rate-source',label:'Source du taux',value:r=>r.rate_source,badge:false},
 {key:'rate-reference',label:'Référence du taux',value:r=>r.rate_reference,badge:false},
 {key:'rate-version',label:'Version du taux',value:r=>r.rate_version,badge:false},
 {key:'policy',label:'Règle appliquée',value:r=>r.policy_reference,badge:false},
 {key:'status',label:'Statut de valorisation',value:r=>r.status,render:r=><P6SemanticBadge label={r.status} tone={r.coverage===1?'success':'warning'}/>},
 {key:'coverage',label:'Couverture (%)',value:r=>r.coverage_percent,filter:{kind:'number'},badge:false},
 ]}/><P6Button onClick={onClose}>Fermer</P6Button></P6Drawer>;
}
