import {p6DonutPresentation} from '../p6-ui/chartPresentation.ts';
type Config={type:string;nameKey:string;data:Record<string,string|number|null>[];series:{key:string;label:string;color:string;unit?:string}[];unit?:string};
/** Presentation only: bounded key values, never a new RH score or average of
 * percentages. Full source points remain available in the governed detail. */
export function resourceChartSummary(config:Config){
 if(config.type==='donut'){
  const model=p6DonutPresentation(config.data,config.nameKey,config.series[0]?.key??'');
  return {kind:'donut' as const,complete:model.complete,total:model.total,items:model.items.slice().sort((a,b)=>(b.value??-Infinity)-(a.value??-Infinity)).slice(0,6),omitted:Math.max(0,model.items.length-6)};
 }
 return {kind:'series' as const,points:config.data.length,items:config.series.map(series=>{
  const known=config.data.flatMap(row=>typeof row[series.key]==='number'&&Number.isFinite(row[series.key])?[{name:String(row[config.nameKey]??'Non renseigné'),value:row[series.key] as number}]:[]);
  const minimum=known.reduce<(typeof known)[number]|null>((best,item)=>!best||item.value<best.value?item:best,null),maximum=known.reduce<(typeof known)[number]|null>((best,item)=>!best||item.value>best.value?item:best,null);
  return {...series,known:known.length,missing:config.data.length-known.length,minimum,maximum,last:known.at(-1)??null};
 })};
}
