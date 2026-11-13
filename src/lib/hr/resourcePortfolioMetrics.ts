type Measurement={capacity:number|null;assigned:number|null;actual:number|null;mobilisable:number|null;overload:number|null;eligible:boolean};
/** Period aggregation over the canonical workforce engine. Occupation is
 * sum(assigned hours) / sum(net capacity hours), never a mean of percentages.
 * A missing denominator or partial source cannot become zero or green. */
export function resourcePortfolioMetrics(rows:readonly Measurement[]){
 const sum=(key:'capacity'|'assigned'|'actual'|'mobilisable'|'overload',source=rows)=>!source.length||source.some(row=>row[key]===null||!Number.isFinite(row[key]))?null:source.reduce((total,row)=>total+row[key]!,0);
 const eligibleRows=rows.filter(row=>row.eligible);
 const capacity=sum('capacity'),assigned=sum('assigned'),available=sum('mobilisable',eligibleRows);
 // Partial observations are separate from complete totals. A known zero counts
 // toward coverage; an absent/non-finite value never supplies a fabricated zero.
 const recorded=(key:'capacity'|'assigned'|'mobilisable'|'overload',source=rows)=>{
  const known=source.filter(row=>row[key]!==null&&Number.isFinite(row[key]));
  return {amount:known.length?known.reduce((total,row)=>total+row[key]!,0):null,coverage:known.length,excluded:source.length-known.length};
 };
 const capacityKnown=recorded('capacity'),assignedKnown=recorded('assigned'),availableKnown=recorded('mobilisable',eligibleRows),overloadKnown=recorded('overload');
 const actualRows=rows.filter(row=>row.actual!==null&&Number.isFinite(row.actual));
 return {capacity,capacityRecorded:capacityKnown.amount,capacityCoverage:capacityKnown.coverage,capacityExcluded:capacityKnown.excluded,assigned,assignedRecorded:assignedKnown.amount,assignedCoverage:assignedKnown.coverage,eligibleResources:eligibleRows.length,availableRecorded:availableKnown.amount,availableCoverage:availableKnown.coverage,availableExcluded:availableKnown.excluded,actual:sum('actual'),actualRecorded:actualRows.length?actualRows.reduce((total,row)=>total+row.actual!,0):null,actualCoverage:actualRows.length,resources:rows.length,available,overload:sum('overload'),overloadRecorded:overloadKnown.amount,overloadCoverage:overloadKnown.coverage,occupation:capacity!==null&&capacity>0&&assigned!==null?assigned/capacity:null};
}
