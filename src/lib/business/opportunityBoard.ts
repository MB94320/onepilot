import {commercialStageKey,commercialStageLabel} from './commerceMetrics.ts';
export type OpportunityBoardRow={id:string;stage?:string;status:string};
const stages=['discovery','qualification','proposal','negotiation','won','lost'] as const;
/** A view of the same canonical rows, never a parallel pipeline or inferred transition. */
export function opportunityColumns<T extends OpportunityBoardRow>(rows:readonly T[]){
 const known=stages.map(key=>({key,label:commercialStageLabel(key),rows:rows.filter(row=>commercialStageKey(row.stage??'')===key)}));
 const unknown=rows.filter(row=>!stages.some(key=>key===commercialStageKey(row.stage??'')));
 return unknown.length?[...known,{key:'unknown',label:'Étape à qualifier',rows:unknown}]:known;
}
