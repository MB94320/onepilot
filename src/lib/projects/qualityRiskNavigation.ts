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

function riskActionSourceId(action:RiskActionRow){
 const sources=[
  ...(action.source_entity_type==='risk'?[qualityRiskId(action.source_entity_id)]:[]),
  ...(action.origin_type==='risk'?[qualityRiskId(action.origin_id)]:[]),
 ];
 const [id]=sources;
 return id&&sources.every(source=>source===id)?id:null;
}

export function qualityActionRiskSource<T extends RiskActionRow>(action:RiskActionRow,projectId:unknown,risks:readonly T[]){
 const riskId=riskActionSourceId(action);
 const project=qualityRiskId(projectId);
 const tenant=action.organization_id;
 if(!riskId||!project||qualityRiskId(action.project_id)!==project||typeof tenant!=='string'||!tenant||!qualityRiskId(action.id)||action.archived_at)return null;
 const matches=risks.filter(risk=>qualityRiskId(risk.id)===riskId&&qualityRiskId(risk.project_id)===project&&risk.organization_id===tenant&&!risk.archived_at);
 return matches.length===1?matches[0]:null;
}

function uniqueQualityActionIds(actions:readonly RiskActionRow[]){
 const unique=new Set<string>(),duplicates=new Set<string>();
 for(const action of actions){
  const id=qualityRiskId(action.id);
  if(!id||duplicates.has(id))continue;
  if(unique.delete(id))duplicates.add(id);
  else unique.add(id);
 }
 return unique;
}

/** Current actions carry the same risk, tenant and project as the canonical risk read. */
export function qualityRiskActions<T extends RiskActionRow>(risk:RiskActionRow,actions:readonly T[]){
 const riskId=qualityRiskId(risk.id),projectId=qualityRiskId(risk.project_id);
 const tenant=risk.organization_id;
 if(!riskId||!projectId||typeof tenant!=='string'||!tenant||risk.archived_at)return [];
 const unique=uniqueQualityActionIds(actions);
 return actions.filter(action=>{
  const id=qualityRiskId(action.id);
  if(!id||!unique.has(id)||qualityRiskId(action.project_id)!==projectId||action.organization_id!==tenant||action.archived_at)return false;
  return riskActionSourceId(action)===riskId;
 });
}

export function resolveQualityRiskAction<T extends RiskActionRow>(requestedId:unknown,risk:RiskActionRow,actions:readonly T[]){
 const actionId=qualityRiskId(requestedId);
 if(!actionId)return null;
 const matches=qualityRiskActions(risk,actions.filter(action=>qualityRiskId(action.id)===actionId));
 return matches.length===1?matches[0]:null;
}

/** Associate visible actions with exactly one source risk from the filtered register. */
export function qualityRiskRegisterActions<R extends RiskActionRow,A extends RiskActionRow>(risks:readonly R[],actions:readonly A[]){
 const risksById=new Map<string,R[]>();
 for(const risk of risks){
  const id=qualityRiskId(risk.id);
  if(!id)continue;
  const matches=risksById.get(id);
  if(matches)matches.push(risk);else risksById.set(id,[risk]);
 }
 const unique=uniqueQualityActionIds(actions);
 return actions.flatMap(action=>{
  const id=qualityRiskId(action.id),sourceId=riskActionSourceId(action);
  const risk=id&&unique.has(id)&&sourceId?qualityActionRiskSource(action,action.project_id,risksById.get(sourceId)??[]):null;
  return id&&risk?[{id,action,risk}]:[];
 });
}

export async function readQualityRiskActions<T>(read:()=>Promise<T[]>){
 try{return {actions:await read(),available:true};}
 catch{return {actions:[] as T[],available:false};}
}
