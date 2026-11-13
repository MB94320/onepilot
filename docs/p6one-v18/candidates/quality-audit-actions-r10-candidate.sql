-- Candidat psql hors supabase/migrations. Deux prévols indépendants en lecture seule.
-- Pour une cible explicitement autorisée, utiliser psql -X -v ON_ERROR_STOP=1.
-- Chaque transaction peut être rejouée seule. Les migrations sont commentées.

-- Audit 42703. Inventorier la projection active et la protection des tables.
BEGIN READ ONLY;
WITH required(table_name, column_name) AS (VALUES
 ('project_audits','workflow_stage'), ('project_audits','template_id'),
 ('project_audits','template_version'), ('project_audits','template_snapshot'),
 ('project_audits','assessment'), ('project_audits','validated_by'), ('project_audits','closed_by'),
 ('project_audits','result_snapshot'), ('project_audits','audit_title'),
 ('project_audits','audit_scope'), ('project_audits','auditee_employee_ids'),
 ('project_audits','external_auditees'), ('project_audits','validated_at'),
 ('project_audits','closed_at'), ('project_audits','theme_reviews'),
 ('project_audits','theme_review_history'), ('project_audit_themes','audit_scope'),
 ('project_audit_questions','mandatory'), ('project_audit_questions','critical'),
 ('project_audit_questions','template_id'), ('project_audit_questions','template_version'),
 ('project_audit_questions','source_reference'), ('project_audit_responses','nonconformity_id'),
 ('project_audit_responses','finding'), ('project_audit_responses','owner_employee_id'),
 ('project_audit_responses','auditor_user_id'), ('project_audit_responses','reviewed_at'),
 ('project_audit_responses','revision'), ('project_audit_responses','assessment_history'),
 ('project_audit_responses','reevaluation_required'), ('project_audit_responses','workflow_status'),
 ('project_audit_responses','validated_by'), ('project_audit_responses','validated_at')
)
SELECT r.table_name, r.column_name, c.column_name IS NOT NULL AS present,
       c.udt_name, c.is_nullable, c.column_default
FROM required r LEFT JOIN information_schema.columns c
 ON c.table_schema='public' AND c.table_name=r.table_name AND c.column_name=r.column_name
ORDER BY 1,2;
SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity, c.relacl,
       p.policyname, p.permissive, p.roles, p.cmd, p.qual, p.with_check
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace AND n.nspname='public'
LEFT JOIN pg_catalog.pg_policies p ON p.schemaname=n.nspname AND p.tablename=c.relname
WHERE c.relname IN ('project_audits','project_audit_themes','project_audit_questions',
                    'project_audit_responses','project_actions','project_nonconformities')
ORDER BY c.relname,p.policyname;
SELECT c.relname, t.tgname, t.tgenabled, pg_catalog.pg_get_triggerdef(t.oid) AS definition
FROM pg_catalog.pg_trigger t
JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid
JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace AND n.nspname='public'
WHERE NOT t.tgisinternal AND c.relname IN ('project_audits','project_audit_themes',
 'project_audit_questions','project_audit_responses','project_actions','project_nonconformities')
ORDER BY c.relname,t.tgname;
WITH required(signature) AS (VALUES
 ('p6one_delivery.audit_assessment(uuid)'),
 ('p6one_delivery.audit_record_guard()'),
 ('p6one_delivery.audit_response_guard()')
)
SELECT r.signature, p.oid IS NOT NULL AS present, p.prosecdef AS security_definer,
       p.proconfig, p.proacl, md5(pg_catalog.pg_get_functiondef(p.oid)) AS definition_md5
FROM required r LEFT JOIN pg_catalog.pg_proc p ON p.oid=pg_catalog.to_regprocedure(r.signature)
ORDER BY r.signature;
ROLLBACK;

-- Actions. Distinguer les RPC absentes des signatures invisibles à PostgREST.
BEGIN READ ONLY;
WITH required(signature) AS (VALUES
 ('public.p6_project_record_detail(uuid,uuid)'),
 ('public.p6_project_requirement_detail(uuid,uuid)'),
 ('p6one_delivery.governance_detail(uuid,uuid)'),
 ('p6one_delivery.project_requirement_detail(uuid,uuid)'),
 ('p6one_delivery.target_guard(uuid,text,uuid,text)'),
 ('p6one_delivery.governance_snapshot(uuid,uuid)'),
 ('p6one_delivery.project_gate_snapshot(uuid,uuid,text)'),
 ('p6one_delivery.project_closeout_unresolved(uuid,uuid)')
)
SELECT r.signature, p.oid IS NOT NULL AS present, p.proargnames,
       pg_catalog.pg_get_function_result(p.oid) AS return_type,
       p.prosecdef AS security_definer, pg_catalog.pg_get_userbyid(p.proowner) AS owner,
       p.proconfig, p.proacl, pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
       pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
       md5(pg_catalog.pg_get_functiondef(p.oid)) AS definition_md5
FROM required r LEFT JOIN pg_catalog.pg_proc p ON p.oid=pg_catalog.to_regprocedure(r.signature)
ORDER BY r.signature;
ROLLBACK;

-- Audit : comparer le catalogue à 20261014164708 et à ses deltas canoniques
-- jusqu'à 20261016150000. Aucun rejeu automatique ou ajout isolé de deux colonnes.
-- Actions : si les contrats sont présents et conformes, diagnostiquer le cache.
-- Si les RPC manquent, comparer 20261012152918 / 20261013114645 et les deltas
-- Gouvernance / Clôture 20261013062544 à 20261013222310 avant de choisir le DDL.
