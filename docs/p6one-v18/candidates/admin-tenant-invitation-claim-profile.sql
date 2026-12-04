-- Compare the exact initial member profile before generating a claim code. The mutation guard is unchanged.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION p6one_admin_invite_claim.member_profile(p_plan uuid,p_modules text[])
RETURNS TABLE (required_modules text[],selected_modules text[],missing_modules text[],outside_modules text[],complete boolean,compatibility text)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $profile$
 WITH licensed AS (
  SELECT array_agg(DISTINCT r.module_key ORDER BY r.module_key) AS modules,
   bool_and(m.active IS TRUE AND r.permission_key IN ('READ','WRITE')) AS representable
  FROM public.canonical_role_permissions r
  JOIN public.canonical_module_registry m ON m.module_key=r.module_key
  JOIN public.canonical_plan_entitlements e ON e.plan_version_id=p_plan AND e.enabled AND e.entitlement_key='module.'||m.module_key
  WHERE r.role_key='member'
 ), requested AS (
  SELECT array_agg(DISTINCT module_key ORDER BY module_key) AS modules FROM unnest(p_modules) module_key
 ), comparison AS (
  SELECT coalesce(licensed.modules,'{}') AS required, coalesce(requested.modules,'{}') AS selected,
   CASE WHEN p_plan IS NULL THEN 'licence_unavailable'
    WHEN licensed.representable IS DISTINCT FROM true THEN 'role_profile_unavailable'
    WHEN requested.modules IS DISTINCT FROM licensed.modules THEN 'selection_mismatch'
    ELSE 'complete' END AS compatibility
  FROM licensed CROSS JOIN requested
 )
 SELECT required,selected,
  ARRAY(SELECT key FROM unnest(required) key WHERE NOT (key=ANY(selected)) ORDER BY key),
  ARRAY(SELECT key FROM unnest(selected) key WHERE NOT (key=ANY(required)) ORDER BY key),
  compatibility='complete',compatibility
 FROM comparison
$profile$;

REVOKE ALL ON FUNCTION p6one_admin_invite_claim.member_profile(uuid,text[]) FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE
 v_check regprocedure:=to_regprocedure('p6one_admin_invite_claim.check_profile(public.admin_user_invitations,boolean)');
 v_status regprocedure:=to_regprocedure('p6one_admin_invite_claim.read_status(uuid,uuid)');
 v_definition text;
 v_updates text[][]; v_anchor text[];
 v_nl text;
BEGIN
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_check)
     IS DISTINCT FROM 'bcb7293716459b390137796213d9a2a4'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_status)
     IS DISTINCT FROM '6e97e387dfa21fe9266fbd4d9cfde42b'
 THEN RAISE EXCEPTION 'ADM_INVITE_PROFILE_BASELINE_DRIFT'; END IF;
 v_definition:=pg_get_functiondef(v_status);
 v_nl:=CASE WHEN strpos(v_definition,chr(13)||chr(10))>0 THEN chr(13)||chr(10) ELSE chr(10) END;
 v_updates:=ARRAY[
  ARRAY[$old$ v_state text;$old$,$new$ v_state text;
 v_plan uuid;
 v_profile jsonb;$new$],
  ARRAY[$old$ RETURN jsonb_build_object('organization_id',p_tenant,'invitation_id',p_invitation,
   'state',v_state,'expires_at',v_proof.expires_at);$old$,$new$ IF v_state IN ('unprepared','awaiting_verification','verified') THEN
  SELECT s.plan_version_id INTO v_plan FROM public.platform_subscriptions s
  JOIN public.platform_plan_versions v ON v.id=s.plan_version_id
  WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('active','trialing')
  AND s.starts_at<=statement_timestamp() AND (s.ends_at IS NULL OR s.ends_at>statement_timestamp())
  AND v.effective_from<=statement_timestamp() AND (v.effective_to IS NULL OR v.effective_to>statement_timestamp())
  AND 1=(SELECT count(*) FROM public.platform_subscriptions current_plan WHERE current_plan.organization_id=p_tenant AND current_plan.is_current);
  SELECT to_jsonb(profile) INTO v_profile FROM p6one_admin_invite_claim.member_profile(v_plan,v_inv.module_keys) profile;
  IF v_plan IS NOT NULL AND v_proof.plan_version_id IS NOT NULL AND v_plan<>v_proof.plan_version_id THEN
   v_profile:=v_profile || jsonb_build_object('complete',false,'compatibility','plan_changed');
  END IF;
  IF v_profile->>'complete'='false' THEN v_state:='unsupported'; END IF;
 END IF;
 RETURN jsonb_build_object('organization_id',p_tenant,'invitation_id',p_invitation,
   'state',v_state,'expires_at',v_proof.expires_at)
   || CASE WHEN v_profile IS NOT NULL THEN jsonb_build_object('profile',v_profile) ELSE '{}'::jsonb END;$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_updates LOOP
  IF cardinality(string_to_array(v_definition,replace(v_anchor[1],chr(10),v_nl))) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_PROFILE_STATUS_ANCHOR'; END IF;
  v_definition:=replace(v_definition,replace(v_anchor[1],chr(10),v_nl),replace(v_anchor[2],chr(10),v_nl));
 END LOOP;
 EXECUTE v_definition;
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_status)
     IS DISTINCT FROM 'c53dc489fcdd64500cd87954f0539cf0'
 THEN RAISE EXCEPTION 'ADM_INVITE_PROFILE_RESULT_DRIFT'; END IF;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
