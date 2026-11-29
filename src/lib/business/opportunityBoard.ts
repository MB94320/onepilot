import {commercialOutcome,commercialStageKey,commercialStageLabel,openOpportunityStages} from './commerceMetrics.ts';

export type OpportunityBoardRow={id:string;stage?:string;status:string;outcome?:string|null;commercial_outcome?:string|null};
const stages=[...openOpportunityStages,'won','lost','abandoned'] as const;

function boardKey(row:OpportunityBoardRow) {
 const outcome=commercialOutcome(row);
 return outcome==='won'||outcome==='lost'||outcome==='abandoned' ? outcome : commercialStageKey(row.stage??'');
}

/** Classify a decided opportunity by its outcome while retaining its source stage. */
export function opportunityColumns<T extends OpportunityBoardRow>(rows:readonly T[]){
 const buckets=new Map<string,T[]>();
 for(const row of rows){
  const stage=boardKey(row);
  const key=stages.some(known=>known===stage)?stage:'unknown';
  const bucket=buckets.get(key)??[];
  bucket.push(row);
  buckets.set(key,bucket);
 }
 const known=stages.map(key=>({key,label:key==='abandoned'?'Abandonnée':commercialStageLabel(key),rows:buckets.get(key)??[]}));
 const unknown=buckets.get('unknown')??[];
 return unknown.length?[...known,{key:'unknown',label:'Étape à qualifier',rows:unknown}]:known;
}
