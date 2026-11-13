/** The storage default of zero is not an observed manager assessment.
 * Only the server validation stamp makes a review outcome publishable.
 * A validated explicit zero remains zero; a zero denominator has no ratio. */
export function resourceReviewCompletedInput(row?:Record<string,unknown>|null){
 const value=row?.completed_objective_count;
 // An old storage default is not evidence that a manager entered zero.
 return value===0&&!row?.manager_validated_at?'':typeof value==='number'&&Number.isFinite(value)?String(value):'';
}
export function resourceReviewMeasures(row:Record<string,unknown>){
 const number=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?value:null;
 const validated=typeof row.manager_validated_at==='string'&&Number.isFinite(Date.parse(row.manager_validated_at));
 const count=number(row.objective_count),completed=number(row.completed_objective_count),rating=number(row.global_rating);
 const coherent=validated&&count!==null&&Number.isInteger(count)&&count>=0&&completed!==null&&Number.isInteger(completed)&&completed>=0&&completed<=count;
 return {completed:coherent?completed:null,achievement:coherent&&count>0?Math.round(completed/count*1000)/10:null,rating:validated&&rating!==null&&rating>=0&&rating<=5?rating:null};
}
