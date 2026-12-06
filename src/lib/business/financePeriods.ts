import {p6MeasuredNumber as asAmount} from '../p6-ui/formatters.ts';
import {financeCollectionClosureError,financeCollectionClosureReason} from '../finance/collectionClosure.ts';
import {dateDay} from './calendar.ts';

const amountFields = {
 production:'production_amount', actualCost:'actual_cost', purchases:'purchase_amount', expenses:'expense_amount', invoiced:'invoiced_amount', collected:'collected_amount',
 outflow:'cash_outflow_amount', unbilled:'unbilled_revenue_amount', pca:'pca_amount',
 forecastProduction:'forecast_production_amount', forecastInvoice:'forecast_invoice_amount', forecastToComplete:'forecast_to_complete',
} as const;

export type FinancePeriod = Partial<Record<(typeof amountFields)[keyof typeof amountFields], unknown>> & {
 period_start?: unknown;
 project_id?: unknown;
 outstanding_amount?: unknown;
 outstanding?: unknown;
 invoice_due_date?: unknown;
 invoice_reference?: unknown;
 collection_status?: unknown;
 comment?: unknown;
 dispute_reason?: unknown;
};

/** The period stores the total separately from the recorded breakdown. */
export function financePeriodActualCost(row: FinancePeriod) {
 return asAmount(row.actual_cost);
}

export function financePeriodCostReconciliation(row:FinancePeriod){
 const total=financePeriodActualCost(row),purchases=asAmount(row.purchase_amount),expenses=asAmount(row.expense_amount);
 const breakdown=sum([purchases,expenses]);
 return {total,breakdown,variance:difference(total,breakdown),source:total!==null?'canonical-total':'unavailable'} as const;
}

export function financePeriodCashOutflow(row:FinancePeriod){
 return asAmount(row.cash_outflow_amount);
}

/** ETC is stored explicitly; EAC is the canonical total cost plus that remainder. */
export function financePeriodForecast(row:FinancePeriod){
 const etc=asAmount(row.forecast_to_complete),actualCost=financePeriodActualCost(row);
 return {etc,eac:actualCost===null||etc===null?null:actualCost+etc};
}

/** Portfolio ETC/EAC uses one latest dated snapshot per project, never every historical period. */
export function financeLatestProjectPeriods<T extends FinancePeriod>(rows:readonly T[]){
 const latest=new Map<string,{date:string;row:T;count:number}>();
 let excludedPeriodCount=0;
 for(const row of rows){
  const projectId=typeof row.project_id==='string'?row.project_id.trim().toLowerCase():'';
  const date=financeDate(row.period_start);
  if(!projectId||date===null){excludedPeriodCount++;continue;}
  const previous=latest.get(projectId);
  if(!previous||date>previous.date)latest.set(projectId,{date,row,count:1});
  else if(date===previous.date)previous.count++;
 }
 const periods:T[]=[];
 for(const {row,count} of latest.values()){
  if(count===1)periods.push(row);
  else excludedPeriodCount+=count;
 }
 return {periods,excludedPeriodCount};
}

export function financeLatestPortfolioForecast(rows:readonly FinancePeriod[]){
 const {periods,excludedPeriodCount}=financeLatestProjectPeriods(rows);
 const forecasts=periods.map(financePeriodForecast);
 // An ambiguous latest snapshot or an unlinked period leaves portfolio coverage incomplete.
 return {
  etc:excludedPeriodCount?null:sum(forecasts.map(row=>row.etc)),
  eac:excludedPeriodCount?null:sum(forecasts.map(row=>row.eac)),
  projectCount:forecasts.length,incompleteProjectCount:forecasts.filter(row=>row.etc===null||row.eac===null).length,
  excludedPeriodCount,
 };
}

export function financePeriodEconomics(row: FinancePeriod) {
 const production=asAmount(row.production_amount);
 const costs=financePeriodActualCost(row);
 const margin=difference(production,costs);
 return {production,costs,margin,marginRate:production===null||production===0||margin===null?null:margin/production*100};
}

