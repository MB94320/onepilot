/** Reporting boundaries only; working days always come from the Resource engine.
 * ISO weeks start on Monday, which never implies a Monday–Friday working week.
 * Dates are plain Gregorian dates: DST cannot add/remove a reporting day. */
export const resourcePeriodModes=['legacy','week','month','quarter','semester','year','rolling3','rolling6','rolling12','custom'] as const;
export type ResourcePeriodMode=typeof resourcePeriodModes[number];
export type ResourcePeriodScale='day'|'week'|'month'|'quarter'|'year';
const dayMs=86_400_000;
function parse(value:string){const date=new Date(value+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?date:null;}
const iso=(date:Date)=>date.toISOString().slice(0,10);
const move=(date:Date,days:number)=>new Date(date.getTime()+days*dayMs);
const month=(date:Date,delta=0)=>new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+delta,1));
const week=(date:Date)=>move(date,-((date.getUTCDay()+6)%7));
const year=(date:Date)=>new Date(Date.UTC(date.getUTCFullYear(),0,1));
export function resourceAnalysisPeriod(options:{mode:Exclude<ResourcePeriodMode,'legacy'>;today:string;offset:number;scale:ResourcePeriodScale;from?:string;to?:string}){
 const today=parse(options.today),offset=options.offset;
 const unavailable=(error:string)=>({from:'',to:'',buckets:[] as {from:string;to:string}[],error});
 if(!today||!Number.isInteger(offset)||Math.abs(offset)>52)return unavailable('Période invalide.');
 let start:Date,end:Date;
 if(options.mode==='custom'){
  const first=parse(options.from??''),last=parse(options.to??'');
  if(!first||!last||first>last)return unavailable('Renseignez une date de début et une date de fin valides.');
  const span=(last.getTime()-first.getTime())/dayMs+1;
  if(span>1096)return unavailable('La période personnalisée est limitée à trois ans.');
  start=move(first,offset*span);end=move(last,offset*span);
 }else if(options.mode==='week'){start=move(week(today),offset*7);end=move(start,6);}
 else if(options.mode.startsWith('rolling')){
  const count=Number(options.mode.slice(7));
  if(![3,6,12].includes(count))return unavailable('Période invalide.');
  // Complete month boundaries, explicitly including the current calendar month.
  end=move(month(today,offset+1),-1);start=month(today,offset-count+1);
 }else{
  const count=options.mode==='month'?1:options.mode==='quarter'?3:options.mode==='semester'?6:12;
  start=new Date(Date.UTC(today.getUTCFullYear(),Math.floor(today.getUTCMonth()/count)*count+offset*count,1));
  end=move(month(start,count),-1);
 }
 if(options.scale==='day'&&(end.getTime()-start.getTime())/dayMs>=366)return unavailable('Pour plus d’un an, choisissez une maille semaine, mois ou année.');
 const buckets:{from:string;to:string}[]=[];
 for(let cursor=start;cursor<=end;){
  const next=options.scale==='day'?move(cursor,1):options.scale==='week'?move(week(cursor),7):options.scale==='month'?month(cursor,1):options.scale==='quarter'?new Date(Date.UTC(cursor.getUTCFullYear(),Math.floor(cursor.getUTCMonth()/3)*3+3,1)):new Date(Date.UTC(year(cursor).getUTCFullYear()+1,0,1));
  const last=move(next,-1);buckets.push({from:iso(cursor),to:iso(last>end?end:last)});cursor=next;
 }
 return {from:iso(start),to:iso(end),buckets,error:null};
}
/** Use the exact visible bucket as the daily planning window. */
export function resourceDayDrilldown(from:string,to:string){
 const period=resourceAnalysisPeriod({mode:'custom',today:from,offset:0,scale:'day',from,to});
 return period.error?null:{from:period.from,to:period.to};
}
/** A zoom keeps the enclosing source window, including calendar exceptions
 * used to prorate assignments that cross the selected daily segment. */
export function resourceDayDrilldownSourceWindow(view:{from:string;to:string},source:{from:string;to:string}){
 const parent=resourceAnalysisPeriod({mode:'custom',today:source.from,offset:0,scale:'week',from:source.from,to:source.to});
 if(parent.error||!resourceDayDrilldown(view.from,view.to)||parent.from>view.from||parent.to<view.to)return null;
 return {from:parent.from,to:parent.to};
}
/** Move explicit custom bounds as well as the plotted window. Keeping stale
 * base dates in the form while offsetting the chart misstates its period. */
export function resourceMoveCustomPeriod(from:string,to:string,today:string,direction:-1|0|1){
 const base=resourceAnalysisPeriod({mode:'custom',from,to,today,offset:direction,scale:'week'});
 if(base.error||direction!==0)return base;
 const first=parse(from)!,last=parse(to)!,end=parse(today)!;
 return resourceAnalysisPeriod({mode:'custom',from:iso(move(end,-(last.getTime()-first.getTime())/dayMs)),to:today,today,offset:0,scale:'week'});
}
