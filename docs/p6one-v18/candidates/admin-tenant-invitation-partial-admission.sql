-- Atomically admits an existing Auth account with a proper subset of the
-- licensed member profile. Review only after all module veto consumers are active.
-- Candidate for local qualification. Deploy only after every role/grant consumer
-- enforces the membership ceiling. The SQL dependencies below are necessary
-- but do not by themselves prove coverage of all application entry points.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.check_profile(public.admin_user_invitations,boolean)')) IS DISTINCT FROM 'bcb7293716459b390137796213d9a2a4'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.bind_partial_module_ceiling(uuid,uuid,text)')) IS DISTINCT FROM 'd804dc4e5513e5b67957d4503892bda1'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.module_excluded(uuid,uuid,text)')) IS DISTINCT FROM '0fc4d06f1eb0bfa675e5a4250dd88886'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)')) IS DISTINCT FROM 'b8876148a4826030bb5e6deac0b08bed'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('p6one_finance_period.scope_allowed(uuid,text,text)')) IS DISTINCT FROM 'b89e7584940d2d0ff496e774063d65a0'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.recalculate_expense_report_totals(uuid)')) IS DISTINCT FROM '69247777c0e174436b85eddf4cfc42dd'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.recalculate_project_physical_progress(uuid)')) IS DISTINCT FROM '081915b64d1499923dcc94e29a0bdc38'
 THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_BASELINE'; END IF;
END
$preflight$;

ALTER TABLE p6one_admin_invite_claim.proofs ADD COLUMN IF NOT EXISTS partial_module_keys text[]
 CHECK (partial_module_keys IS NULL OR (cardinality(partial_module_keys) BETWEEN 1 AND 20
   AND array_position(partial_module_keys,NULL) IS NULL));

CREATE FUNCTION p6one_admin_invite_claim.partial_module_selection(
 p_tenant uuid,p_plan uuid,p_modules text[],p_actor_required boolean
)
RETURNS text[] LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $fn$
DECLARE v_profile record;
BEGIN
 SELECT * INTO STRICT v_profile FROM p6one_admin_invite_claim.member_profile(p_plan,p_modules);
 IF v_profile.compatibility IS DISTINCT FROM 'selection_mismatch'
    OR cardinality(v_profile.outside_modules) IS DISTINCT FROM 0
    OR coalesce(cardinality(v_profile.missing_modules),0)<1
    OR cardinality(v_profile.selected_modules) IS DISTINCT FROM cardinality(p_modules)
    OR coalesce(cardinality(v_profile.selected_modules),0) NOT BETWEEN 1 AND 20
    OR array_position(p_modules,NULL) IS NOT NULL
 THEN RETURN NULL; END IF;
 IF p_actor_required AND EXISTS(
   SELECT FROM public.canonical_role_permissions r
   WHERE r.role_key='member' AND r.module_key=ANY(v_profile.selected_modules)
     AND (public.p6one_authorize(p_tenant,r.module_key,'SHARE','tenant',NULL) IS DISTINCT FROM true
       OR public.p6one_authorize(p_tenant,r.module_key,r.permission_key,'tenant',NULL) IS DISTINCT FROM true)
 ) THEN RETURN NULL; END IF;
 RETURN v_profile.selected_modules;
END
$fn$;

