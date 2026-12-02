BEGIN;

-- Candidate only. This adds no role permission and writes no grants.
CREATE FUNCTION p6one_finance_period.exact_bl_export_allowed(p_tenant uuid,p_id uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
 v_actor uuid := auth.uid();
 v_employee uuid;
 v_draft jsonb;
BEGIN
 IF v_actor IS NULL OR p_tenant IS NULL OR p_id IS NULL
    OR public.is_platform_superadmin() IS NOT FALSE THEN
   RETURN false;
 END IF;
 BEGIN
   PERFORM p6one_session_read.require_active(true);
 EXCEPTION WHEN insufficient_privilege THEN RETURN false;
 END;
 IF public.is_organization_member(p_tenant) IS NOT TRUE
    OR public.current_organization_role(p_tenant) IS NULL
    OR public.current_organization_role(p_tenant) NOT IN ('tenant_owner','tenant_admin','manager','member')
    OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE THEN
   RETURN false;
 END IF;
 v_employee := public.current_hr_employee_id(p_tenant);

 IF NOT EXISTS (
   SELECT FROM public.platform_access_grants g
   WHERE g.organization_id=p_tenant AND (g.user_id=v_actor OR (g.user_id IS NULL AND g.employee_id=v_employee))
     AND g.module_key='finance' AND g.effect='allow' AND g.status='active'
     AND g.archived_at IS NULL AND g.suspended_at IS NULL
     AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
     AND 'finance.billing'=ANY(g.submodule_keys) AND g.can_export IS TRUE
     AND (coalesce(cardinality(g.action_keys),0)=0 OR 'export'=ANY(g.action_keys))
 ) OR EXISTS (
   SELECT FROM public.platform_access_grants g
   WHERE g.organization_id=p_tenant AND (g.user_id=v_actor OR g.employee_id=v_employee)
     AND g.module_key='finance' AND g.effect='deny' AND g.status='active'
     AND g.archived_at IS NULL AND g.suspended_at IS NULL
     AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
     AND (coalesce(cardinality(g.submodule_keys),0)=0 OR 'finance.billing'=ANY(g.submodule_keys))
     AND (coalesce(cardinality(g.action_keys),0)=0 OR g.action_keys && ARRAY['view','export'])
 ) THEN
   RETURN false;
 END IF;

 BEGIN
   v_draft := p6one_billing_drafts.get_draft(p_tenant,p_id);
 EXCEPTION WHEN insufficient_privilege OR no_data_found THEN RETURN false;
 END;
 IF v_draft->>'kind' IS DISTINCT FROM 'bl' OR NOT EXISTS (
   SELECT FROM public.external_organizations p
   WHERE p.organization_id=p_tenant AND p.id=(v_draft->>'clientId')::uuid
     AND public.p6_commerce_party_visible(p_tenant,p.id,p.roles)
 ) THEN
   RETURN false;
 END IF;

 IF NOT EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor
     AND g.module_key='finance' AND g.permission_key='EXPORT'
     AND g.scope_key='document' AND g.scope_id=p_id
     AND g.effect='allow' AND g.revoked_at IS NULL
     AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp()
 ) THEN
   RETURN false;
 END IF;

 IF EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor
     AND g.module_key='finance' AND g.permission_key IN ('READ','EXPORT')
     AND g.effect='deny' AND g.revoked_at IS NULL
     AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
     AND ((g.scope_key='tenant' AND g.scope_id IS NULL)
       OR (g.scope_key='document' AND (g.scope_id IS NULL OR g.scope_id=p_id))
       OR (g.scope_key='project' AND (g.scope_id IS NULL OR g.scope_id::text=v_draft->>'projectId'
         OR EXISTS (SELECT FROM jsonb_array_elements(v_draft->'lines') p WHERE p->>'projectId'=g.scope_id::text))))
 ) THEN
   RETURN false;
 END IF;

 RETURN EXISTS (
   SELECT FROM p6one_billing_drafts.issued_references receipt
   JOIN p6one_billing_drafts.issued_snapshots snap USING (organization_id,reference)
   WHERE receipt.organization_id=p_tenant AND receipt.draft_id=p_id AND receipt.document_type='bl'
 );
END
$fn$;
REVOKE ALL ON FUNCTION p6one_finance_period.exact_bl_export_allowed(uuid,uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_period.exact_bl_export_allowed(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_finance_bl_export_authorized(p_tenant uuid,p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog
RETURN p6one_finance_period.exact_bl_export_allowed(p_tenant,p_id);
REVOKE ALL ON FUNCTION public.p6one_finance_bl_export_authorized(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_bl_export_authorized(uuid,uuid) TO authenticated;

DO $snapshot_guard$
DECLARE
 original text := pg_get_functiondef(to_regprocedure('p6one_billing_drafts.read_bl_snapshot(uuid,uuid)'));
 legacy constant text := $guard$public.p6one_authorize(p_tenant,'finance','EXPORT') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.billing','export') IS NOT TRUE$guard$;
 replacement constant text := $guard$p6one_finance_period.exact_bl_export_allowed(p_tenant,p_id) IS NOT TRUE$guard$;
BEGIN
 IF original IS NULL OR (length(original)-length(replace(original,legacy,'')))<>length(legacy)
    OR position('p6one_billing_drafts.get_draft(p_tenant,p_id)' IN original)=0
    OR position('public.p6_commerce_party_visible' IN original)=0 THEN
   RAISE EXCEPTION 'BILLING_BL_EXPORT_CONTRACT_CHANGED';
 END IF;
 EXECUTE replace(original,legacy,replacement);
END
$snapshot_guard$;

COMMIT;
