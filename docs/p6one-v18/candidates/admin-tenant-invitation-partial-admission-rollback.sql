-- Retain historical receipts and every recorded ceiling. Keep the module veto
-- dependencies active while memberships admitted with a partial profile exist.
-- Candidate for local qualification. Deploy only after every role/grant consumer
-- enforces the membership ceiling. The SQL dependencies below are necessary
-- but do not by themselves prove coverage of all application entry points.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

LOCK TABLE p6one_admin_invite_claim.proofs IN ACCESS EXCLUSIVE MODE;
DO $preflight$
BEGIN
 IF EXISTS(SELECT FROM p6one_admin_invite_claim.proofs
   WHERE partial_module_keys IS NOT NULL AND activated_at IS NULL AND expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_PARTIAL_PROOF_OPEN'; END IF;
END
$preflight$;

DO $patch$
DECLARE v_method regprocedure;
 v_definition text;
 v_updates text[][];
 v_anchor text[];
BEGIN
 v_method:=to_regprocedure('p6one_admin_invite_claim.prepare(uuid,uuid,uuid,text)');
 v_definition:=replace(pg_get_functiondef(v_method),chr(13)||chr(10),chr(10));
 v_updates:=ARRAY[
  ARRAY[$old$ v_plan uuid;
 v_partial_modules text[];$old$,$new$ v_plan uuid;$new$],
  ARRAY[$old$ SELECT profile.plan_version_id,profile.partial_modules INTO STRICT v_plan,v_partial_modules
 FROM p6one_admin_invite_claim.resolve_claim_profile(v_inv,true,true,NULL) profile;$old$,$new$ v_plan:=p6one_admin_invite_claim.check_profile(v_inv,true);$new$],
  ARRAY[$old$token_sha256,expires_at,prepared_at,partial_module_keys)$old$,$new$token_sha256,expires_at,prepared_at)$new$],
  ARRAY[$old$least(v_now+interval '30 minutes',v_inv.expires_at,v_inv.ends_at),v_now,v_partial_modules)$old$,$new$least(v_now+interval '30 minutes',v_inv.expires_at,v_inv.ends_at),v_now)$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_updates LOOP
  IF cardinality(string_to_array(v_definition,v_anchor[1])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_ANCHOR'; END IF;
  v_definition:=replace(v_definition,v_anchor[1],v_anchor[2]);
 END LOOP;
 EXECUTE v_definition;
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.prepare(uuid,uuid,uuid,text)')) IS DISTINCT FROM 'aaa57676ca71111f4181e3412abf4a19' THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_RESTORE_DRIFT'; END IF;

 v_method:=to_regprocedure('p6one_admin_invite_claim.verify(uuid,uuid,text)');
 v_definition:=replace(pg_get_functiondef(v_method),chr(13)||chr(10),chr(10));
 v_updates:=ARRAY[
  ARRAY[$old$IF (SELECT profile.plan_version_id FROM p6one_admin_invite_claim.resolve_claim_profile(
      v_inv,false,false,v_proof.partial_module_keys) profile) IS DISTINCT FROM v_proof.plan_version_id$old$,$new$IF p6one_admin_invite_claim.check_profile(v_inv,false) IS DISTINCT FROM v_proof.plan_version_id$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_updates LOOP
  IF cardinality(string_to_array(v_definition,v_anchor[1])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_ANCHOR'; END IF;
  v_definition:=replace(v_definition,v_anchor[1],v_anchor[2]);
 END LOOP;
 EXECUTE v_definition;
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.verify(uuid,uuid,text)')) IS DISTINCT FROM 'b83d7d42164d766d8882c8754334b979' THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_RESTORE_DRIFT'; END IF;

 v_method:=to_regprocedure('p6one_admin_invite_claim.activate(uuid,uuid,text)');
 v_definition:=replace(pg_get_functiondef(v_method),chr(13)||chr(10),chr(10));
 v_updates:=ARRAY[
  ARRAY[$old$IF (SELECT profile.plan_version_id FROM p6one_admin_invite_claim.resolve_claim_profile(
      v_inv,true,false,v_proof.partial_module_keys) profile) IS DISTINCT FROM v_proof.plan_version_id$old$,$new$IF p6one_admin_invite_claim.check_profile(v_inv,true) IS DISTINCT FROM v_proof.plan_version_id$new$],
  ARRAY[$old$ UPDATE p6one_admin_invite_claim.proofs SET activated_at=v_now WHERE invitation_id=p_invitation;
 IF v_proof.partial_module_keys IS NOT NULL THEN
  PERFORM p6one_admin_invite_claim.bind_partial_module_ceiling(p_tenant,p_invitation,p_reason);
 END IF;$old$,$new$ UPDATE p6one_admin_invite_claim.proofs SET activated_at=v_now WHERE invitation_id=p_invitation;$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_updates LOOP
  IF cardinality(string_to_array(v_definition,v_anchor[1])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_ANCHOR'; END IF;
  v_definition:=replace(v_definition,v_anchor[1],v_anchor[2]);
 END LOOP;
 EXECUTE v_definition;
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.activate(uuid,uuid,text)')) IS DISTINCT FROM 'dc55665def4e84c11dc21af9458e89a7' THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_RESTORE_DRIFT'; END IF;

 v_method:=to_regprocedure('p6one_admin_invite_claim.read_status(uuid,uuid)');
 v_definition:=replace(pg_get_functiondef(v_method),chr(13)||chr(10),chr(10));
 v_updates:=ARRAY[
  ARRAY[$old$  IF v_profile->>'compatibility'='selection_mismatch'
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
  END IF;$old$,$new$  IF v_profile->>'complete'='false' THEN v_state:='unsupported'; END IF;$new$]
 ];
 FOREACH v_anchor SLICE 1 IN ARRAY v_updates LOOP
  IF cardinality(string_to_array(v_definition,v_anchor[1])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_ANCHOR'; END IF;
  v_definition:=replace(v_definition,v_anchor[1],v_anchor[2]);
 END LOOP;
 EXECUTE v_definition;
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.read_status(uuid,uuid)')) IS DISTINCT FROM 'c53dc489fcdd64500cd87954f0539cf0' THEN RAISE EXCEPTION 'ADM_INVITE_ADMISSION_RESTORE_DRIFT'; END IF;
END
$patch$;

DROP FUNCTION p6one_admin_invite_claim.resolve_claim_profile(public.admin_user_invitations,boolean,boolean,text[]);
DROP FUNCTION p6one_admin_invite_claim.partial_module_selection(uuid,uuid,text[],boolean);
NOTIFY pgrst,'reload schema';
COMMIT;
