import {operationalStatusEntry} from '../business/taxonomies.ts';
import {getP6AnalyticsCopy} from './analyticsCopy.ts';

export type ChartPaletteDomain='priority'|'status'|'conformity'|'effectiveness'|'risk'|'category';
/** Status plots use the same governed semantics as record badges, not a hash of a translated label. */
export function p6ChartStatusPresentation(value:unknown){
 const entry=operationalStatusEntry(value);
 const colors={success:'#059669',warning:'#d97706',danger:'#e11d48',info:'#0284c7',neutral:'#64748b'} as const;
 if(!entry?.label||!Object.hasOwn(colors,entry.tone))return {label:value==null||value===''?'Non renseigné':'Valeur historique à requalifier',tone:'neutral' as const,color:colors.neutral};
 return {...entry,color:colors[entry.tone]};
}
const categoryColors=['#4f46e5','#0284c7','#059669','#d97706','#db2777','#7c3aed','#0891b2','#c2410c'];
/** Stable identities, not the position of a category in a sorted dataset. */
export function p6ChartCategoryColor(domain:ChartPaletteDomain,key:string){
 const normalized=key.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 if(domain==='effectiveness'&&normalized==='compliant')return '#0284c7';
 const semantic:Record<string,string>={
  low:'#0284c7',normal:'#eab308',medium:'#eab308',high:'#ea580c',critical:'#e11d48',
  open:'#0284c7',todo:'#0284c7',planned:'#38bdf8',active:'#059669',in_progress:'#d97706',pending:'#eab308',review:'#d97706',on_hold:'#a16207',blocked:'#e11d48',
  done:'#059669',completed:'#059669',approved:'#059669',validated:'#059669',accepted:'#059669',won:'#059669',closed:'#64748b',archived:'#64748b',cancelled:'#64748b',
  compliant:'#059669',partially_compliant:'#d97706',non_compliant:'#e11d48',effective:'#059669',ineffective:'#e11d48',not_applicable:'#94a3b8',unassessed:'#64748b',
 };
 if(domain!=='category')return Object.hasOwn(semantic,normalized)?semantic[normalized]:'#64748b';
 const canonical:Record<string,number>={audit:0,customer:1,finance:2,gate:3,nonconformity:4,non_conformity:4,project:5,risk:7};
 const index=Object.hasOwn(canonical,normalized)?canonical[normalized]:[...normalized].reduce((hash,char)=>(hash*31+char.charCodeAt(0))>>>0,0)%categoryColors.length;
 return categoryColors[index];
}
export function p6ChartExactValue(value:unknown,unit?:string,language='FR'){
 if(typeof value!=='number'||!Number.isFinite(value))return typeof value==='string'&&value.trim()?value:getP6AnalyticsCopy(language).missing;
 const locale=language==='EN'?'en-GB':'fr-FR';
 const symbol=unit?.trim();
 if(symbol==='€')return new Intl.NumberFormat(locale,{style:'currency',currency:'EUR',minimumFractionDigits:0,maximumFractionDigits:20}).format(value);
 return `${new Intl.NumberFormat(locale,{maximumFractionDigits:20}).format(value)}${symbol?` ${symbol}`:''}`;
}
/** Preserve a measured zero; unavailable or invalid metrics are not zero observations. */
export function p6ChartMetric(value:unknown):number|null{
 return typeof value==='number'&&Number.isFinite(value)?value:null;
}
export function p6DonutPresentation(data:ReadonlyArray<Record<string,unknown>>,nameKey:string,valueKey:string,language='FR'){
 const complete=data.every(row=>typeof row[valueKey]==='number'&&Number.isFinite(row[valueKey])&&Number(row[valueKey])>=0);
 const total=complete&&data.length?data.reduce((sum,row)=>sum+Number(row[valueKey]),0):null;
 return {total,complete,items:data.map(row=>{
  const name=String(row[nameKey]??getP6AnalyticsCopy(language).missing),value=typeof row[valueKey]==='number'&&Number.isFinite(row[valueKey])?Number(row[valueKey]):null;
  return {name,value,color:typeof row.color==='string'?row.color:p6ChartCategoryColor('category',name),percentage:total!==null&&total>0&&value!==null?value/total*100:null};
 })};
}
/** An incomplete radar must not draw an absent measurement as a zero vertex. */
export function p6RadarComplete(data:ReadonlyArray<Record<string,unknown>>,keys:ReadonlyArray<string>){
 return data.length>0&&keys.length>0&&data.every(row=>keys.every(key=>typeof row[key]==='number'&&Number.isFinite(row[key])));
}
