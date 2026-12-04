-- Apply after the invitation ceiling and canonical veto. Preserve existing Finance rules and signatures.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $patch$
DECLARE v_scope regprocedure:=to_regprocedure('p6one_finance_period.scope_allowed(uuid,text,text)');
 v_ceiling regprocedure:=to_regprocedure('p6one_admin_invite_claim.module_excluded(uuid,uuid,text)');
 v_definition text;
 v_anchor constant text:=$old$ SELECT CASE WHEN public.is_platform_superadmin() THEN$old$;
 v_veto constant text:=$new$ SELECT CASE WHEN p6one_admin_invite_claim.module_excluded(p_org,auth.uid(),'finance') THEN false
 WHEN public.is_platform_superadmin() THEN$new$;
BEGIN
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_scope)
    IS DISTINCT FROM '6a360d7502520e8a32d3c0cebdab8f09'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_ceiling)
    IS DISTINCT FROM '0fc4d06f1eb0bfa675e5a4250dd88886'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure(
       'public.p6one_authorization_decision(uuid,text,text,text,uuid)')) IS DISTINCT FROM 'b8876148a4826030bb5e6deac0b08bed'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure(
       'p6one_billing_drafts.billing_action_allowed(uuid,text)')) IS DISTINCT FROM '9aa27cfd38f15d40bef5768326fb5583'
 OR NOT EXISTS (
   SELECT FROM pg_proc scope JOIN pg_proc veto ON veto.oid=v_ceiling AND veto.proowner=scope.proowner
        JOIN pg_roles r ON r.oid=scope.proowner AND (r.rolsuper OR r.rolbypassrls)
   WHERE scope.oid=v_scope AND NOT scope.prosecdef
     AND NOT EXISTS(SELECT FROM unnest(ARRAY['anon','authenticated','service_role']) actor(role_name)
       WHERE has_function_privilege(actor.role_name,v_scope,'EXECUTE')))
 THEN RAISE EXCEPTION 'ADM_INVITE_FINANCE_MODULE_VETO_BASELINE'; END IF;

 v_definition:=replace(pg_get_functiondef(v_scope),chr(13)||chr(10),chr(10));
 IF cardinality(string_to_array(v_definition,v_anchor)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_INVITE_FINANCE_MODULE_VETO_ANCHOR'; END IF;
 EXECUTE replace(v_definition,v_anchor,v_veto);
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_scope) IS DISTINCT FROM 'b89e7584940d2d0ff496e774063d65a0'
 THEN RAISE EXCEPTION 'ADM_INVITE_FINANCE_MODULE_VETO_PATCH_DRIFT'; END IF;
END
$patch$;
COMMIT;
