-- Never remove enforcement while a stored ceiling is in use.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
LOCK TABLE p6one_admin_invite_claim.membership_module_ceilings IN SHARE MODE;

DO $patch$
DECLARE v_decision regprocedure:=to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)');
 v_definition text;
 v_anchor constant text:=$old$  IF v_user IS NULL THEN RETURN jsonb_build_object('allowed',false,'code','FORBIDDEN','source','identity'); END IF;$old$;
 v_veto constant text:=$new$

  IF p6one_admin_invite_claim.module_excluded(p_organization_id,v_user,p_module_key) THEN
    RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','invitation_module_ceiling');
  END IF;$new$;
BEGIN
 IF EXISTS(SELECT FROM p6one_admin_invite_claim.membership_module_ceilings)
 THEN RAISE EXCEPTION 'ADM_INVITE_MODULE_CEILING_POPULATED'; END IF;
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_decision)
    IS DISTINCT FROM 'b8876148a4826030bb5e6deac0b08bed'
 THEN RAISE EXCEPTION 'ADM_INVITE_MODULE_VETO_ROLLBACK_DRIFT'; END IF;
 v_definition:=replace(pg_get_functiondef(v_decision),chr(13)||chr(10),chr(10));
 IF cardinality(string_to_array(v_definition,v_anchor||v_veto)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_INVITE_MODULE_VETO_ROLLBACK_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_anchor||v_veto,v_anchor);
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_decision) IS DISTINCT FROM '98cb90151432dba3e2b4cf60d9d73975'
 THEN RAISE EXCEPTION 'ADM_INVITE_MODULE_VETO_ROLLBACK_DRIFT'; END IF;
END
$patch$;
COMMIT;
