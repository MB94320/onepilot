type Row=Record<string,unknown>;

/** Summary projections never download the internal design provenance or snapshots. */
export const auditSummaryColumns='id,organization_id,project_id,audit_number,audit_date,audit_type,auditor_name,responsible_name,responsible_employee_id,status,decision,overall_score,workflow_stage,checklist_status,template_id,template_version,audit_title,audit_scope,auditee_employee_ids,external_auditees,comments,created_at,updated_at,archived_at,validated_at,closed_at' as const;
export const auditProjectSummaryColumns='id,project_id,audit_number,audit_date,audit_type,status,decision,overall_score' as const;
export const auditQuestionColumns='id,organization_id,theme_id,code,question_order,question_text,weight,mandatory,critical,template_id,template_version,archived_at' as const;
export const auditThemeColumns='id,organization_id,code,name,description,display_order,audit_scope,archived_at' as const;
export const projectEventColumns='id,organization_id,project_id,entity_table,entity_id,action,actor_user_id,business_context,created_at' as const;

const internalKeys=new Set(['source_reference','sourcereference','source_slide','sourceslide','source_question_id','sourcequestionid','source_id','sourceid','source_sha256','sourcesha256','source_hash','sourcehash','source_path','sourcepath','legacy_reference']);
/** Pure outward projection. Historical DB snapshots and their signatures are untouched. */
export function auditPublicReadModel<T>(value:T):T{
 if(Array.isArray(value))return value.map(item=>auditPublicReadModel(item)) as T;
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value as Row).filter(([key])=>!internalKeys.has(key.toLowerCase())).map(([key,item])=>[key,auditPublicReadModel(item)])) as T;
 return value;
}
