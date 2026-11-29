import {qualityReferenceEntry,qualityReferenceLabel,type QualityReference} from '../business/taxonomies.ts';
import {p6ChartCategoryColor,type ChartPaletteDomain} from '../p6-ui/chartPresentation.ts';

/** Presentation only: governed aliases share a label, never alter stored values. */
export function actionFilterMatches(reference:QualityReference,actual:unknown,selected:string){
 if(selected==='all')return true;
 const left=qualityReferenceEntry(reference,actual),right=qualityReferenceEntry(reference,selected);
 return left&&right?left.label===right.label:String(actual??'')===selected;
}

/** The chart, tooltip and export consume exactly the same labelled counts. */
export function actionDistribution(rows:ReadonlyArray<Record<string,unknown>>,reference:QualityReference,keys:ReadonlyArray<string>,displayLabel?:(raw:unknown)=>string){
 const counts=new Map<string,{name:string;value:number;tone:string;color:string}>();
 for(const row of rows){
  const raw=keys.map(key=>row[key]).find(value=>typeof value==='string'&&value.trim());
  const name=qualityReferenceLabel(reference,raw),tone=qualityReferenceEntry(reference,raw)?.tone??'neutral';
  const current=counts.get(name);
  const domain:ChartPaletteDomain=reference==='action_origin'?'category':reference==='action_priority'?'priority':reference==='effectiveness'?'effectiveness':'status';
  if(current)current.value+=1;else counts.set(name,{name:displayLabel?.(raw)??name,value:1,tone,color:p6ChartCategoryColor(domain,String(raw??''))});
 }
 return [...counts.values()].sort((a,b)=>b.value-a.value);
}
