type FinanceSeriesRow=Readonly<Record<string,unknown>>;

const measures=[
 ['production','production'],['costs','costs'],['billed','invoicing'],
 ['plannedProduction','forecast production'],['plannedCosts','forecast costs'],
 ['pv','planned value'],['ev','earned value'],['ac','actual cost'],
] as const;

const measured=(value:unknown)=>typeof value==='number'&&Number.isFinite(value);

/** Coverage describes recorded measures, never business activity. A recorded
 * zero remains measured but does not prove production, cost or invoicing. */
export function projectFinanceCoverage(rows:readonly FinanceSeriesRow[]){
 const counts=Object.fromEntries(measures.map(([key])=>[key,rows.filter(row=>measured(row[key])).length])) as Record<(typeof measures)[number][0],number>;
 const measuredCells=Object.values(counts).reduce((sum,count)=>sum+count,0);
 const expectedCells=rows.length*measures.length;
 return {
  periods:rows.length,
  measuredCells,
  expectedCells,
  coverage:expectedCells?measuredCells/expectedCells*100:null,
  hasAnyMeasured:measuredCells>0,
  missing:measures.filter(([key])=>counts[key]<rows.length).map(([,label])=>label),
  counts,
 };
}
