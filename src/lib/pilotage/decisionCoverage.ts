import type { ExecutiveFinanceCoverage } from './executiveDashboard.ts';
type DecisionCoverageRow={
 marginState:ExecutiveFinanceCoverage;billingState:ExecutiveFinanceCoverage;receivableState:ExecutiveFinanceCoverage;
 reconciliationState:ExecutiveFinanceCoverage;
 budgetState?:ExecutiveFinanceCoverage;
 promiseState?:ExecutiveFinanceCoverage;
};

/** Classify every visible project once from the canonical Finance read states. */
export function pilotageDecisionCoverage(rows:readonly DecisionCoverageRow[]){
 let measured=0,empty=0,partial=0,unavailable=0;
 for(const row of rows){
  const states=[row.marginState,row.billingState,row.receivableState,row.reconciliationState,
   ...(row.budgetState?[row.budgetState]:[]),...(row.promiseState?[row.promiseState]:[])];
  if(states.some(state=>state==='unavailable'||state==='denied'))unavailable++;
  else if(states.some(state=>state==='partial'))partial++;
  else if(states.every(state=>state==='empty'))empty++;
  else measured++;
 }
 return {total:rows.length,measured,empty,partial,unavailable};
}

export type PilotageDecisionState='complete'|'empty'|'partial'|'unavailable';

/** A decision can be described as verified only when every visible project has
 * comparable Finance measures. An empty portfolio is neutral; a project without
 * a period is a coverage gap, not evidence that no action is required. */
export function pilotageDecisionState(
 portfolio:number|null,
 financeState:'complete'|'unavailable'|'denied',
 currencyGap:boolean,
 coverage:ReturnType<typeof pilotageDecisionCoverage>,
):PilotageDecisionState{
 if(portfolio===null||financeState!=='complete')return 'unavailable';
 if(portfolio===0)return 'empty';
 if(currencyGap||coverage.total!==portfolio||coverage.empty>0||coverage.partial>0||coverage.unavailable>0)return 'partial';
 return 'complete';
}
