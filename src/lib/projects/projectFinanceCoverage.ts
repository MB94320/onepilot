type FinanceSeriesRow=Readonly<Record<string,unknown>>;

const measures=['production','costs','billed','plannedProduction','plannedCosts','pv','ev','ac'] as const;
export type ProjectFinanceMeasureKey=(typeof measures)[number];
const measureLabels:Record<'FR'|'EN',Record<ProjectFinanceMeasureKey,string>>={
 FR:{production:'production',costs:'coûts',billed:'facturation',plannedProduction:'production prévisionnelle',plannedCosts:'coûts prévisionnels',pv:'valeur planifiée',ev:'valeur acquise',ac:'coût réel'},
 EN:{production:'production',costs:'costs',billed:'invoicing',plannedProduction:'forecast production',plannedCosts:'forecast costs',pv:'planned value',ev:'earned value',ac:'actual cost'},
};

const measured=(value:unknown)=>typeof value==='number'&&Number.isFinite(value);

/** Coverage describes recorded measures, never business activity. A recorded
 * zero remains measured but does not prove production, cost or invoicing. */
export function projectFinanceCoverage(rows:readonly FinanceSeriesRow[]){
 const counts=Object.fromEntries(measures.map(key=>[key,rows.filter(row=>measured(row[key])).length])) as Record<ProjectFinanceMeasureKey,number>;
 const measuredCells=Object.values(counts).reduce((sum,count)=>sum+count,0);
 const expectedCells=rows.length*measures.length;
 return {
  periods:rows.length,
  measuredCells,
  expectedCells,
  coverage:expectedCells?measuredCells/expectedCells*100:null,
  hasAnyMeasured:measuredCells>0,
  missing:measures.filter(key=>counts[key]<rows.length),
  counts,
 };
}

export function projectFinanceCoverageDescription(coverage:Pick<ReturnType<typeof projectFinanceCoverage>,'measuredCells'|'expectedCells'|'missing'>,language:'FR'|'EN'){
 const prefix=language==='EN'
  ?`${coverage.measuredCells} of ${coverage.expectedCells} expected period measures are recorded.`
  :`${coverage.measuredCells} mesures de période sur ${coverage.expectedCells} attendues sont renseignées.`;
 const zero=language==='EN'?'A recorded zero does not prove business activity.':'Un zéro enregistré ne prouve pas une activité métier.';
 if(!coverage.missing.length)return language==='EN'?`${prefix} All expected series are covered. ${zero}`:`${prefix} Toutes les séries attendues sont couvertes. ${zero}`;
 const labels=coverage.missing.map(key=>measureLabels[language][key]).join(', ');
 return language==='EN'?`${prefix} Missing series: ${labels}. ${zero}`:`${prefix} Séries partielles : ${labels}. ${zero}`;
}
