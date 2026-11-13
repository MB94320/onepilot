export type ProjectRiskExposure='gross'|'residual';
export type ProjectRiskMatrixCell={exposure:ProjectRiskExposure;probability:number;impact:number};

export function readProjectRiskMatrixCell(exposure:string|null,value:string|null):ProjectRiskMatrixCell|null {
 if(exposure!=='gross'&&exposure!=='residual'||!value||!/^[1-4]-[1-4]$/.test(value))return null;
 const [probability,impact]=value.split('-').map(Number);
 return {exposure,probability,impact};
}

/** The same eligibility and coordinates drive the matrix count and register filter. */
export function projectRiskMatchesMatrixCell(row:Readonly<{
 archived_at?:unknown;probability?:unknown;impact?:unknown;residual_probability?:unknown;residual_impact?:unknown;
}>,cell:ProjectRiskMatrixCell){
 const residual=cell.exposure==='residual';
 return !row.archived_at&&Number(residual?row.residual_probability:row.probability)===cell.probability&&
  Number(residual?row.residual_impact:row.impact)===cell.impact;
}
