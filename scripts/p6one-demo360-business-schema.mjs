// Minimal dependencies of the existing application reads used by the linked demo.
// This covers the SQL surface only. It does not assert tenant authority or provision rows.
const relations = [
 ['commerce','external_organizations','id,legal_name,roles'],
 ['commerce','contacts','id,external_organization_id,display_name'],
 ['commerce','commercial_opportunities','id,third_party_id,contact_id,stage,status,estimated_revenue'],
 ['commerce','commercial_documents','id,third_party_id,opportunity_id,document_type,reference,amount'],
 ['commerce','offres','id,num_offre,prospect_id,statut_offre'],
 ['commerce','commandes','id,numero_commande,projet_id,prospect_id,montant_total'],
 ['projects','project_projects','id,code,source_id,source_type,opportunity_id,currency'],
 ['projects','project_work_packages','id,project_id,parent_work_package_id'],
 ['projects','project_tasks','id,project_id,work_package_id,parent_task_id,task_kind'],
 ['projects','project_milestones','id,project_id,planned_date,status'],
 ['hr','hr_employees','id,employee_number,employment_status'],
 ['hr','hr_employee_skills','id,employee_id,skill_id,validation_status'],
 ['hr','project_staffing_needs','id,project_id,requested_hours,staffing_status'],
 ['hr','project_staffing_assignments','id,project_id,employee_id,staffing_need_id,planned_hours,assignment_status'],
 ['hr','hr_time_activity_entries','id,employee_id,canonical_project_id,activity_date,duration_hours,time_entry_status'],
 ['hr','hr_absence_requests','id,employee_id,start_date,end_date,status'],
 ['hr','project_staffing_project_overview','project_id,requested_hours,assigned_hours','view'],
 ['quality','project_risks','id,project_id,probability,impact,status'],
 ['quality','project_audits','id,project_id,audit_number,template_snapshot,workflow_stage'],
 ['quality','project_audit_responses','id,project_id,audit_id,question_id,evidence_reference'],
 ['quality','project_nonconformities','id,project_id,quality_entity_id,effectiveness_status'],
 ['quality','project_actions','id,project_id,origin_id,source_entity_id,status'],
 ['finance','project_financial_periods','id,project_id,period_start,period_end,production_amount,actual_cost,invoiced_amount,collected_amount'],
 ['finance','finance_expense_reports','id,project_id,employee_id,payment_method'],
 ['documents','platform_document_catalog','id,code,source_reference,status,download_url'],
 ['documents','document_versions','id,document_id,version_number,created_at,status'],
 ['pilotage','pilotage_objectives','id,source_module,source_entity_id,source_metric_key'],
 ['pilotage','pilotage_reports','id,scope_filter,period_start,period_end,source_modules'],
 ['assistant','platform_ai_agents','id,domain,input_contract,output_contract'],
];
const functions = [
 ['projects','p6_project_record_detail(uuid,uuid)'],
 ['hr','p6one_hr_save_time_entries(uuid,jsonb)'],
 ['quality','p6_project_requirement_detail(uuid,uuid)'],
 ['quality','refresh_project_audit_score(uuid)'],
 ['access','p6one_authorize(uuid,text,text,text,uuid)'],
];
const domains = [...new Set([...relations, ...functions].map(([domain]) => domain))];
const names = new Map([...relations, ...functions].map(([domain,name]) => [name,domain]));
const issueCodes = new Set(['MISSING_RELATION','WRONG_RELATION_KIND','MISSING_TENANT_UUID','MISSING_COLUMN','TABLE_RLS_DISABLED','AUTHENTICATED_SELECT_MISSING','MISSING_FUNCTION','AUTHENTICATED_EXECUTE_MISSING']);
const quote = value => "'" + value.replaceAll("'", "''") + "'";
const sqlValues = rows => rows.map(row => '(' + row.map(quote).join(',') + ')').join(',\n');

