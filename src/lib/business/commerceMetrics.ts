import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {resolveP6Country} from '../p6-ui/worldGeography.ts';

export type CommercialOpportunityMetric={id:string;code?:string|null;title:string;stage:string;commercial_outcome?:string|null;outcome_recorded_at?:string|null;contact_id?:string|null;status:string;third_party_id:string|null;estimated_revenue:number|string|null;estimated_cost?:number|string|null;currency?:string;probability_percent:number|null;target_date:string|null;created_at:string};
export type CommercialContactLabel={id:string;external_organization_id:string;display_name:string};
export type CommercialOrganizationMetric={id:string;legal_name:string;roles:string[];address:Record<string,unknown>|null;status:string};
// Canonical LOT1 fixtures use French stages; new commands use registry English keys.
const stageAliases:Record<string,string>={découverte:'discovery',decouverte:'discovery',proposition:'proposal',négociation:'negotiation',negociation:'negotiation',gagné:'won',gagnée:'won',perdu:'lost',perdue:'lost',abandonné:'abandoned',abandonnée:'abandoned'};
export function commercialStageKey(value:string){const key=value.trim().toLocaleLowerCase('fr');return Object.hasOwn(stageAliases,key)?stageAliases[key]:key;}
const stageLabels:Record<string,string>={discovery:'Découverte',qualification:'Qualification',proposal:'Proposition',negotiation:'Négociation',won:'Gagnée',lost:'Perdue',abandoned:'Abandonnée'};
export const openOpportunityStages=['discovery','qualification','proposal','negotiation'] as const;
export function commercialStageLabel(value:string){const key=commercialStageKey(value);return Object.hasOwn(stageLabels,key)?stageLabels[key]:'À qualifier';}
/** Explicit outcomes take precedence; legacy terminal stages are read-only compatibility, never remapped. */
export function commercialOutcome(row:{stage?:string;commercial_outcome?:string|null;outcome?:string|null}){return row.commercial_outcome??row.outcome??(['won','lost','abandoned'].includes(commercialStageKey(row.stage??''))?commercialStageKey(row.stage??''):null);}
function nonnegativeCommerceMeasure(value:unknown){
 const number=p6MeasuredNumber(value);
 return number!==null&&number>=0?number:null;
}

export function commerceProbability(value:unknown){
 const number=nonnegativeCommerceMeasure(value);
 return number!==null&&number<=100?number:null;
}

export function commerceCoverageMeasure(value:number|null,incomplete:boolean) {
 return incomplete&&value===0?null:value;
}

