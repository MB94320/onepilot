import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {resolveP6Country} from '../p6-ui/worldGeography.ts';

export type CommercialOpportunityMetric={id:string;title:string;stage:string;commercial_outcome?:string|null;status:string;third_party_id:string|null;estimated_revenue:number|string|null;estimated_cost?:number|string|null;currency?:string;probability_percent:number|null;target_date:string|null;created_at:string};
export type CommercialOrganizationMetric={id:string;legal_name:string;roles:string[];address:Record<string,unknown>|null;status:string};
// Canonical LOT1 fixtures use French stages; new commands use registry English keys.
const stageAliases:Record<string,string>={découverte:'discovery',decouverte:'discovery',proposition:'proposal',négociation:'negotiation',negociation:'negotiation',gagné:'won',gagnée:'won',perdu:'lost',perdue:'lost'};
export function commercialStageKey(value:string){const key=value.trim().toLocaleLowerCase('fr');return stageAliases[key]??key;}
const stageLabels:Record<string,string>={discovery:'Découverte',qualification:'Qualification',proposal:'Proposition',negotiation:'Négociation',won:'Gagnée',lost:'Perdue'};
export function commercialStageLabel(value:string){return stageLabels[commercialStageKey(value)] ?? 'À qualifier';}
/** Explicit outcomes take precedence; legacy terminal stages are read-only compatibility, never remapped. */
export function commercialOutcome(row:{stage?:string;commercial_outcome?:string|null;outcome?:string|null}){return row.commercial_outcome??row.outcome??(['won','lost'].includes(commercialStageKey(row.stage??''))?commercialStageKey(row.stage??''):null);}
function nonnegativeCommerceMeasure(value:unknown){
 const number=p6MeasuredNumber(value);
 return number!==null&&number>=0?number:null;
}

export function commerceProbability(value:unknown){
 const number=nonnegativeCommerceMeasure(value);
 return number!==null&&number<=100?number:null;
}