const difference = (a: number|null,b: number|null) => a === null || b === null ? null : a-b;
const sum = (values: readonly (number|null)[]) => values.length && values.every(value => value !== null)
 ? values.reduce<number>((total,value) => total+(value ?? 0),0)
 : null;

/** Cash sources are recorded to two decimals. Keep arithmetic in cents until display. */
function cashCents(value: number|null) {
 if (value === null) return null;
 const cents = Math.round(Math.abs(value) * 100) * (value < 0 ? -1 : 1);
 return Number.isSafeInteger(cents) ? cents : null;
}

function cashAmount(cents: number|null) {
 return cents !== null && Number.isSafeInteger(cents) ? cents / 100 : null;
}

export function financePeriodNetCash(row: FinancePeriod) {
 return cashAmount(difference(cashCents(asAmount(row.collected_amount)),cashCents(financePeriodCashOutflow(row))));
}

/** Detect the historical formula when a recorded total is also fully itemized. */
export function financeCashOutflowNeedsReconciliation(row: FinancePeriod) {
 const total = cashCents(financePeriodActualCost(row));
 const purchases = cashCents(asAmount(row.purchase_amount));
 const expenses = cashCents(asAmount(row.expense_amount));
 const outflow = cashCents(financePeriodCashOutflow(row));
 return total !== null && total > 0 && purchases !== null && expenses !== null &&
  purchases + expenses === total && outflow === total + purchases + expenses;
}

export function financeReceivable(row: FinancePeriod) {
 const dueDate = financeDate(row.invoice_due_date);
 const collectionStatus=typeof row.collection_status==='string'?row.collection_status.trim().toLowerCase():'';
 const terminal=collectionStatus==='collected'||collectionStatus==='written_off';
 const closureError=terminal?financeCollectionClosureError({
  status:collectionStatus,invoiceReference:row.invoice_reference,invoiced:row.invoiced_amount,
  collected:row.collected_amount,reason:financeCollectionClosureReason(row.comment,row.dispute_reason),
 }):null;
 const differenceFromAmounts = difference(asAmount(row.invoiced_amount),asAmount(row.collected_amount));
 if (terminal&&closureError===null) return {outstanding:0,dueDate,terminalAttested:true};
 if (terminal) return {
  outstanding:differenceFromAmounts===null?null:Math.max(0,differenceFromAmounts),dueDate,terminalAttested:false,
 };
 const balance = asAmount(row.outstanding_amount) ?? asAmount(row.outstanding);
 const outstanding = balance ?? (differenceFromAmounts === null ? null : Math.max(0,differenceFromAmounts));
 return {outstanding,dueDate};
}

export const financeReceivableAgeBands = ['current','1-30','31-60','61-90','91-plus','undated'] as const;
export type FinanceReceivableAgeBand = typeof financeReceivableAgeBands[number];

export type FinanceReceivableAgeSource = 'recorded' | 'derived' | 'unattested_closure' | 'attested_closure' | 'unavailable';

/** Expose the same evidence behind the ageing band, row, and export. */
export function financeReceivableAgeDetail(row:FinancePeriod, today:string): {
 band:FinanceReceivableAgeBand|null; overdueDays:number|null; balanceSource:FinanceReceivableAgeSource;
} {
 const {outstanding,dueDate,terminalAttested}=financeReceivable(row);
 const cents=cashCents(outstanding);
 if(cents===null||cents<0)return {band:null,overdueDays:null,balanceSource:'unavailable'};
 const recorded=asAmount(row.outstanding_amount)??asAmount(row.outstanding);
 const balanceSource=terminalAttested===true?'attested_closure':terminalAttested===false?'unattested_closure':recorded!==null?'recorded':'derived';
 if(cents===0)return {band:null,overdueDays:null,balanceSource};
 if(dueDate===null)return {band:'undated',overdueDays:null,balanceSource};
 const observation=financeDate(today);
 if(observation===null)return {band:null,overdueDays:null,balanceSource:'unavailable'};
 const days=dateDay(observation)-dateDay(dueDate);
 const band=days<=0?'current':days<=30?'1-30':days<=60?'31-60':days<=90?'61-90':'91-plus';
 return {band,overdueDays:Math.max(0,days),balanceSource};
}

