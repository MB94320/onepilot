import type { ExecutiveFinanceCoverage } from './executiveDashboard.ts';
type DecisionCoverageRow={marginState:ExecutiveFinanceCoverage;receivableState:ExecutiveFinanceCoverage};

/** Classify every visible project once from the canonical Finance read states. */
export function pilotageDecisionCoverage(rows:readonly DecisionCoverageRow[]){
 let measured=0,empty=0,partial=0,unavailable=0;
 for(const row of rows){
  const states=[row.marginState,row.receivableState];
  if(states.some(state=>state==='unavailable'||state==='denied'))unavailable++;
  else if(states.some(state=>state==='partial'))partial++;
  else if(states.every(state=>state==='empty'))empty++;
  else measured++;
 }
 return {total:rows.length,measured,empty,partial,unavailable};
}
