import {p6MeasuredNumber as measuredNumber} from '../p6-ui/formatters.ts';
export {measuredNumber};
/** Database defaults are not assessments. Only an identified dated snapshot may declare health. */
export function assessedHealthStatus(snapshot: Record<string,unknown>|undefined): string {
  return snapshot?.snapshot_date&&['green','amber','red'].includes(String(snapshot.health_status))?String(snapshot.health_status):'unassessed';
}
/** The historical DB default (60) is not a dated reporting assessment. */
export function assessedReportingReliability(project:Record<string,unknown>):number|null {
 const value=measuredNumber(project.reporting_reliability_percent);
 return project.last_reporting_at&&value!==null&&value>=0&&value<=100?value:null;
}
/** Read-only presentation of measured scores. Missing evidence is never 60/100 or healthy. */
export function measuredIndex(value: unknown, denominator: unknown): number | null {
  const index = measuredNumber(value), base = measuredNumber(denominator);
  return index !== null && base !== null && base > 0 && index >= 0 ? index : null;
}
/** A stored EVM variance is not evidence of performance without its measured bases. */
export function measuredVariance(value: unknown, reference: unknown, earned: unknown): number | null {
  const base = measuredNumber(reference), actualEarned = measuredNumber(earned);
  return base !== null && base > 0 && actualEarned !== null && actualEarned >= 0
    ? measuredNumber(value) : null;
}
/** Forecast variances require explicit bases; zero remains a valid measured amount. */
export function forecastCostProjection(project:Record<string,unknown>) {
  const bac=measuredNumber(project.bac??project.baseline_budget??project.ordered_budget);
  const eac=measuredNumber(project.eac);
  const ac=measuredNumber(project.actual_cost_total??project.consumed_budget);
  return {bac,eac,ac,etc:eac!==null&&ac!==null?eac-ac:null,vac:bac!==null&&eac!==null?bac-eac:null};
}
export const healthAssessmentFields = [
  ['schedule_score','Planning'],['cost_score','Coûts'],['scope_score','Périmètre'],
  ['quality_score','Qualité'],['resource_score','Ressources'],['risk_score','Risques'],
] as const;
/** An assessment must be explicitly entered; absent axes are not perfect scores. */
export function healthAssessmentScores(values:Record<string,unknown>) {
  const scores:Record<string,number>={};
  for(const [key] of healthAssessmentFields) {
    const value=measuredNumber(values[key]);
    if(value===null||value<0||value>100)throw Error('Renseignez chaque score entre 0 et 100 ; aucun score n’est présumé.');
    scores[key]=value;
  }
  return scores;
}
export function projectHealthProjection(project: Record<string, unknown>) {
  const score = (value: unknown) => {const number=measuredNumber(value);return number!==null&&number>=0&&number<=100?number:null;};
  const spi=measuredIndex(project.spi,project.pv??project.planned_value),cpi=measuredIndex(project.cpi,project.ac??project.actual_cost);
  const schedule=spi===null?score(project.schedule_score):Math.min(100,spi*100);
  const resources=score(project.resource_score);
  const budget=cpi===null?score(project.cost_score):Math.min(100,cpi*100);
  // A count of no critical risks does not establish that residuals have been evaluated.
  const risks=score(project.risk_score),quality=score(project.quality_score);
  const satisfactionValue=measuredNumber(project.satisfaction_score);
  const satisfaction=satisfactionValue!==null&&satisfactionValue>=0&&satisfactionValue<=5?satisfactionValue*20:null;
  const axes=[schedule,resources,budget,risks,quality,satisfaction];
  const overall=axes.every((value):value is number=>value!==null)?Math.round(axes.reduce((sum,value)=>sum+value,0)/axes.length):null;
  return {schedule,resources,budget,risks,quality,satisfaction,overall};
}
