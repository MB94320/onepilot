-- Restore the prior exact membership commands and projection. Role changes and audit are retained.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)');
 v_members regprocedure:=to_regprocedure('p6one_admin_organization_members.read_page(uuid,uuid)');
 v_entry regprocedure:=to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)');
 v_definition text;
 v_read_from constant text:=$anchor$  SELECT m.user_id,m.role,m.ends_at,
   coalesce(m.role IN ('member','admin') AND m.status='active' AND m.starts_at<=v_now
    AND (m.ends_at IS NULL OR m.ends_at>v_now) AND m.revoked_at IS NULL AND m.suspended_at IS NULL
    AND EXISTS(SELECT FROM public.organizations o WHERE o.id=m.organization_id AND o.owner_user_id IS DISTINCT FROM m.user_id)
    AND p6one_admin_company_administrator.eligible_account(m.user_id,v_now),false) AS can_manage_administrator,
   CASE$anchor$;
 v_read_to constant text:=$anchor$  SELECT m.user_id,m.role,m.ends_at,CASE$anchor$;
 patch record;
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '34236b1d0bc9935b3c50554cb57cd1c9'
  OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_entry) IS DISTINCT FROM '20ff5d888294c81041c035c453245930'
  OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_members) IS DISTINCT FROM 'f8583c9649899f2294efcfb2d9684e9d'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_ROLE_COMMAND_BASELINE_DRIFT'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 FOR patch IN SELECT * FROM (VALUES
  (1, $anchor$ v_context := jsonb_build_object('actor',v_actor,'scope',p_scope,'authority_source',v_role,
   'active_context',CASE WHEN p_scope='platform' THEN NULL ELSE p_tenant END,'target_tenant',p_tenant);
 IF p_scope='platform' THEN v_context:=v_context||jsonb_build_object('session_id',v_platform_session); END IF;
 v_result := jsonb_build_object$anchor$, $anchor$ v_context := jsonb_build_object('actor',v_actor,'scope','tenant','authority_source',v_role,
   'active_context',p_tenant,'target_tenant',p_tenant);
 v_result := jsonb_build_object$anchor$),
  (2, $anchor$   IF p_scope='platform' AND v_member.role IS DISTINCT FROM p_payload->>'expected_role'
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   v_before := v_before||jsonb_build_object('role',v_member.role);
   UPDATE public.organization_members SET role=p_payload->>'role'$anchor$, $anchor$   v_before := v_before||jsonb_build_object('role',v_member.role);
   UPDATE public.organization_members SET role=p_payload->>'role'$anchor$),
  (3, $anchor$      OR (p_scope='tenant' AND v_role<>'tenant_owner' AND (v_member.role='admin' OR p_payload->>'role'='admin'))))$anchor$, $anchor$      OR (v_role<>'tenant_owner' AND (v_member.role='admin' OR p_payload->>'role'='admin'))))$anchor$),
  (4, $anchor$ IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 ELSE
   IF NOT p6one_admin_organization_designation.governed_company(p_tenant)
   THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
   PERFORM FROM auth.users u WHERE u.id=p_target FOR SHARE OF u;
   IF NOT FOUND OR NOT p6one_admin_company_administrator.eligible_account(p_target,v_now)
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 END IF;

 SELECT * INTO v_member$anchor$, $anchor$ IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 SELECT * INTO v_member$anchor$),
  (5, $anchor$ IF p_scope='tenant' THEN
 PERFORM 1 FROM public.organization_members
 WHERE organization_id=p_tenant AND user_id=v_actor$anchor$, $anchor$ PERFORM 1 FROM public.organization_members
 WHERE organization_id=p_tenant AND user_id=v_actor$anchor$),
  (6, $anchor$ IF p_scope='platform' THEN
   IF auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
   THEN RAISE EXCEPTION 'FOUNDER_DEMO_REQUIRED' USING ERRCODE='42501'; END IF;
   v_platform_session:=p6one_admin_organization_designation.require_session();
   IF NOT p6one_admin_organization_designation.governed_company(p_tenant)
   THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
   v_role:='platform_superadmin';
 ELSE
   v_role:=p6one_admin_membership.require_authority(p_tenant);
 END IF;$anchor$, $anchor$ v_role := p6one_admin_membership.require_authority(p_tenant);$anchor$),
  (7, $anchor$      OR (p_scope='tenant' AND p_payload IS DISTINCT FROM jsonb_build_object('role',p_payload->'role'))
      OR (p_scope='platform' AND (
        p_payload IS DISTINCT FROM jsonb_build_object('role',p_payload->'role','expected_role',p_payload->'expected_role')
        OR jsonb_typeof(p_payload->'expected_role') IS DISTINCT FROM 'string'
        OR p_payload->>'role' NOT IN ('member','admin') OR p_payload->>'expected_role' NOT IN ('member','admin')
        OR p_payload->>'expected_role'=p_payload->>'role' OR length(btrim(p_reason)) NOT BETWEEN 12 AND 500))$anchor$, $anchor$      OR p_payload IS DISTINCT FROM jsonb_build_object('role',p_payload->'role')$anchor$),
  (8, $anchor$ IF p_scope='platform' AND p_action IS DISTINCT FROM 'set_membership_role'
 THEN RAISE EXCEPTION 'ADMIN_CUTOVER_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN$anchor$, $anchor$ IF p_action IS NULL OR p_action NOT IN$anchor$),
  (9, $anchor$ IF p_scope IS NULL OR p_scope NOT IN ('tenant','platform') OR p_tenant IS NULL$anchor$, $anchor$ IF p_scope IS DISTINCT FROM 'tenant' OR p_tenant IS NULL$anchor$),
  (10, $anchor$ v_context jsonb;
 v_platform_session uuid;
BEGIN$anchor$, $anchor$ v_context jsonb;
BEGIN$anchor$)
 ) AS changes(sequence,previous,revised) ORDER BY sequence
 LOOP
  IF cardinality(string_to_array(v_definition,patch.previous)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_ROLE_COMMAND_ANCHOR_DRIFT %',patch.sequence; END IF;
  v_definition:=replace(v_definition,patch.previous,patch.revised);
 END LOOP;
 EXECUTE v_definition;
 v_definition:=pg_get_functiondef(v_members);
 IF cardinality(string_to_array(v_definition,v_read_from)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_ROLE_READ_ANCHOR_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_read_from,v_read_to);
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '0da24bebeff772dd7ce4e72b48181e3c'
  OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_members) IS DISTINCT FROM '919686691d25a5d6eb4b32d2ddd96339'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_ROLE_COMMAND_RESULT_DRIFT'; END IF;
END
$patch$;
DROP FUNCTION p6one_admin_company_administrator.eligible_account(uuid,timestamptz);
DROP SCHEMA p6one_admin_company_administrator;
NOTIFY pgrst,'reload schema';
COMMIT;
