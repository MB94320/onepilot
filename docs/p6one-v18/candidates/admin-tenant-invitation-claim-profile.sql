-- Expose the exact initial member profile before generating a claim code.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION p6one_admin_invite_claim.member_profile(p_plan uuid,p_modules text[])
RETURNS TABLE (required_modules text[],selected_modules text[],missing_modules text[],complete boolean)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $profile$
 WITH licensed AS (
  SELECT array_agg(DISTINCT r.module_key ORDER BY r.module_key) AS modules
  FROM public.canonical_role_permissions r
  JOIN public.canonical_module_registry m ON m.module_key=r.module_key
  JOIN public.canonical_plan_entitlements e ON e.plan_version_id=p_plan AND e.enabled AND e.entitlement_key='module.'||m.module_key
  WHERE r.role_key='member'
 ), requested AS (
  SELECT array_agg(DISTINCT module_key ORDER BY module_key) AS modules FROM unnest(p_modules) module_key
 )
 SELECT coalesce(licensed.modules,'{}'),coalesce(requested.modules,'{}'),
  ARRAY(SELECT key FROM unnest(licensed.modules) key WHERE NOT (key=ANY(coalesce(requested.modules,'{}'))) ORDER BY key),
  licensed.modules IS NOT NULL AND requested.modules IS NOT DISTINCT FROM licensed.modules
    AND NOT EXISTS(SELECT FROM public.canonical_module_registry WHERE module_key=ANY(licensed.modules) AND active IS DISTINCT FROM true)
 FROM licensed CROSS JOIN requested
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

 v_definition:=pg_get_functiondef(v_check);
 v_nl:=CASE WHEN strpos(v_definition,chr(13)||chr(10))>0 THEN chr(13)||chr(10) ELSE chr(10) END;
 v_updates:=ARRAY[
  ARRAY[$old$ v_prepared_modules text[];$old$,$new$ v_complete boolean;$new$],
  ARRAY[$old$ -- No partial membership is representable on this schema. Only the complete
 -- licensed role profile is allowed, and no implicit approval/administration.
 SELECT array_agg(DISTINCT r.module_key ORDER BY r.module_key) INTO v_target_modules
 FROM public.canonical_role_permissions r
 JOIN public.canonical_module_registry m ON m.module_key=r.module_key
 JOIN public.canonical_plan_entitlements e ON e.plan_version_id=v_plan AND e.enabled AND e.entitlement_key='module.'||m.module_key
 WHERE r.role_key='member';
 SELECT array_agg(DISTINCT key ORDER BY key) INTO v_prepared_modules FROM unnest(p_inv.module_keys) key;
 IF v_target_modules IS NULL OR v_prepared_modules IS DISTINCT FROM v_target_modules
    OR EXISTS(SELECT FROM public.canonical_module_registry m WHERE m.module_key=ANY(v_target_modules) AND m.active IS DISTINCT FROM true)
 THEN RAISE EXCEPTION 'INVITATION_PARTIAL_PROFILE_UNSUPPORTED' USING ERRCODE='42501'; END IF;$old$,$new$ SELECT profile.required_modules,profile.complete INTO v_target_modules,v_complete
 FROM p6one_admin_invite_claim.member_profile(v_plan,p_inv.module_keys) profile;
 IF v_complete IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'INVITATION_PARTIAL_PROFILE_UNSUPPORTED' USING ERRCODE='42501'; END IF;$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_updates LOOP
  IF cardinality(string_to_array(v_definition,replace(v_anchor[1],chr(10),v_nl))) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_PROFILE_CHECK_ANCHOR'; END IF;
  v_definition:=replace(v_definition,replace(v_anchor[1],chr(10),v_nl),replace(v_anchor[2],chr(10),v_nl));
 END LOOP;
 EXECUTE v_definition;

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
  IF v_plan IS NOT NULL THEN
   SELECT to_jsonb(profile) INTO v_profile FROM p6one_admin_invite_claim.member_profile(v_plan,v_inv.module_keys) profile;
   IF v_profile->>'complete'='false' THEN v_state:='unsupported'; END IF;
  END IF;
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
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_check)
     IS DISTINCT FROM '44a6b5d0a5126f47d69c5a13b396a80f'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_status)
     IS DISTINCT FROM 'c17c287b534a370941a080c16a78f750'
 THEN RAISE EXCEPTION 'ADM_INVITE_PROFILE_RESULT_DRIFT'; END IF;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
