import {financeCollectionCurrencyCoverage} from '../finance/collectionCurrencyCoverage.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import type {PilotageReportFinanceCoverage} from './reportFinanceSources.ts';

type ReportFinanceCollectionState='available'|'unavailable'|'non_aligned'|'partial'|'mixed_currency';

export type PilotageReportFinanceCollection=Readonly<{
 state:ReportFinanceCollectionState;
 periodCount:number;
 measuredPeriodCount:number;
 currency:string|null;
 currencies:readonly string[];
 invoiced:number|null;
 collected:number|null;
 collectionRate:number|null;
}>;

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function record(value:unknown):Record<string,unknown>{
 return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
}

function id(value:unknown){
 return typeof value==='string'&&uuid.test(value)?value.toLowerCase():null;
}

function date(value:unknown){
 const candidate=typeof value==='string'?value.slice(0,10):'';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(candidate))return null;
 const parsed=new Date(candidate+'T00:00:00Z');
 return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===candidate?candidate:null;
}

function empty(state:Exclude<ReportFinanceCollectionState,'available'>,periodCount=0,measuredPeriodCount=0,currencies:readonly string[]=[]):PilotageReportFinanceCollection{
 return {state,periodCount,measuredPeriodCount,currency:null,currencies,invoiced:null,collected:null,collectionRate:null};
}

/**
 * Reconciles billing and collection only from the exact dated Finance rows
 * already attributed to a report. No period is prorated: a partly overlapping
 * financial period makes the comparison unavailable rather than inventing a
 * report-period amount. Project currencies are required and never converted.
 */
export function pilotageReportFinanceCollection(
 report:unknown,
 coverage:PilotageReportFinanceCoverage,
 periods:readonly unknown[],
 projects:readonly unknown[],
):PilotageReportFinanceCollection{
 if(coverage.state!=='available')return empty('unavailable');
 const reportRow=record(report),reportStart=date(reportRow.period_start),reportEnd=date(reportRow.period_end);
 if(!reportStart||!reportEnd||reportStart>reportEnd)return empty('unavailable',coverage.items.length);
 const lastEndByProject=new Map<string,string>();
 for(const source of [...coverage.items].sort((left,right)=>left.projectId.localeCompare(right.projectId)||left.periodStart.localeCompare(right.periodStart)||left.id.localeCompare(right.id))){
  const previousEnd=lastEndByProject.get(source.projectId);
  // The database prevents duplicate starts, not overlapping ranges with
  // different starts. Such rows must not both contribute to one aggregate.
  if(previousEnd&&source.periodStart<=previousEnd)return empty('partial',coverage.items.length);
  lastEndByProject.set(source.projectId,source.periodEnd);
 }

 const projectCurrencies=new Map<string,unknown>();
 for(const value of projects){
  const row=record(value),projectId=id(row.id);
  if(projectId)projectCurrencies.set(projectId,row.currency);
 }
 const rowsById=new Map<string,Record<string,unknown>[]>();
 const sourceIds=new Set(coverage.items.map(source=>source.id));
 for(const value of periods){
  const row=record(value);
  if(row.archived_at!==null&&row.archived_at!==undefined&&row.archived_at!=='')continue;
  const projectId=id(row.project_id);
  if(!projectId||!projectCurrencies.has(projectId))continue;
  const start=date(row.period_start),end=date(row.period_end);
  // A malformed dated row in the linked project cannot be safely placed
  // inside or outside the report period, so completeness is not asserted.
  if(!start||!end||start>end)return empty('partial',coverage.items.length);
  const overlaps=!(end<reportStart||start>reportEnd);
  const periodId=id(row.id);
  if(overlaps&&(!periodId||!sourceIds.has(periodId)))return empty('partial',coverage.items.length);
  if(!periodId)continue;
  rowsById.set(periodId,[...(rowsById.get(periodId)??[]),row]);
 }

 const selected:Record<string,unknown>[]=[];
 for(const source of coverage.items){
  if(source.periodStart<reportStart||source.periodEnd>reportEnd)return empty('non_aligned',coverage.items.length);
  const rows=(rowsById.get(source.id)??[]).filter(row=>id(row.project_id)===source.projectId);
  if(rows.length!==1)return empty('partial',coverage.items.length,selected.length);
  selected.push(rows[0]);
 }

 const currencyCoverage=financeCollectionCurrencyCoverage(coverage.items.map(source=>projectCurrencies.get(source.projectId)));
 if(currencyCoverage.state==='mixed')return empty('mixed_currency',selected.length,0,currencyCoverage.currencies);
 if(currencyCoverage.state!=='single')return empty('partial',selected.length,0,currencyCoverage.currencies);

 let invoicedMinor=0,collectedMinor=0,measuredPeriodCount=0;
 for(const row of selected){
  const invoiced=p6MeasuredNumber(row.invoiced_amount),collected=p6MeasuredNumber(row.collected_amount);
  if(invoiced===null||collected===null||invoiced<0||collected<0)continue;
  invoicedMinor+=Math.round(invoiced*100);
  collectedMinor+=Math.round(collected*100);
  measuredPeriodCount+=1;
 }
 if(measuredPeriodCount!==selected.length)return empty('partial',selected.length,measuredPeriodCount,currencyCoverage.currencies);
 const invoiced=invoicedMinor/100,collected=collectedMinor/100;
 return {
  state:'available',periodCount:selected.length,measuredPeriodCount,currency:currencyCoverage.currency,
  currencies:currencyCoverage.currencies,invoiced,collected,
  collectionRate:invoiced>0?Math.round(collected/invoiced*10000)/100:null,
 };
}
