-- Restore the Finance-specific guard only when no stored ceiling is in use.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
LOCK TABLE p6one_admin_invite_claim.membership_module_ceilings IN SHARE MODE;

DO $patch$
DECLARE v_scope regprocedure:=to_regprocedure('p6one_finance_period.scope_allowed(uuid,text,text)');
 v_definition text;
 v_anchor constant text:=$old$ SELECT CASE WHEN public.is_platform_superadmin() THEN$old$;
 v_veto constant text:=$new$ SELECT CASE WHEN p6one_admin_invite_claim.module_excluded(p_org,auth.uid(),'finance') THEN false
 WHEN public.is_platform_superadmin() THEN$new$;
BEGIN
 IF EXISTS(SELECT FROM p6one_admin_invite_claim.membership_module_ceilings)
 THEN RAISE EXCEPTION 'ADM_INVITE_MODULE_CEILING_POPULATED'; END IF;
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_scope)
    IS DISTINCT FROM 'b89e7584940d2d0ff496e774063d65a0'
 THEN RAISE EXCEPTION 'ADM_INVITE_FINANCE_MODULE_VETO_ROLLBACK_DRIFT'; END IF;
 v_definition:=replace(pg_get_functiondef(v_scope),chr(13)||chr(10),chr(10));
 IF cardinality(string_to_array(v_definition,v_veto)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_INVITE_FINANCE_MODULE_VETO_ROLLBACK_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_veto,v_anchor);
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_scope) IS DISTINCT FROM '6a360d7502520e8a32d3c0cebdab8f09'
 THEN RAISE EXCEPTION 'ADM_INVITE_FINANCE_MODULE_VETO_ROLLBACK_DRIFT'; END IF;
END
$patch$;
COMMIT;