CREATE FUNCTION p6one_admin_invite_claim.resolve_claim_profile(
 p_inv public.admin_user_invitations,p_actor_required boolean,p_allow_new_partial boolean,p_partial_modules text[]
)
RETURNS TABLE(plan_version_id uuid,partial_modules text[])
LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
DECLARE v_error text;
BEGIN
 BEGIN
  plan_version_id:=p6one_admin_invite_claim.check_profile(p_inv,p_actor_required);
  IF p_partial_modules IS NOT NULL THEN
   RAISE EXCEPTION 'INVITATION_PARTIAL_PROFILE_UNSUPPORTED' USING ERRCODE='42501';
  END IF;
  RETURN NEXT;
  RETURN;
 EXCEPTION WHEN insufficient_privilege THEN
  GET STACKED DIAGNOSTICS v_error=MESSAGE_TEXT;
  IF v_error<>'INVITATION_PARTIAL_PROFILE_UNSUPPORTED'
     OR (NOT p_allow_new_partial AND p_partial_modules IS NULL)
  THEN RAISE; END IF;
 END;

 -- The full-profile exception rolls back locks it acquired. Lock the exact
 -- subscription and version again before checking the pending selection.
 SELECT s.plan_version_id INTO plan_version_id FROM public.platform_subscriptions s
 JOIN public.platform_plan_versions v ON v.id=s.plan_version_id
 WHERE s.organization_id=p_inv.organization_id AND s.is_current AND s.status IN ('active','trialing')
 AND s.starts_at<=clock_timestamp() AND (s.ends_at IS NULL OR s.ends_at>clock_timestamp())
 AND v.effective_from<=clock_timestamp() AND (v.effective_to IS NULL OR v.effective_to>clock_timestamp())
 FOR SHARE OF s,v;
 IF plan_version_id IS NULL OR 1<>(SELECT count(*) FROM public.platform_subscriptions s
  WHERE s.organization_id=p_inv.organization_id AND s.is_current)
 THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501'; END IF;

 partial_modules:=p6one_admin_invite_claim.partial_module_selection(
  p_inv.organization_id,plan_version_id,p_inv.module_keys,false);
 IF partial_modules IS NULL OR (NOT p_allow_new_partial AND partial_modules IS DISTINCT FROM p_partial_modules)
 THEN RAISE EXCEPTION 'INVITATION_PARTIAL_PROFILE_UNSUPPORTED' USING ERRCODE='42501'; END IF;
 IF p_actor_required AND p6one_admin_invite_claim.partial_module_selection(
  p_inv.organization_id,plan_version_id,p_inv.module_keys,true) IS DISTINCT FROM partial_modules
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 RETURN NEXT;
END
$fn$;

REVOKE ALL ON FUNCTION p6one_admin_invite_claim.partial_module_selection(uuid,uuid,text[],boolean),
 p6one_admin_invite_claim.resolve_claim_profile(public.admin_user_invitations,boolean,boolean,text[])
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE v_method regprocedure;
 v_definition text;
 v_updates text[][];
 v_anchor text[];
