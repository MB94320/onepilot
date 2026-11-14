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

type RiskActionRow=Record<string,unknown>;

/** Current actions carry the same risk, tenant and project as the canonical risk read. */
export function qualityRiskActions<T extends RiskActionRow>(risk:RiskActionRow,actions:readonly T[]){
 const riskId=qualityRiskId(risk.id),projectId=qualityRiskId(risk.project_id);
 const tenant=risk.organization_id;
 if(!riskId||!projectId||typeof tenant!=='string'||!tenant||risk.archived_at)return [];
 return actions.filter(action=>{
  if(!qualityRiskId(action.id)||qualityRiskId(action.project_id)!==projectId||action.organization_id!==tenant||action.archived_at)return false;
  const sources=[
   ...(action.source_entity_type==='risk'?[qualityRiskId(action.source_entity_id)]:[]),
   ...(action.origin_type==='risk'?[qualityRiskId(action.origin_id)]:[]),
  ];
  return sources.length>0&&sources.every(source=>source===riskId);
 });
}

export function resolveQualityRiskAction<T extends RiskActionRow>(requestedId:unknown,risk:RiskActionRow,actions:readonly T[]){
 const actionId=qualityRiskId(requestedId);
 if(!actionId)return null;
 const matches=qualityRiskActions(risk,actions.filter(action=>qualityRiskId(action.id)===actionId));
 return matches.length===1?matches[0]:null;
}