export function commerceMetrics(opportunities:readonly CommercialOpportunityMetric[],organizations:readonly CommercialOrganizationMetric[],asOf=new Date().toISOString().slice(0,10)){
 const rows=opportunities.filter(row=>(row.currency??'EUR')==='EUR'&&!['archived','cancelled'].includes(row.status.toLowerCase())).map(row=>({...row,stage:commercialStageKey(row.stage)}));
 const open=rows.filter(row=>commercialOutcome(row)===null);
 const value=(row:CommercialOpportunityMetric)=>nonnegativeCommerceMeasure(row.estimated_revenue);
 const stageBucket=()=>({volume:0,gross:0,weighted:0,measured:0,weightedMeasured:0});
 const sums=new Map<string,ReturnType<typeof stageBucket>>(openOpportunityStages.map(stage=>[stage,stageBucket()]));
 for(const row of open){
  const key=sums.has(row.stage)?row.stage:'unknown';
  const item=sums.get(key)??stageBucket();
  const amount=value(row),probability=commerceProbability(row.probability_percent);
  item.volume++;
  if(amount!==null){
   item.gross+=amount;
   item.measured++;
   if(probability!==null){item.weighted+=amount*probability/100;item.weightedMeasured++;}
  }
  sums.set(key,item);
 }
 const months = new Map<string, ReturnType<typeof stageBucket>>();
 for (const row of open) {
  if (!row.target_date || !/^\d{4}-\d{2}-\d{2}$/.test(row.target_date)) continue;
  const month = row.target_date.slice(0, 7);
  const bucket = months.get(month) ?? stageBucket();
  const amount = value(row);
  const probability = commerceProbability(row.probability_percent);
  bucket.volume++;
  if (amount !== null) {
   bucket.gross += amount;
   bucket.measured++;
   if (probability !== null) {
    bucket.weighted += amount * probability / 100;
    bucket.weightedMeasured++;
   }
  }
  months.set(month, bucket);
 }
 const names=new Map(organizations.map(row=>[row.id,row.legal_name]));
 const clients=new Map<string,{id:string;name:string;amount:number;count:number}>();
 for(const row of open){const id=row.third_party_id??'unassigned';const item=clients.get(id)??{id,name:row.third_party_id?names.get(row.third_party_id)??'Organisation indisponible':'Non rattachée',amount:0,count:0};item.amount+=value(row)??0;item.count++;clients.set(id,item);}
 const sorted=[...clients.values()].sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name,'fr'));
 const buckets = [...sums.values()];
 const grossComplete = buckets.every(bucket => bucket.measured === bucket.volume);
 const pipeline = grossComplete ? buckets.reduce((total, bucket) => total + bucket.gross, 0) : null;
 const weighted = buckets.every(bucket => bucket.weightedMeasured === bucket.volume)
  ? buckets.reduce((total, bucket) => total + bucket.weighted, 0) : null;
 let cumulative=0;
 const pareto=sorted.map(row=>{cumulative+=row.amount;return {...row,cumulativePercent:pipeline!==null&&pipeline>0?cumulative/pipeline*100:null};});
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
 const abandoned=rows.filter(row=>commercialOutcome(row)==='abandoned');
 closedAmounts.push({stage:'Abandonnées',volume:abandoned.length,amount:abandoned.reduce((sum,row)=>sum+(value(row)??0),0)});
 const distribution=[...sums].map(([key,item])=>({
  key,stage:commercialStageLabel(key),volume:item.volume,
  amount:item.measured===item.volume?item.gross:null,
  weighted:item.weightedMeasured===item.volume?item.weighted:null,
 }));
 const decisionDates=rows.flatMap(row=>{
  if(!['won','lost','abandoned'].includes(commercialOutcome(row)??'')||!row.outcome_recorded_at)return [];
  const start=Date.parse(row.created_at),end=Date.parse(row.outcome_recorded_at);
  return Number.isFinite(start)&&Number.isFinite(end)&&end>=start?[(end-start)/86_400_000]:[];
 });
 const decisionDuration=decisionDates.length?{days:decisionDates.reduce((sum,value)=>sum+value,0)/decisionDates.length,count:decisionDates.length}:null;
 const overdue=open.filter(r=>r.target_date&&r.target_date<asOf).map(r=>({id:r.id,title:r.title,date:r.target_date!}));
 return {openCount:open.length,pipeline,weighted,winRate:won+lost?won/(won+lost)*100:null,conversionRate:rows.length?won/rows.length*100:null,totalCount:rows.length,won,lost,closedAmounts,decisionDuration,stages:distribution,trend:[...trend.values()].sort((a,b)=>a.month.localeCompare(b.month)),geography:[...geography.values()].sort((a,b)=>(b.amount??-1)-(a.amount??-1)),unlocated,locatedOpportunities,margins,overdue,forecast: [...months.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([month, bucket]) => ({
  month,
  gross: bucket.measured === bucket.volume ? bucket.gross : null,
  weighted: bucket.weightedMeasured === bucket.volume ? bucket.weighted : null,
 })),pareto,alerts:{missingDate:open.filter(row=>!row.target_date).length,missingClient:open.filter(row=>!row.third_party_id||!names.has(row.third_party_id)).length,missingRevenue:open.filter(row=>value(row)===null).length,missingProbability:open.filter(row=>commerceProbability(row.probability_percent)===null).length}};
}
