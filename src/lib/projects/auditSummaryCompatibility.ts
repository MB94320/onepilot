import {auditSummaryColumns,auditQuestionColumns} from './auditPublicReadModel.ts';

type ReadError={code?:string;message:string};
type ReadResult<T>={data:T[]|null;error:ReadError|null};
/** Stable, public legacy columns only. Never retry with '*' or private snapshots. */
export const legacyAuditSummaryColumns='id,organization_id,project_id,audit_number,audit_date,audit_type,auditor_name,responsible_name,responsible_employee_id,status,decision,overall_score,checklist_status,comments,created_at,updated_at,archived_at' as const;
const extensions=['workflow_stage','template_id','template_version','audit_title','audit_scope','auditee_employee_ids','external_auditees','validated_at','closed_at'];
export const legacyAuditSummaryNotice='Audits historiques : résumé disponible ; le workflow structuré requiert une version de schéma compatible.';
function missingAuditExtension(error:ReadError|null,optionalColumns:readonly string[]=extensions){
 if(!error||!['42703','PGRST204'].includes(error.code??''))return false;
 return optionalColumns.some(column=>new RegExp('\\b'+column+'\\b').test(error.message))&&/column|schema cache/i.test(error.message);
}
/** The caller owns tenant/archive/project/range/order constraints in one callback.
 * Only a recognised absent optional schema extension permits the bounded retry.
 * Permission, network, table and required-column errors remain errors. No
 * workflow stage, approval, score or absent business datum is manufactured. */
export async function readCompatibleAuditSummary<T>(request:(columns:string)=>PromiseLike<ReadResult<T>>){
 const current=await request(auditSummaryColumns);
 if(!missingAuditExtension(current.error))return {...current,readModel:'current' as const};
 const historical=await request(legacyAuditSummaryColumns);
 return {...historical,readModel:'legacy' as const};
}

export const legacyAuditQuestionColumns='id,organization_id,theme_id,code,question_order,question_text,weight,archived_at' as const;
export async function readCompatibleAuditQuestions<T>(request:(columns:string)=>PromiseLike<ReadResult<T>>){
 const current=await request(auditQuestionColumns);
 if(!missingAuditExtension(current.error,['mandatory','critical','template_id','template_version']))return {...current,readModel:'current' as const};
 const historical=await request(legacyAuditQuestionColumns);
 return {...historical,readModel:'legacy' as const};
}