/** Age is measured at the observation date, from the canonical remaining invoice balance. */
export function financeReceivableAge(row:FinancePeriod, today:string): FinanceReceivableAgeBand | null {
 return financeReceivableAgeDetail(row,today).band;
}

export function summarizeFinanceReceivableAge(rows:readonly FinancePeriod[], today:string) {
 const balances=new Map<FinanceReceivableAgeBand, number[]>();
 let unavailableCount=0;
 for (const row of rows) {
  const {outstanding}=financeReceivable(row);
  const cents=cashCents(outstanding);
  const evidence=financeReceivableAgeDetail(row,today);
  if (cents===null||evidence.balanceSource==='unavailable') { unavailableCount++; continue; }
  const {band}=evidence;
  if (band===null) continue;
  const values=balances.get(band)??[];
  values.push(cents);
  balances.set(band,values);
 }
 return {
  unavailableCount,
  bands:financeReceivableAgeBands.map(band=>{
   const values=balances.get(band)??[];
   return {band,count:values.length,amount:!values.length&&unavailableCount?null:cashAmount(values.reduce((total,value)=>total+value,0))};
  }),
 };
}

export type FinanceReceivableAlert = 'outstanding'|'overdue'|'undated';
export function financeReceivableAlert(value:string):FinanceReceivableAlert|null {
 return value==='outstanding'||value==='overdue'||value==='undated'?value:null;
}

type Receivable = {outstanding:number|null;dueDate:string|null;terminalAttested?:boolean};
type FinanceReceivableDueState = 'overdue'|'undated'|'due_today'|'not_due';
function receivableDueState(dueDate:Receivable['dueDate'],today:string):FinanceReceivableDueState {
 if(dueDate===null)return 'undated';
 if(dueDate<today)return 'overdue';
 return dueDate===today?'due_today':'not_due';
}

/** A collection workflow can be in dispute or follow-up regardless of its due date. */
export function financeReceivableStatus(row:Receivable,declared:unknown,today:string) {
 const dueState:FinanceReceivableDueState|'unknown_balance'|'no_balance'=row.outstanding===null?'unknown_balance'
  :row.outstanding<=0?'no_balance':receivableDueState(row.dueDate,today);
 const declaredWorkflow=declared==='reminded'||declared==='promise_received'||declared==='disputed'||
  declared==='collected'||declared==='written_off'?declared:null;
 const terminal=declaredWorkflow==='collected'||declaredWorkflow==='written_off';
 const workflow=terminal&&(dueState!=='no_balance'||row.terminalAttested===false)?null:declaredWorkflow;
 return {status:workflow??dueState,dueState};
}

function receivableDueScope(row:Receivable, alert:FinanceReceivableAlert, today:string) {
 return alert==='outstanding'||receivableDueState(row.dueDate,today)===alert;
}

export function financeReceivableAlertMatches(row:Receivable,alert:FinanceReceivableAlert,today:string) {
 return row.outstanding!==null&&row.outstanding>0&&receivableDueScope(row,alert,today);
}

