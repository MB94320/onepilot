import {commercialStageKey,commercialStageLabel} from './commerceMetrics.ts';

// Existing pipeline keys only. No new stage, gate, owner master or permission.
export const opportunityStageOptions = ['discovery','qualification','proposal','negotiation'].map(value=>({value,label:commercialStageLabel(value)}));
export const opportunityStatusOptions = [{value:'ACTIVE',label:'Actif'},{value:'PENDING',label:'En attente'},{value:'SUSPENDED',label:'Suspendu'}];
export function opportunityEditableStage(stage:string){return commercialStageKey(stage);}
export function opportunityWorkflowPatch(stage:string,status:string,backendV2:boolean){
 if(!backendV2)return {};
 // Preserve an unknown/terminal legacy value rather than coercing it to a default.
 return {...(opportunityStageOptions.some(option=>option.value===stage)?{stage}:{}),
 ...(opportunityStatusOptions.some(option=>option.value===status)?{status}:{})};
}
export type OpportunityHistoryEvent={id:string;opportunity_id:string;actor_id:string|null;occurred_at:string;action_key:string;reason:string|null;before_stage:string|null;after_stage:string|null;before_status:string|null;after_status:string|null};
