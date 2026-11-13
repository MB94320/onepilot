export function pilotageSourceCountComplete(count: number|null|undefined, loaded: number): boolean {
 return typeof count==="number"&&Number.isInteger(count)&&count>=0&&count===loaded;
}

type SourceCoverage = {unavailableSources: readonly string[]; cappedSources: readonly string[]};
export type PilotageReadState = "unavailable" | "partial" | "complete";

export function pilotageSourceState(sources: SourceCoverage | null | undefined, required: readonly string[]): PilotageReadState {
 if (!sources || required.some(source => sources.unavailableSources.includes(source))) return "unavailable";
 return required.some(source => sources.cappedSources.includes(source)) ? "partial" : "complete";
}

export function pilotageSourceMetric<Value>(state: PilotageReadState, calculate: () => Value): Value | null {
 return state === "complete" ? calculate() : null;
}

export function pilotageAlertCoverage(sources: SourceCoverage | null | undefined, required:readonly string[]){
 const missing=required.filter(source=>!sources||sources.unavailableSources.includes(source)||sources.cappedSources.includes(source));
 return {complete:missing.length===0,missing};
}
import {financePeriodCostReconciliation, type FinancePeriod} from "../business/financePeriods.ts";


/** A missing total invalidates consolidation even when detail is available. */
export function pilotageFinanceCostCoverage(state:PilotageReadState,rows:readonly FinancePeriod[]){
 let authoritative=0,reconciled=0,variance=0,incomplete=0;
 for(const row of rows){
  const cost=financePeriodCostReconciliation(row);
  if(cost.total===null){
   incomplete++;
   continue;
  }
  authoritative++;
  if(cost.variance===0)reconciled++;
  else if(cost.variance!==null)variance++;
 }
 return {state:state==='complete'&&incomplete>0?'partial':state,authoritative,reconciled,variance,incomplete} as const;
}