function consolidate(rows: readonly FinancePeriod[], today: string) {
 const total = (measure:keyof typeof amountFields) => sum(rows.map(row => asAmount(row[amountFields[measure]])));
 const receivables = rows.map(financeReceivable);
 const outstanding = sum(receivables.map(row => row.outstanding));
 const overdue = sum(receivables.map(row => receivableDueScope(row,'overdue',today) ? row.outstanding : 0));
 const undated = sum(receivables.map(row => receivableDueScope(row,'undated',today) ? row.outstanding : 0));
 const costs=sum(rows.map(financePeriodActualCost));
 const collectedCents = sum(rows.map(row => cashCents(asAmount(row.collected_amount))));
 const outflowCents = sum(rows.map(row => cashCents(financePeriodCashOutflow(row))));
 const collected = cashAmount(collectedCents), outflow = cashAmount(outflowCents);
 const net = collected === null || outflow === null ? null : cashAmount(difference(collectedCents,outflowCents));
 return {totals:{production:total("production"),costs,invoiced:total("invoiced"),collected,
  outstanding,outflow,unbilled:total("unbilled"),pca:total("pca"),
  forecastProduction:total("forecastProduction"),forecastInvoice:total("forecastInvoice"),overdue,undated},net};
}

/** Aggregates only the same canonical rows the user can see in the filtered register. */
export function summarizeFinancePeriods(rows: readonly FinancePeriod[], today = new Date().toISOString().slice(0,10)) {
 const groups = new Map<string,FinancePeriod[]>();
 let undatedPeriodCount = 0;
 for (const row of rows) {
  const date = financeDate(row.period_start);
  if (date === null) {
   undatedPeriodCount++;
   continue;
  }
  const key = date.slice(0,7);
  const bucket = groups.get(key) ?? [];
  bucket.push(row);
  groups.set(key,bucket);
 }
 const {totals,net} = consolidate(rows,today);
 const months = [...groups].sort(([a],[b]) => a.localeCompare(b)).map(([key,periods]) => {
  const {totals:measures,net} = consolidate(periods,today);
  return {key,...measures,margin:difference(measures.production,measures.costs),net};
 });
 return {totals,months,undatedPeriodCount,margin:difference(totals.production,totals.costs),net};
}

function financeDate(value: unknown) {
 if (typeof value !== 'string') return null;
 try {
  dateDay(value);
  return value;
 } catch {
  return null;
 }
}

export function financeSeriesCoverage(rows: readonly Record<string,unknown>[], keys: readonly string[]) {
 const measured = rows.reduce((count, row) => count + keys.filter(key => asAmount(row[key]) !== null).length, 0);
 return { hasValues: measured > 0, hasGaps: measured < rows.length * keys.length };
}

export function financialMonthAlreadyRegistered(rows:readonly {project_id?:unknown;period_start?:unknown}[],projectId:string,month:string) {
 return rows.some(row => row.project_id===projectId && typeof row.period_start==='string' && row.period_start.slice(0,7)===month);
}

export function financialPeriodSaveError(editing:boolean, code:string|undefined, savedId:string|null|undefined) {
 if (code === '23505') return 'Une période existe déjà pour ce projet et ce mois. Ouvrez-la depuis le registre.';
 if (code === '42501') return 'Vous n’avez pas le droit d’enregistrer cette période.';
 if (code) return 'L’enregistrement a échoué. Le brouillon est conservé.';
 if (savedId) return null;
 return editing ? 'Cette période a changé ou n’est plus accessible. Le brouillon est conservé.'
  : 'La création n’a pas pu être confirmée. Vérifiez le registre avant de réessayer.';
}


const financeProjectParameter = 'finance_project';
const financeProjectId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function readFinanceProjectScope(search: Pick<URLSearchParams, 'getAll'>): { id: string | null } | null {
 const requested = search.getAll(financeProjectParameter);
 if (!requested.length) return null;
 return {id: requested.length === 1 && financeProjectId.test(requested[0]) ? requested[0].toLowerCase() : null};
}

export function financeProjectHref(organization: string, projectId: string): string | null {
 if (!organization || !financeProjectId.test(projectId)) return null;
 const query = new URLSearchParams({[financeProjectParameter]:projectId.toLowerCase()});
 return `/${encodeURIComponent(organization)}/finance?${query}`;
}