export function commerceMetrics(opportunities:readonly CommercialOpportunityMetric[],organizations:readonly CommercialOrganizationMetric[],asOf=new Date().toISOString().slice(0,10)){
 const rows=opportunities.filter(row=>(row.currency??'EUR')==='EUR'&&!['archived','cancelled'].includes(row.status.toLowerCase())).map(row=>({...row,stage:commercialStageKey(row.stage)}));
 const open=rows.filter(row=>commercialOutcome(row)===null);
 const value=(row:CommercialOpportunityMetric)=>nonnegativeCommerceMeasure(row.estimated_revenue);
 const sums=new Map<string,{stage:string;volume:number;amount:number}>();
 for(const row of open){const item=sums.get(row.stage)??{stage:commercialStageLabel(row.stage),volume:0,amount:0};item.volume++;item.amount+=value(row)??0;sums.set(row.stage,item);}
 const months=new Map<string,{month:string;gross:number;weighted:number;volume:number}>();
 for(const row of open)if(row.target_date&&/^\d{4}-\d{2}-\d{2}$/.test(row.target_date)){const key=row.target_date.slice(0,7);const item=months.get(key)??{month:key,gross:0,weighted:0,volume:0};item.volume++;item.gross+=value(row)??0;const probability=commerceProbability(row.probability_percent);if(probability!==null)item.weighted+=(value(row)??0)*probability/100;months.set(key,item);}
 const names=new Map(organizations.map(row=>[row.id,row.legal_name]));
 const clients=new Map<string,{id:string;name:string;amount:number;count:number}>();
 for(const row of open){const id=row.third_party_id??'unassigned';const item=clients.get(id)??{id,name:row.third_party_id?names.get(row.third_party_id)??'Organisation indisponible':'Non rattachée',amount:0,count:0};item.amount+=value(row)??0;item.count++;clients.set(id,item);}
 const sorted=[...clients.values()].sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name,'fr'));
 const pipeline=open.reduce((sum,row)=>sum+(value(row)??0),0);let cumulative=0;
 const pareto=sorted.map(row=>{cumulative+=row.amount;return {...row,cumulativePercent:pipeline>0?cumulative/pipeline*100:null};});
 const won=rows.filter(row=>commercialOutcome(row)==='won').length,lost=rows.filter(row=>commercialOutcome(row)==='lost').length;
 const trend=new Map<string,{month:string;volume:number;amount:number|null;measured:number}>();
 for(const row of rows)if(/^\d{4}-\d{2}-\d{2}/.test(row.created_at)){const month=row.created_at.slice(0,7),item=trend.get(month)??{month,volume:0,amount:null,measured:0};const amount=value(row);item.volume++;if(amount!==null){item.amount=(item.amount??0)+amount;item.measured++;}trend.set(month,item);}
 const locations=new Map(organizations.map(row=>[row.id,row]));
 const locatedOpportunities:{id:string;title:string;country:string;region:string;amount:number|null;organization:{id:string;name:string}}[]=[];
 const geography=new Map<string,{id:string;country:string;region:string;count:number;amount:number|null;knownAmount?:number}>();let unlocated=0;
 for(const row of open){
  const organization=row.third_party_id?locations.get(row.third_party_id):null;
  if(!organization){unlocated++;continue;}
  const address=organization.address;
  const countryCode=typeof address?.country_code==='string'?address.country_code:null;
  const countryName=typeof address?.country==='string'?address.country:null;
  const country=(resolveP6Country(countryCode)??resolveP6Country(countryName))?.alpha2;
  if(!country){unlocated++;continue;}
  const region=typeof address?.region==='string'?address.region.trim():'';
  const id=country+'|'+region;
  const item=geography.get(id)??{id,country,region:region||'Région non renseignée',count:0,amount:0};
  const revenue=value(row);
  locatedOpportunities.push({id:row.id,title:row.title,country,region,amount:revenue,organization:{id:organization.id,name:organization.legal_name}});
  const previous=item.count>0?item.amount??item.knownAmount:undefined;
  item.count++;
  item.amount=item.amount===null||revenue===null?null:item.amount+revenue;
  if(item.amount===null&&(previous!==undefined||revenue!==null))item.knownAmount=(previous??0)+(revenue??0);
  geography.set(id,item);
 }
 const margins=rows.flatMap(row=>{const sale=value(row),cost=nonnegativeCommerceMeasure(row.estimated_cost);return sale!==null&&sale>0&&cost!==null&&Number.isFinite(cost)&&cost>=0?[{id:row.id,title:row.title,stage:commercialStageLabel(row.stage),sale,cost,margin:sale-cost,marginPercent:(sale-cost)/sale*100}]:[];});
 const closedAmounts=[{stage:'Gagnées',volume:won,amount:rows.filter(r=>commercialOutcome(r)==='won').reduce((sum,r)=>sum+(value(r)??0),0)},{stage:'Perdues',volume:lost,amount:rows.filter(r=>commercialOutcome(r)==='lost').reduce((sum,r)=>sum+(value(r)??0),0)}];
 const orderedStages=['discovery','qualification','proposal','negotiation'];
 const distribution=[...sums.entries()].sort((a,b)=>{const rank=(s:string)=>orderedStages.includes(s)?orderedStages.indexOf(s):orderedStages.length;return rank(a[0])-rank(b[0]);}).map(([,r])=>r);
 const overdue=open.filter(r=>r.target_date&&r.target_date<asOf).map(r=>({id:r.id,title:r.title,date:r.target_date!}));
 return {openCount:open.length,pipeline,weighted:open.reduce((sum,row)=>sum+(value(row)??0)*(commerceProbability(row.probability_percent)??0)/100,0),winRate:won+lost?won/(won+lost)*100:null,conversionRate:rows.length?won/rows.length*100:null,totalCount:rows.length,won,lost,closedAmounts,stages:distribution,trend:[...trend.values()].sort((a,b)=>a.month.localeCompare(b.month)),geography:[...geography.values()].sort((a,b)=>(b.amount??-1)-(a.amount??-1)),unlocated,locatedOpportunities,margins,overdue,forecast:[...months.values()].sort((a,b)=>a.month.localeCompare(b.month)),pareto,alerts:{missingDate:open.filter(row=>!row.target_date).length,missingClient:open.filter(row=>!row.third_party_id||!names.has(row.third_party_id)).length,missingRevenue:open.filter(row=>value(row)===null).length,missingProbability:open.filter(row=>commerceProbability(row.probability_percent)===null).length}};
}