BEGIN
 v_method:=to_regprocedure('p6one_admin_invite_claim.prepare(uuid,uuid,uuid,text)');
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.prepare(uuid,uuid,uuid,text)')) IS DISTINCT FROM 'aaa57676ca71111f4181e3412abf4a19' THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_BASELINE'; END IF;
 v_definition:=replace(pg_get_functiondef(v_method),chr(13)||chr(10),chr(10));
 v_updates:=ARRAY[
  ARRAY[$old$ v_plan uuid;$old$,$new$ v_plan uuid;
 v_partial_modules text[];$new$],
  ARRAY[$old$ v_plan:=p6one_admin_invite_claim.check_profile(v_inv,true);$old$,$new$ SELECT profile.plan_version_id,profile.partial_modules INTO STRICT v_plan,v_partial_modules
 FROM p6one_admin_invite_claim.resolve_claim_profile(v_inv,true,true,NULL) profile;$new$],
  ARRAY[$old$token_sha256,expires_at,prepared_at)$old$,$new$token_sha256,expires_at,prepared_at,partial_module_keys)$new$],
  ARRAY[$old$least(v_now+interval '30 minutes',v_inv.expires_at,v_inv.ends_at),v_now)$old$,$new$least(v_now+interval '30 minutes',v_inv.expires_at,v_inv.ends_at),v_now,v_partial_modules)$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_updates LOOP
  IF cardinality(string_to_array(v_definition,v_anchor[1])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_ANCHOR'; END IF;
  v_definition:=replace(v_definition,v_anchor[1],v_anchor[2]);
 END LOOP;
 EXECUTE v_definition;

 v_method:=to_regprocedure('p6one_admin_invite_claim.verify(uuid,uuid,text)');
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.verify(uuid,uuid,text)')) IS DISTINCT FROM 'b83d7d42164d766d8882c8754334b979' THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_BASELINE'; END IF;
 v_definition:=replace(pg_get_functiondef(v_method),chr(13)||chr(10),chr(10));
 v_updates:=ARRAY[
  ARRAY[$old$IF p6one_admin_invite_claim.check_profile(v_inv,false) IS DISTINCT FROM v_proof.plan_version_id$old$,$new$IF (SELECT profile.plan_version_id FROM p6one_admin_invite_claim.resolve_claim_profile(
      v_inv,false,false,v_proof.partial_module_keys) profile) IS DISTINCT FROM v_proof.plan_version_id$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_updates LOOP
  IF cardinality(string_to_array(v_definition,v_anchor[1])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_ANCHOR'; END IF;
  v_definition:=replace(v_definition,v_anchor[1],v_anchor[2]);
 END LOOP;
 EXECUTE v_definition;

 v_method:=to_regprocedure('p6one_admin_invite_claim.activate(uuid,uuid,text)');
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.activate(uuid,uuid,text)')) IS DISTINCT FROM 'dc55665def4e84c11dc21af9458e89a7' THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_BASELINE'; END IF;
 v_definition:=replace(pg_get_functiondef(v_method),chr(13)||chr(10),chr(10));
 v_updates:=ARRAY[
  ARRAY[$old$IF p6one_admin_invite_claim.check_profile(v_inv,true) IS DISTINCT FROM v_proof.plan_version_id$old$,$new$IF (SELECT profile.plan_version_id FROM p6one_admin_invite_claim.resolve_claim_profile(
      v_inv,true,false,v_proof.partial_module_keys) profile) IS DISTINCT FROM v_proof.plan_version_id$new$],
  ARRAY[$old$ UPDATE p6one_admin_invite_claim.proofs SET activated_at=v_now WHERE invitation_id=p_invitation;$old$,$new$ UPDATE p6one_admin_invite_claim.proofs SET activated_at=v_now WHERE invitation_id=p_invitation;
 IF v_proof.partial_module_keys IS NOT NULL THEN
  PERFORM p6one_admin_invite_claim.bind_partial_module_ceiling(p_tenant,p_invitation,p_reason);
 END IF;$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_updates LOOP
  IF cardinality(string_to_array(v_definition,v_anchor[1])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_ANCHOR'; END IF;
  v_definition:=replace(v_definition,v_anchor[1],v_anchor[2]);
 END LOOP;
 EXECUTE v_definition;

 v_method:=to_regprocedure('p6one_admin_invite_claim.read_status(uuid,uuid)');
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.read_status(uuid,uuid)')) IS DISTINCT FROM 'c53dc489fcdd64500cd87954f0539cf0' THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_BASELINE'; END IF;
 v_definition:=replace(pg_get_functiondef(v_method),chr(13)||chr(10),chr(10));
 v_updates:=ARRAY[
  ARRAY[$old$  IF v_profile->>'complete'='false' THEN v_state:='unsupported'; END IF;$old$,$new$  IF v_profile->>'compatibility'='selection_mismatch'
    AND p6one_admin_invite_claim.partial_module_selection(p_tenant,v_plan,v_inv.module_keys,true) IS NOT NULL
    AND (v_proof.invitation_id IS NULL OR v_proof.partial_module_keys IS NOT DISTINCT FROM
      p6one_admin_invite_claim.partial_module_selection(p_tenant,v_plan,v_inv.module_keys,false))
  THEN
   v_profile:=v_profile || jsonb_build_object('compatibility','partial_ceiling');
  ELSIF v_profile->>'complete'='false' OR v_proof.partial_module_keys IS NOT NULL THEN
   v_state:='unsupported';
   IF v_profile->>'complete'='true' THEN
    v_profile:=v_profile || jsonb_build_object('complete',false,'compatibility','selection_changed');
   END IF;
  END IF;$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_updates LOOP
  IF cardinality(string_to_array(v_definition,v_anchor[1])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_ANCHOR'; END IF;
  v_definition:=replace(v_definition,v_anchor[1],v_anchor[2]);
 END LOOP;
 EXECUTE v_definition;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
