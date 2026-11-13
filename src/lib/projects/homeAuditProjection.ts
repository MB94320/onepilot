type Row=Record<string,unknown>;
/** Operational projection only; inputs must already be tenant/RLS-filtered. */
export function homeAuditTasks(audits:readonly Row[],visibleProjects:ReadonlySet<string>,qualityReadable:boolean,base:string){
 if(!qualityReadable)return [];
 return audits.filter(a=>visibleProjects.has(String(a.project_id))&&!a.archived_at&&!['closed','completed','cancelled','archived'].includes(String(a.status))&&!['validated','closed'].includes(String(a.workflow_stage))).map(a=>{
  const assessment=a.assessment&&typeof a.assessment==='object'?a.assessment as Row:{};
  const remaining=typeof assessment.unanswered==='number'?assessment.unanswered:null;
  return {id:`audit:${a.id}`,title:`${String(a.audit_number)} · ${String(a.audit_title??'Quality Target')}`,description:remaining===null?'Évaluation à préparer — état non encore calculé.':remaining>0?`Évaluation incomplète · ${remaining} question(s) à traiter.`:'Évaluation à vérifier — constats, actions et validation restent distincts.',href:`${base}/qualite/audit?auditId=${encodeURIComponent(String(a.id))}`};
 });
}
