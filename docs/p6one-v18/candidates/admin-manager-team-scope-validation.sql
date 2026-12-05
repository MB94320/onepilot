-- Requires the canonical team object and the current scoped Absences contract.
-- Validates a selected member's own manager team through the existing options RPC.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $contract$
DECLARE
 v_oid oid:=to_regprocedure('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)');
 v_definition text;
 v_for_existing_scope text:=$plain$ v_authority := p6one_admin_access_delegation.require_admin(p_tenant);$plain$;
 v_with_team_scope text:=$team$ v_authority := p6one_admin_access_delegation.require_admin(p_tenant);
 IF p_scope='team' THEN
  IF auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
     OR p_recipient IS NULL OR p_recipient=v_actor OR p_scope_id IS NOT NULL
     OR NOT EXISTS (SELECT FROM public.canonical_scope_registry s WHERE s.scope_key='team' AND s.resource_bound)
     OR public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL) IS NOT TRUE
  THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_recipient,'scope_key','team',
   'validated', EXISTS (
    SELECT FROM public.hr_employees e
    JOIN public.organization_members m ON m.organization_id=e.organization_id AND m.user_id=e.user_id
    WHERE e.organization_id=p_tenant AND e.user_id=p_recipient AND e.is_active
      AND m.role IN ('manager','member','user') AND m.status='active' AND m.suspended_at IS NULL
      AND m.revoked_at IS NULL AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
      AND NOT EXISTS (SELECT FROM public.platform_superadmins a WHERE a.user_id=p_recipient)
      AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,'resources')
      AND p6one_admin_access_delegation.business_object_exists(p_tenant,'active_manager_team',e.id)
      AND public.p6one_authorize(p_tenant,'resources','READ','team',e.id) IS TRUE
   ));
 END IF;$team$;
BEGIN
 IF NOT EXISTS (SELECT FROM public.canonical_scope_registry WHERE scope_key='team' AND resource_bound)
    OR NOT EXISTS (SELECT FROM pg_proc WHERE oid=v_oid AND proowner='postgres'::regrole AND md5(prosrc)='b3a2d7f5c0cc258e97496f330260416f')
 THEN RAISE EXCEPTION 'ADM_MANAGER_TEAM_VALIDATION_BASELINE_DRIFT'; END IF;
 v_definition:=pg_get_functiondef(v_oid);
 IF cardinality(string_to_array(v_definition,v_for_existing_scope)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_MANAGER_TEAM_VALIDATION_ANCHOR_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_for_existing_scope,v_with_team_scope);
 IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=v_oid AND md5(prosrc)='e2ddfa98026a8f19d195dac6d8ba63da')
 THEN RAISE EXCEPTION 'ADM_MANAGER_TEAM_VALIDATION_RESULT_DRIFT'; END IF;
END $contract$;
COMMIT;
