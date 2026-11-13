-- Candidate psql hors supabase/migrations. Prévol du lot canonique, sans modification.
-- Usage de revue depuis ce fichier, avec ON_ERROR_STOP. Les migrations sont en annexe.
BEGIN READ ONLY;
WITH required(table_name, column_name) AS (VALUES
 ('project_audits','workflow_stage'), ('project_audits','template_id'),
 ('project_audits','template_version'), ('project_audits','template_snapshot'),
 ('project_audits','result_snapshot'), ('project_audits','audit_title'),
 ('project_audits','audit_scope'), ('project_audits','auditee_employee_ids'),
 ('project_audits','external_auditees'), ('project_audits','validated_at'),
 ('project_audits','closed_at'), ('project_audit_themes','audit_scope'),
 ('project_audit_questions','mandatory'), ('project_audit_questions','critical'),
 ('project_audit_questions','template_id'), ('project_audit_questions','template_version'),
 ('project_audit_responses','nonconformity_id')
)
SELECT 'missing_column' AS issue, r.table_name || '.' || r.column_name AS object
FROM required r LEFT JOIN information_schema.columns c
 ON c.table_schema='public' AND c.table_name=r.table_name AND c.column_name=r.column_name
WHERE c.column_name IS NULL
UNION ALL
SELECT 'missing_function', f.signature FROM (VALUES
 ('public.p6_project_record_detail(uuid,uuid)'), ('public.p6_project_requirement_detail(uuid,uuid)'),
 ('p6one_delivery.governance_detail(uuid,uuid)'), ('p6one_delivery.project_requirement_detail(uuid,uuid)'),
 ('p6one_delivery.audit_record_guard()'), ('p6one_delivery.audit_response_guard()')
) AS f(signature) WHERE to_regprocedure(f.signature) IS NULL
ORDER BY 1,2;
ROLLBACK;

-- Migration candidate = réconciliation du sous-ensemble absent, avec les migrations
-- canoniques ci-dessous. Ces lignes sont intentionnellement inactives. Certaines
-- migrations historisent des données ou ne sont pas idempotentes. Sélectionner les
-- versions à partir du schéma, du registre et des empreintes réels avant un rejeu.
-- ir ../../../supabase/migrations/20261012152918_p6one_project_governance_records.sql
-- ir ../../../supabase/migrations/20261013114645_p6one_project_requirement_evaluation.sql
-- ir ../../../supabase/migrations/20261014164708_p6one_quality_target_audit_engine.sql
-- ir ../../../supabase/migrations/20261015114000_p6one_audit_scope_metadata.sql
-- ir ../../../supabase/migrations/20261015175448_p6one_audit_signed_result_snapshot.sql
-- Appliquer aussi les deltas dépendants retenus dans le dossier, dans leur ordre Git.
