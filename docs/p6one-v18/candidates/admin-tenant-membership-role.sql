-- Extend the existing Administration lifecycle command. No role changes are performed by this candidate.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $patch$
DECLARE
 v_command regprocedure := to_regprocedure('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)');
 v_capabilities regprocedure := to_regprocedure('public.p6_admin_membership_capabilities(uuid)');
 v_public regprocedure := to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)');
 v_authority regprocedure := to_regprocedure('p6one_admin_membership.require_authority(uuid)');
 v_original text;
 v_changed text;
 v_capabilities_sql text;
 v_before text := $before$'actions',jsonb_build_array('suspend_membership','reactivate_membership')$before$;
 v_after text := $after$'actions',jsonb_build_array('suspend_membership','reactivate_membership','set_membership_role')$after$;
 patch record;
BEGIN
 IF v_command IS NULL OR v_capabilities IS NULL OR v_public IS NULL OR v_authority IS NULL
    OR md5(pg_get_functiondef(v_public)) IS DISTINCT FROM 'c093205891bbafcf5fb9b057ec186215'
    OR md5(pg_get_functiondef(v_authority)) IS DISTINCT FROM '60ab870969d7b3a589329d376d84aaf3'
    OR EXISTS (SELECT FROM pg_proc WHERE oid IN (v_public,v_capabilities) AND prosecdef)
    OR to_regprocedure('p6one_admin.product_command(text,uuid,text,uuid,text,jsonb)') IS NOT NULL
    OR EXISTS (SELECT FROM unnest(ARRAY[v_public,v_capabilities,v_command]) AS routines(oid)
      WHERE has_function_privilege('anon',oid,'EXECUTE')
         OR has_function_privilege('service_role',oid,'EXECUTE')
         OR NOT has_function_privilege('authenticated',oid,'EXECUTE'))
 THEN RAISE EXCEPTION 'ADMIN_MEMBERSHIP_ROLE_PREREQUISITES'; END IF;
 v_original := pg_get_functiondef(v_command);
 v_changed := v_original;
 v_capabilities_sql := pg_get_functiondef(v_capabilities);
 IF md5(v_original) IS DISTINCT FROM '2da53e0d5286bc2d614fc50da2c0a64f'
    OR md5(v_capabilities_sql) IS DISTINCT FROM 'd26b5c69da8ae7557d696d1596524ee4'
 THEN RAISE EXCEPTION 'ADMIN_MEMBERSHIP_ROLE_SOURCE_DRIFT'; END IF;
 FOR patch IN SELECT * FROM (VALUES
  (1, $before$ IF p_action IS NULL OR p_action NOT IN ('suspend_membership','reactivate_membership')
 THEN RAISE EXCEPTION 'ADMIN_CUTOVER_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_target IS NULL OR p_payload IS DISTINCT FROM '{}'::jsonb
    OR p_reason IS NULL OR p_reason !~ '[^[:space:]]' OR length(p_reason)>2000
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;$before$, $after$ IF p_action IS NULL OR p_action NOT IN ('suspend_membership','reactivate_membership','set_membership_role')
 THEN RAISE EXCEPTION 'ADMIN_CUTOVER_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_target IS NULL OR p_reason IS NULL OR p_reason !~ '[^[:space:]]' OR length(p_reason)>2000
    OR (p_action<>'set_membership_role' AND p_payload IS DISTINCT FROM '{}'::jsonb)
    OR (p_action='set_membership_role' AND (
      jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
      OR p_payload IS DISTINCT FROM jsonb_build_object('role',p_payload->'role')
      OR jsonb_typeof(p_payload->'role') IS DISTINCT FROM 'string'
      OR p_payload->>'role' NOT IN ('admin','manager','member')))
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;$after$),
  (2, $before$ IF p_target IS NOT DISTINCT FROM v_owner OR v_member.role NOT IN ('manager','member','user','external')
    OR v_member.role IS NULL OR EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_target)
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;$before$, $after$ IF p_target IS NOT DISTINCT FROM v_owner
    OR v_member.role IS NULL OR EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_target)
    OR (p_action<>'set_membership_role' AND v_member.role NOT IN ('manager','member','user','external'))
    OR (p_action='set_membership_role' AND (
      v_member.role NOT IN ('admin','manager','member','user')
      OR (v_role<>'tenant_owner' AND (v_member.role='admin' OR p_payload->>'role'='admin'))))
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;$after$),
  (3, $before$ v_before := jsonb_build_object('status',v_member.status,'suspended_at',v_member.suspended_at);
 IF p_action='suspend_membership' THEN$before$, $after$ v_before := jsonb_build_object('status',v_member.status,'suspended_at',v_member.suspended_at);
 IF p_action='set_membership_role' THEN
   IF v_member.status IS DISTINCT FROM 'active' OR v_member.suspended_at IS NOT NULL
      OR v_member.role=p_payload->>'role'
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   v_before := v_before||jsonb_build_object('role',v_member.role);
   UPDATE public.organization_members SET role=p_payload->>'role'
   WHERE organization_id=p_tenant AND user_id=p_target
   RETURNING role INTO STRICT v_member.role;
 ELSIF p_action='suspend_membership' THEN$after$),
  (4, $before$   'status',v_member.status,'suspended_at',v_member.suspended_at);
 INSERT INTO public.canonical_audit_events$before$, $after$   'status',v_member.status,'suspended_at',v_member.suspended_at);
 IF p_action='set_membership_role' THEN
   v_result := v_result||jsonb_build_object('role',v_member.role);
 END IF;
 INSERT INTO public.canonical_audit_events$after$)
 ) AS anchors(sequence,old_text,new_text) ORDER BY sequence
 LOOP
   IF cardinality(string_to_array(v_changed,patch.old_text)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADMIN_MEMBERSHIP_ROLE_SOURCE_DRIFT at %',patch.sequence; END IF;
   v_changed := replace(v_changed,patch.old_text,patch.new_text);
 END LOOP;
 IF cardinality(string_to_array(v_capabilities_sql,v_before)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADMIN_MEMBERSHIP_ROLE_CAPABILITIES_DRIFT'; END IF;
 v_capabilities_sql := replace(v_capabilities_sql,v_before,v_after);

 EXECUTE v_changed;
 EXECUTE v_capabilities_sql;
END
$patch$;

NOTIFY pgrst,'reload schema';
COMMIT;
