-- Rollback routing only. Revoke active and scheduled billing delegations first.
-- Drafts, official references, snapshots and audit events are retained.
BEGIN;
DO $preflight$
BEGIN
 IF EXISTS (
   SELECT FROM public.platform_access_grants grant_row
   WHERE grant_row.module_key='finance' AND grant_row.effect='allow' AND grant_row.status='active'
     AND grant_row.archived_at IS NULL AND grant_row.suspended_at IS NULL
     AND grant_row.ends_at>statement_timestamp()
     AND starts_with(grant_row.justification,'Temporary DEMO Finance recipe ')
 ) THEN RAISE EXCEPTION 'BILLING_TEMPORARY_REVOKE_DELEGATIONS_FIRST' USING ERRCODE='42501'; END IF;
 IF to_regclass('p6one_demo_finance_recipe.grant_batches') IS NOT NULL THEN
   IF EXISTS (
     SELECT FROM p6one_demo_finance_recipe.grant_batches batch
     WHERE batch.revoked_at IS NULL AND batch.ends_at>statement_timestamp()
   ) THEN RAISE EXCEPTION 'BILLING_TEMPORARY_REVOKE_DELEGATIONS_FIRST' USING ERRCODE='42501'; END IF;
 END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION public.p6one_billing_document_draft_save(p_tenant uuid,p_id uuid,p_expected_version integer,p_draft jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.save(p_tenant,p_id,p_expected_version,p_draft)
$body$;
CREATE OR REPLACE FUNCTION public.p6one_billing_document_draft_get(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.get_draft(p_tenant,p_id)
$body$;
CREATE OR REPLACE FUNCTION public.p6one_billing_document_issue_bl(p_tenant uuid,p_id uuid,p_expected_version integer)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.issue_bl(p_tenant,p_id,p_expected_version)
$body$;
CREATE OR REPLACE FUNCTION public.p6one_billing_document_bl_snapshot(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.read_bl_snapshot(p_tenant,p_id)
$body$;
CREATE OR REPLACE FUNCTION public.p6one_billing_document_bl_issue_state(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.bl_issue_state(p_tenant,p_id)
$body$;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.save(uuid,uuid,integer,jsonb),p6one_billing_drafts.get_draft(uuid,uuid),
 p6one_billing_drafts.issue_bl(uuid,uuid,integer),p6one_billing_drafts.read_bl_snapshot(uuid,uuid),
 p6one_billing_drafts.bl_issue_state(uuid,uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION p6one_billing_drafts.scoped_save(uuid,uuid,integer,jsonb),p6one_billing_drafts.scoped_get_draft(uuid,uuid),
 p6one_billing_drafts.scoped_issue_bl(uuid,uuid,integer),p6one_billing_drafts.scoped_read_bl_snapshot(uuid,uuid),
 p6one_billing_drafts.scoped_bl_issue_state(uuid,uuid) FROM authenticated;
COMMIT;
