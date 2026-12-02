-- Local integration candidate. Install only after finance-billing-object-scope.sql.
-- A temporary Finance grant is an active, unexpired platform allow covering
-- finance.billing (including all submodules) with a finite ending date.
-- Accounts that do not have such a delegation use the unchanged billing bodies.
BEGIN;

CREATE FUNCTION p6one_billing_drafts.billing_temporary_grant_active(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT EXISTS (
   SELECT FROM public.platform_access_grants grant_row
   WHERE grant_row.organization_id=p_tenant AND grant_row.module_key='finance'
     AND grant_row.effect='allow' AND grant_row.status='active'
     AND grant_row.archived_at IS NULL AND grant_row.suspended_at IS NULL
     AND grant_row.starts_at<=statement_timestamp() AND grant_row.ends_at>statement_timestamp()
     AND (grant_row.user_id=auth.uid() OR grant_row.employee_id=public.current_hr_employee_id(p_tenant))
     AND (coalesce(cardinality(grant_row.submodule_keys),0)=0 OR 'finance.billing'=ANY(grant_row.submodule_keys))
 )
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.billing_temporary_grant_active(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- A Finance billing delegation must not unlock an unprotected, directly
-- callable period command or a successor billing RPC outside this lot.
CREATE FUNCTION p6one_billing_drafts.billing_temporary_surface_closed()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT NOT EXISTS (
   SELECT FROM pg_proc proc JOIN pg_namespace ns ON ns.oid=proc.pronamespace
   WHERE ns.nspname='public' AND proc.proname IN (
     'p6_finance_period_command','p6one_billing_document_issue_bdf','p6one_billing_document_bdf_issue_state',
     'p6one_billing_document_bdf_snapshot','p6one_billing_document_attest_bl_acceptance',
     'p6one_billing_document_bl_availability','p6one_billing_document_bl_acceptance_proofs')
   AND (has_function_privilege('authenticated',proc.oid,'EXECUTE')
     OR has_function_privilege('anon',proc.oid,'EXECUTE'))
 ) AND NOT EXISTS (
   SELECT FROM pg_class relation JOIN pg_namespace ns ON ns.oid=relation.relnamespace
   CROSS JOIN (VALUES('authenticated'),('anon')) exposed(role_name)
   WHERE ns.nspname='public' AND relation.relname='project_financial_periods'
     AND (has_any_column_privilege(exposed.role_name,relation.oid,'INSERT')
       OR has_any_column_privilege(exposed.role_name,relation.oid,'UPDATE')
       OR has_table_privilege(exposed.role_name,relation.oid,'DELETE'))
 )
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.billing_temporary_surface_closed() FROM PUBLIC, anon, authenticated, service_role;

DO $preflight$
DECLARE
 v_names text[]:=ARRAY[
   'p6one_billing_drafts.save(uuid,uuid,integer,jsonb)','p6one_billing_drafts.get_draft(uuid,uuid)',
   'p6one_billing_drafts.issue_bl(uuid,uuid,integer)','p6one_billing_drafts.read_bl_snapshot(uuid,uuid)',
   'p6one_billing_drafts.bl_issue_state(uuid,uuid)'];
 v_name text;
 v_rpc regprocedure;
BEGIN
 IF p6one_billing_drafts.billing_temporary_surface_closed() IS NOT TRUE THEN
   RAISE EXCEPTION 'BILLING_TEMPORARY_PERIOD_OR_SUCCESSOR_RPC_EXPOSED' USING ERRCODE='42501';
 END IF;
 FOREACH v_name IN ARRAY v_names LOOP
   v_rpc:=to_regprocedure(v_name);
   IF v_rpc IS NULL OR has_function_privilege('authenticated',v_rpc,'EXECUTE') IS NOT TRUE
     OR has_function_privilege('anon',v_rpc,'EXECUTE') IS NOT FALSE
     OR has_function_privilege('service_role',v_rpc,'EXECUTE') IS NOT FALSE
   THEN RAISE EXCEPTION 'BILLING_TEMPORARY_PRIVATE_RPC_CONTRACT_CHANGED'; END IF;
 END LOOP;
END
$preflight$;

CREATE FUNCTION p6one_billing_drafts.billing_temporary_document_allowed(p_tenant uuid,p_action text,p_document jsonb)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
DECLARE
 v_client uuid;
 v_header_project uuid;
 v_projects uuid[];
 v_orders uuid[];
BEGIN
 IF p6one_billing_drafts.billing_temporary_surface_closed() IS NOT TRUE THEN RETURN false; END IF;
 IF jsonb_typeof(p_document) IS DISTINCT FROM 'object' OR jsonb_typeof(p_document->'lines') IS DISTINCT FROM 'array'
 THEN RETURN false; END IF;
 IF jsonb_array_length(p_document->'lines') NOT BETWEEN 1 AND 200
   OR EXISTS (SELECT FROM jsonb_array_elements(p_document->'lines') item WHERE jsonb_typeof(item)<>'object')
 THEN RETURN false; END IF;

 v_client:=nullif(p_document->>'clientId','')::uuid;
 v_header_project:=nullif(p_document->>'projectId','')::uuid;
 SELECT array_agg(DISTINCT id) FILTER (WHERE id IS NOT NULL) INTO v_projects
 FROM (SELECT v_header_project AS id
       UNION ALL SELECT nullif(item->>'projectId','')::uuid FROM jsonb_array_elements(p_document->'lines') item) projects;
 SELECT array_agg(DISTINCT id) FILTER (WHERE id IS NOT NULL) INTO v_orders
 FROM (SELECT nullif(item->>'orderId','')::uuid AS id FROM jsonb_array_elements(p_document->'lines') item) orders;
 v_projects:=coalesce(v_projects,ARRAY[]::uuid[]);
 v_orders:=coalesce(v_orders,ARRAY[]::uuid[]);

 IF p_action IS DISTINCT FROM 'APPROVE' THEN
   RETURN p6one_billing_drafts.finance_billing_objects_allowed(p_tenant,p_action,v_client,v_projects,v_orders);
 END IF;

 -- Existing ROLE APPROVE is mandatory. Explicit READ identifies the assets;
 -- no APPROVE allow at object level is needed or created by this candidate.
 RETURN public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE
   AND p6one_billing_drafts.finance_billing_objects_allowed(p_tenant,'READ',v_client,v_projects,v_orders) IS TRUE
   AND NOT EXISTS (
     SELECT FROM public.canonical_access_grants grant_row
     WHERE grant_row.organization_id=p_tenant AND grant_row.user_id=auth.uid()
       AND grant_row.module_key='finance' AND grant_row.permission_key='APPROVE'
       AND grant_row.effect='deny' AND grant_row.revoked_at IS NULL
       AND grant_row.starts_at<=statement_timestamp()
       AND (grant_row.ends_at IS NULL OR grant_row.ends_at>statement_timestamp())
       AND ((grant_row.scope_key='client' AND (grant_row.scope_id IS NULL OR grant_row.scope_id=v_client))
         OR (grant_row.scope_key='project' AND cardinality(v_projects)>0
           AND (grant_row.scope_id IS NULL OR grant_row.scope_id=ANY(v_projects)))
         OR (grant_row.scope_key='contract' AND cardinality(v_orders)>0
           AND (grant_row.scope_id IS NULL OR grant_row.scope_id=ANY(v_orders))))
   );
EXCEPTION WHEN invalid_text_representation THEN RETURN false;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.billing_temporary_document_allowed(uuid,text,jsonb) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_billing_drafts.scoped_save(p_tenant uuid,p_id uuid,p_expected_version integer,p_draft jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_before jsonb;
BEGIN
 IF p6one_billing_drafts.billing_temporary_grant_active(p_tenant) THEN
   IF p6one_billing_drafts.billing_temporary_document_allowed(p_tenant,'WRITE',p_draft) IS NOT TRUE THEN
     RAISE EXCEPTION 'BILLING_TEMPORARY_OBJECT_DENIED' USING ERRCODE='42501';
   END IF;
   IF p_id IS NOT NULL THEN
     PERFORM 1 FROM public.finance_billing_document_drafts
     WHERE organization_id=p_tenant AND id=p_id AND created_by=auth.uid() FOR UPDATE;
     v_before:=p6one_billing_drafts.get_draft(p_tenant,p_id);
     IF p6one_billing_drafts.billing_temporary_document_allowed(p_tenant,'WRITE',v_before) IS NOT TRUE THEN
       RAISE EXCEPTION 'BILLING_TEMPORARY_OBJECT_DENIED' USING ERRCODE='42501';
     END IF;
   END IF;
 END IF;
 RETURN p6one_billing_drafts.save(p_tenant,p_id,p_expected_version,p_draft);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.scoped_save(uuid,uuid,integer,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.scoped_save(uuid,uuid,integer,jsonb) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.scoped_get_draft(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_document jsonb:=p6one_billing_drafts.get_draft(p_tenant,p_id);
BEGIN
 IF p6one_billing_drafts.billing_temporary_grant_active(p_tenant)
   AND p6one_billing_drafts.billing_temporary_document_allowed(p_tenant,'READ',v_document) IS NOT TRUE
 THEN RAISE EXCEPTION 'BILLING_TEMPORARY_OBJECT_DENIED' USING ERRCODE='42501'; END IF;
 RETURN v_document;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.scoped_get_draft(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.scoped_get_draft(uuid,uuid) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.scoped_issue_bl(p_tenant uuid,p_id uuid,p_expected_version integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_document jsonb;
BEGIN
 IF p6one_billing_drafts.billing_temporary_grant_active(p_tenant) THEN
   PERFORM 1 FROM public.finance_billing_document_drafts
   WHERE organization_id=p_tenant AND id=p_id AND created_by=auth.uid() FOR UPDATE;
   v_document:=p6one_billing_drafts.get_draft(p_tenant,p_id);
   IF p6one_billing_drafts.billing_temporary_document_allowed(p_tenant,'APPROVE',v_document) IS NOT TRUE THEN
     RAISE EXCEPTION 'BILLING_TEMPORARY_OBJECT_DENIED' USING ERRCODE='42501';
   END IF;
 END IF;
 RETURN p6one_billing_drafts.issue_bl(p_tenant,p_id,p_expected_version);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.scoped_issue_bl(uuid,uuid,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.scoped_issue_bl(uuid,uuid,integer) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.scoped_read_bl_snapshot(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_snapshot jsonb:=p6one_billing_drafts.read_bl_snapshot(p_tenant,p_id);
BEGIN
 IF p6one_billing_drafts.billing_temporary_grant_active(p_tenant)
   AND p6one_billing_drafts.billing_temporary_document_allowed(p_tenant,'EXPORT',v_snapshot) IS NOT TRUE
 THEN RAISE EXCEPTION 'BILLING_TEMPORARY_OBJECT_DENIED' USING ERRCODE='42501'; END IF;
 RETURN v_snapshot;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.scoped_read_bl_snapshot(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.scoped_read_bl_snapshot(uuid,uuid) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.scoped_bl_issue_state(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_state jsonb;
 v_document jsonb;
BEGIN
 IF NOT p6one_billing_drafts.billing_temporary_grant_active(p_tenant) THEN
   RETURN p6one_billing_drafts.bl_issue_state(p_tenant,p_id);
 END IF;
 v_document:=p6one_billing_drafts.scoped_get_draft(p_tenant,p_id);
 v_state:=p6one_billing_drafts.bl_issue_state(p_tenant,p_id);
 IF v_state->'canIssue'='true'::jsonb
   AND p6one_billing_drafts.billing_temporary_document_allowed(p_tenant,'APPROVE',v_document) IS NOT TRUE
 THEN RETURN jsonb_set(v_state,'{canIssue}','false'::jsonb); END IF;
 RETURN v_state;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.scoped_bl_issue_state(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.scoped_bl_issue_state(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.p6one_billing_document_draft_save(p_tenant uuid,p_id uuid,p_expected_version integer,p_draft jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.scoped_save(p_tenant,p_id,p_expected_version,p_draft)
$body$;
CREATE OR REPLACE FUNCTION public.p6one_billing_document_draft_get(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.scoped_get_draft(p_tenant,p_id)
$body$;
CREATE OR REPLACE FUNCTION public.p6one_billing_document_issue_bl(p_tenant uuid,p_id uuid,p_expected_version integer)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.scoped_issue_bl(p_tenant,p_id,p_expected_version)
$body$;
CREATE OR REPLACE FUNCTION public.p6one_billing_document_bl_snapshot(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.scoped_read_bl_snapshot(p_tenant,p_id)
$body$;
CREATE OR REPLACE FUNCTION public.p6one_billing_document_bl_issue_state(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.scoped_bl_issue_state(p_tenant,p_id)
$body$;
REVOKE EXECUTE ON FUNCTION p6one_billing_drafts.save(uuid,uuid,integer,jsonb),p6one_billing_drafts.get_draft(uuid,uuid),
 p6one_billing_drafts.issue_bl(uuid,uuid,integer),p6one_billing_drafts.read_bl_snapshot(uuid,uuid),
 p6one_billing_drafts.bl_issue_state(uuid,uuid) FROM authenticated;
COMMIT;