export const businessSchemaSql = `
WITH required_relations(domain, name, columns, kind) AS (VALUES
${sqlValues(relations.map(([domain,name,columns,kind='table']) => [domain,name,columns,kind]))}
), required_functions(domain, name) AS (VALUES
${sqlValues(functions)}
), observed_relations AS (
 SELECT r.*, c.oid, c.relkind, c.relrowsecurity
 FROM required_relations r
 LEFT JOIN pg_catalog.pg_class c ON c.oid = to_regclass('public.' || r.name)
), observed_functions AS (
 SELECT f.*, to_regprocedure('public.' || f.name) AS oid FROM required_functions f
), findings AS (
 SELECT domain, name, 'MISSING_RELATION' AS issue, NULL::text AS column_name
 FROM observed_relations WHERE oid IS NULL
 UNION ALL
 SELECT domain, name, 'WRONG_RELATION_KIND', NULL
 FROM observed_relations WHERE oid IS NOT NULL AND NOT
   ((kind = 'table' AND relkind IN ('r','p')) OR (kind = 'view' AND relkind = 'v'))
 UNION ALL
 SELECT domain, name, 'MISSING_TENANT_UUID', 'organization_id'
 FROM observed_relations r WHERE oid IS NOT NULL AND NOT EXISTS (
   SELECT 1 FROM pg_catalog.pg_attribute a
   WHERE a.attrelid = r.oid AND a.attname = 'organization_id' AND NOT a.attisdropped AND a.atttypid = 'uuid'::regtype
 )
 UNION ALL
 SELECT r.domain, r.name, 'MISSING_COLUMN', required.column_name
 FROM observed_relations r CROSS JOIN LATERAL unnest(string_to_array(r.columns, ',')) required(column_name)
 WHERE r.oid IS NOT NULL AND NOT EXISTS (
   SELECT 1 FROM pg_catalog.pg_attribute a
   WHERE a.attrelid = r.oid AND a.attname = required.column_name AND a.attnum > 0 AND NOT a.attisdropped
 )
 UNION ALL
 SELECT domain, name, 'TABLE_RLS_DISABLED', NULL
 FROM observed_relations WHERE relkind IN ('r','p') AND NOT relrowsecurity
 UNION ALL
 SELECT domain, name, 'AUTHENTICATED_SELECT_MISSING', NULL
 FROM observed_relations WHERE relkind IN ('r','p','v')
   AND NOT COALESCE(has_table_privilege(to_regrole('authenticated')::oid, oid, 'SELECT'), false)
 UNION ALL
 SELECT domain, name, 'MISSING_FUNCTION', NULL FROM observed_functions WHERE oid IS NULL
 UNION ALL
 SELECT domain, name, 'AUTHENTICATED_EXECUTE_MISSING', NULL
 FROM observed_functions WHERE oid IS NOT NULL
   AND NOT COALESCE(has_function_privilege(to_regrole('authenticated')::oid, oid, 'EXECUTE'), false)
)
SELECT jsonb_build_object(
 'database', current_database(),
 'readOnly', current_setting('transaction_read_only') = 'on',
 'checkedObjects', (SELECT count(*) FROM required_relations) + (SELECT count(*) FROM required_functions),
 'findings', COALESCE((
   SELECT jsonb_agg(jsonb_build_object('domain',domain,'name',name,'issue',issue,'column',column_name)
     ORDER BY domain,name,issue,column_name) FROM findings
 ), '[]'::jsonb)
);`;

export function businessSchemaReceipt(result) {
 const {findings, checkedObjects} = result;
 if (checkedObjects !== names.size || !Array.isArray(findings) || findings.some(finding =>
   !finding || typeof finding !== 'object' || !names.has(finding.name) || names.get(finding.name) !== finding.domain ||
   !issueCodes.has(finding.issue) ||
   (finding.issue === 'MISSING_COLUMN' || finding.issue === 'MISSING_TENANT_UUID'
     ? typeof finding.column !== 'string' || !/^[a-z_][a-z_0-9]*$/.test(finding.column) : finding.column !== null)
 )) throw Error('DEMO_READ_INVALID_RESPONSE');
 return {
  status: findings.length ? 'DEMO_BUSINESS_SCHEMA_INCOMPLETE' : 'DEMO_BUSINESS_SCHEMA_COMPATIBLE',
  checkedObjects,
  domains: domains.map(domain => {
   const sharedProjectRead = 'p6_project_record_detail(uuid,uuid)';
   const blockers = findings
    .filter(finding => finding.domain === domain || (domain === 'assistant' && finding.name === sharedProjectRead))
    .map(({name,issue,column}) => ({name,issue,column}));
   return {domain, status:blockers.length ? 'INCOMPLETE' : 'COMPATIBLE', blockers};
  }),
  normalSessions:'NOT_VERIFIED',
  businessScenarios:'NOT_VERIFIED',
 };
}
