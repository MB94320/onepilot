import type {CommercialTerms} from './orders.ts';

export function orderDraftHasReferenceData(lines:readonly unknown[],scope:string,terms:CommercialTerms,hasInvalidInput:boolean){
 return lines.length>0||Boolean(scope.trim())||Object.values(terms).some(Boolean)||hasInvalidInput;
}

export async function confirmOrderDraftReplacement(
 pending:{current:boolean},hasReferenceData:boolean,confirm:()=>Promise<boolean>,replace:()=>void,
){
 if(pending.current)return;
 pending.current=true;
 try{
  if(!hasReferenceData||await confirm())replace();
 }finally{
  pending.current=false;
 }
}
