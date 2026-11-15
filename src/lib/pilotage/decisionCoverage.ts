import type { ExecutiveFinanceCoverage } from './executiveDashboard.ts';
type DecisionCoverageRow={
 marginState:ExecutiveFinanceCoverage;billingState:ExecutiveFinanceCoverage;receivableState:ExecutiveFinanceCoverage;
 reconciliationState:ExecutiveFinanceCoverage;
 budgetState?:ExecutiveFinanceCoverage;
 promiseState?:ExecutiveFinanceCoverage;
};

export const pilotageDecisionCoverageStates=['measured','empty','partial','unavailable'] as const;
type DecisionCoverageState=typeof pilotageDecisionCoverageStates[number];

export function pilotageProjectDecisionCoverage(row:DecisionCoverageRow):DecisionCoverageState{
 const states=[row.marginState,row.billingState,row.receivableState,row.reconciliationState,row.budgetState,row.promiseState];
 if(states.some(state=>state==='unavailable'||state==='denied'))return 'unavailable';
 if(states.some(state=>state==='partial'))return 'partial';
 if(states.every(state=>state===undefined||state==='empty'))return 'empty';
 return 'measured';
}

/** Classify every visible project once from the canonical Finance read states. */
export function pilotageDecisionCoverage(rows:readonly DecisionCoverageRow[]){
 const counts:Record<DecisionCoverageState,number>={measured:0,empty:0,partial:0,unavailable:0};
 for(const row of rows)counts[pilotageProjectDecisionCoverage(row)]++;
 return {total:rows.length,...counts};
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
