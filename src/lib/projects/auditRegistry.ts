import {auditThemeProjection,auditActionQuestionIds,snapshotFor} from './auditThemeProjection.ts';
import {actionBlocksCloseout} from '../business/qualityRecords.ts';
type Row=Record<string,unknown>;
export const auditRegistryViews=[{key:'summary',label:'Synthèse'},{key:'register',label:'Registre'},{key:'audit',label:'Audit'},{key:'analyses',label:'Comparaison des thèmes'},{key:'charts',label:'Graphiques'},{key:'actions',label:'Actions & NC'},{key:'history',label:'Historique'}] as const;
export type AuditRegistryView=typeof auditRegistryViews[number]['key'];
/** Outward summaries use the existing assessment/signed-result engine, never a
 * second score or a reconstructed historical baseline. No snapshot leaves here. */
export function auditRegistryEntries(audits:readonly Row[],projects:readonly {id:string;code:string;name:string}[],themes:readonly Row[],questions:readonly Row[],responses:readonly Row[],actions:readonly Row[],ncs:readonly Row[]){
 const projectMap=new Map(projects.map(p=>[p.id,p]));
 return audits.filter(a=>!a.archived_at&&projectMap.has(String(a.project_id))).map(a=>{
  const model=auditThemeProjection(a,themes,questions,responses,actions,ncs),snapshot=snapshotFor(a),project=projectMap.get(String(a.project_id))!;
  const linkedActions=actions.filter(action=>!action.archived_at&&(action.origin_type==='audit'&&action.origin_id===a.id||auditActionQuestionIds(action,model.responses).length>0||snapshot?.id==='QUALITY_TARGET_P6ONE'&&action.project_id===a.project_id&&action.priority==='critical'));
  const ncIds=new Set(model.responses.map(r=>r.nonconformity_id).filter(Boolean));
  return {
   id:String(a.id),projectId:project.id,projectCode:project.code,projectName:project.name,projectLabel:`${project.code} · ${project.name}`,number:String(a.audit_number),
   title:String(a.audit_title??''),date:String(a.audit_date??''),auditor:String(a.auditor_name??'Non renseigné'),
   status:String(a.status??''),stage:String(a.workflow_stage??''),updatedAt:String(a.updated_at??''),
   type:String(a.audit_type??''),version:a.template_version==null?'Historique non versionné':`V${a.template_version}`,
   historical:model.historicalResultUnavailable,historicalScore:model.historicalResultUnavailable&&typeof a.overall_score==='number'?a.overall_score:null,
   metrics:model.metrics,
   themes:model.themes.map(t=>({id:t.id,name:t.name,arrowKey:t.arrowKey,audit_scope:t.audit_scope,display_order:t.display_order,metrics:t.metrics})),
   openActionIds:linkedActions.filter(action=>actionBlocksCloseout(action)||!['closed','cancelled'].includes(String(action.status))).map(action=>String(action.id)),
   openNcIds:ncs.filter(n=>!n.archived_at&&!['closed','completed','cancelled'].includes(String(n.status))&&(ncIds.has(n.id)||snapshot?.id==='QUALITY_TARGET_P6ONE'&&n.project_id===a.project_id&&['major','critical'].includes(String(n.severity)))).map(n=>String(n.id)),
  };
 }).sort((a,b)=>b.date.localeCompare(a.date)||b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id));
}
export type AuditRegistryEntry=ReturnType<typeof auditRegistryEntries>[number];
/** Compare captured theme evaluations; do not reconstruct unsigned legacy results
 * or average different questionnaires. Metrics remain the canonical projection. */
export function auditRegistryThemeAnalysis(rows:readonly AuditRegistryEntry[]){
 return rows.filter(a=>!a.historical).flatMap(a=>a.themes.map(t=>({
  id:`${a.id}:${t.id}`,auditId:a.id,themeId:t.id,audit:a.number,projectCode:a.projectCode,projectName:a.projectName,
  version:a.version,domain:t.audit_scope==='avv'?'AVV':t.audit_scope==='delivery'?'Delivery':'Non renseigné',
  theme:t.name,metrics:t.metrics,
 })));
}
export function auditRegistrySummary(rows:readonly AuditRegistryEntry[]){
 return {total:rows.length,completed:rows.filter(a=>a.status==='completed'||['validated','closed'].includes(a.stage)).length,
  inProgress:rows.filter(a=>!['completed','cancelled'].includes(a.status)&&(a.status==='in_progress'||['prepared','auditing','findings','action_plan','verification','reevaluation'].includes(a.stage))).length,
  incomplete:rows.filter(a=>a.metrics.state==='incomplete').length,conform:rows.filter(a=>a.metrics.state==='conform').length,
  partial:rows.filter(a=>a.metrics.state==='partial').length,nonconform:rows.filter(a=>a.metrics.state==='nonconform').length,
  unknown:rows.filter(a=>a.historical||a.metrics.state==='not_assessed').length,
  actions:new Set(rows.flatMap(a=>a.openActionIds)).size,ncs:new Set(rows.flatMap(a=>a.openNcIds)).size,
  reevaluations:rows.reduce((sum,a)=>sum+a.metrics.reevaluations,0)};
}
