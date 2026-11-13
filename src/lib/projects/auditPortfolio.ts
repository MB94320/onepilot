import {auditThemeProjection} from './auditThemeProjection.ts';
type Row=Record<string,unknown>;
/** One latest identified audit per authorized project; never average incompatible/incomplete audits. */
export function auditPortfolio(audits:readonly Row[],themes:readonly Row[],questions:readonly Row[],responses:readonly Row[],actions:readonly Row[],ncs:readonly Row[]){
 const latest=new Map<string,Row>();
 for(const audit of [...audits].filter(a=>!a.archived_at).sort((a,b)=>String(b.audit_date??'').localeCompare(String(a.audit_date??''))||String(b.created_at??'').localeCompare(String(a.created_at??''))||String(b.id).localeCompare(String(a.id)))){
  const project=String(audit.project_id);if(!latest.has(project))latest.set(project,audit);
 }
 return [...latest.entries()].map(([projectId,audit])=>({id:projectId,audit,model:auditThemeProjection(audit,themes,questions,responses,actions,ncs)}));
}
