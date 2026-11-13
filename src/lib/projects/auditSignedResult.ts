type Row=Record<string,unknown>;
export const auditAssessmentEngine='P6ONE_AUDIT_ASSESSMENT_V1';
export type AuditSignedResult={version:1;engine:typeof auditAssessmentEngine;capturedAt:string;capturedBy:string;responses:Row[];actions:Row[];nonconformities:Row[]};
/** A missing historical capture is never reconstructed from today's project state. */
export function auditSignedResult(audit:Row|undefined):AuditSignedResult|null{
 const value=audit?.result_snapshot;
 if(!value||typeof value!=='object')return null;
 const item=value as Row;
 return item.version===1&&item.engine===auditAssessmentEngine&&typeof item.capturedAt==='string'&&Number.isFinite(Date.parse(item.capturedAt))&&typeof item.capturedBy==='string'&&Array.isArray(item.responses)&&Array.isArray(item.actions)&&Array.isArray(item.nonconformities)?item as AuditSignedResult:null;
}
