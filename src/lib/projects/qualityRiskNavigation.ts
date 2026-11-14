const canonicalId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function qualityRiskId(value:unknown) {
 return typeof value==='string'&&canonicalId.test(value)?value.toLowerCase():null;
}

export function resolveQualityRisk<T extends {id?:unknown;project_id?:unknown;archived_at?:unknown}>(requestedId:string,rows:readonly T[]) {
 const id=qualityRiskId(requestedId);
 return id?rows.find(row=>qualityRiskId(row.id)===id&&qualityRiskId(row.project_id)&&!row.archived_at)??null:null;
}

export function qualityRiskSelection(riskId:unknown){
 return {riskRecord:qualityRiskId(riskId)??'',riskAction:''};
}