export function financeTimeCostsHref(organization: string, scope: {projectId?: string | null; year: string; month: string}): string | null {
 if (!organization || (scope.projectId !== undefined && (!scope.projectId || !financeProjectId.test(scope.projectId)))) return null;
 const query = new URLSearchParams({finance_section:'time-costs'});
 if (scope.projectId) query.set(financeProjectParameter, scope.projectId.toLowerCase());
 if (/^\d{4}$/.test(scope.year)) query.set('finance_year', scope.year);
 if (/^\d{4}-(?:0[1-9]|1[0-2])$/.test(scope.month)) query.set('finance_month', scope.month);
 return '/'+encodeURIComponent(organization)+'/finance/marges?'+query;
}

function financePeriodScopeParams(organization:string,projectId:string,periodId:string,periodStart:string) {
 if (!organization || !financeProjectId.test(projectId) || !financeProjectId.test(periodId)) return null;
 try { dateDay(periodStart); } catch { return null; }
 return new URLSearchParams({
  finance_view: 'pilotage', finance_layout: 'table', finance_project: projectId.toLowerCase(),
  finance_period: periodId.toLowerCase(), finance_year: periodStart.slice(0, 4),
 });
}

export function financeInvoiceCollectionsHref(organization: string, projectId: string, periodId: string, periodStart: string): string | null {
 const query=financePeriodScopeParams(organization,projectId,periodId,periodStart);
 return query?'/'+encodeURIComponent(organization)+'/finance/recouvrement?'+query:null;
}

export const financeCashReconciliation = 'reconcile';

export function readFinanceRecordRequest(search: Pick<URLSearchParams,'getAll'>): {id:string|null} | null {
 const values=search.getAll('finance_record');
 if(!values.length)return null;
 return {id:values.length===1&&financeProjectId.test(values[0])?values[0].toLowerCase():null};
}

export function readFinancePeriodOrigin(search: Pick<URLSearchParams,'getAll'>) {
 const values=search.getAll('finance_origin');
 return values.length===1&&values[0]==='cash-reconciliation';
}

export function financePeriodSourceHref(organization:string,destination:'facturation'|'tresorerie'|'marges',projectId:string,periodId:string,periodStart:string,fromReconciliation=false) {
 const query=financePeriodScopeParams(organization,projectId,periodId,periodStart);
 if(!query)return null;
 query.set('finance_record',periodId.toLowerCase());
 if(fromReconciliation){
  if(destination==='facturation')query.set('finance_origin','cash-reconciliation');
  else if(destination==='tresorerie')query.set('finance_cash_check',financeCashReconciliation);
 }
 return '/'+encodeURIComponent(organization)+'/finance/'+destination+'?'+query;
}

export function readFinanceInvoiceScope(search: Pick<URLSearchParams, 'getAll'>) {
 const ids = search.getAll('finance_period');
 const references = search.getAll('finance_invoice');
 if (!ids.length && !references.length) return null;
 const project = readFinanceProjectScope(search)?.id;
 const years = search.getAll('finance_year');
 if (ids.length === 1 && !references.length && financeProjectId.test(ids[0]) && project && years.length === 1 && /^\d{4}$/.test(years[0])) {
  return {id: ids[0].toLowerCase(), project, year: years[0]};
 }
 if (!ids.length && references.length === 1 && references[0].trim() && references[0].length <= 200) return {reference: references[0].trim()};
 return {};
}

export function financeInvoiceScopeMatches(
 scope: NonNullable<ReturnType<typeof readFinanceInvoiceScope>>,
 row: {id: string; projectId: string | null; periodStart: string; reference: string | null | undefined},
) {
 return scope.id
  ? row.id.toLowerCase() === scope.id && row.projectId === scope.project && row.periodStart.slice(0, 4) === scope.year
  : Boolean(scope.reference && row.reference?.trim() === scope.reference);
}
