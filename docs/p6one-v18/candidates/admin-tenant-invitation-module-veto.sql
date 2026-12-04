-- Apply after the private invitation membership ceiling. No claim command is changed.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $patch$
DECLARE v_decision regprocedure:=to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)');
 v_ceiling regprocedure:=to_regprocedure('p6one_admin_invite_claim.module_excluded(uuid,uuid,text)');
 v_definition text;
 v_anchor constant text:=$old$  IF v_user IS NULL THEN RETURN jsonb_build_object('allowed',false,'code','FORBIDDEN','source','identity'); END IF;$old$;
 v_veto constant text:=$new$

  IF p6one_admin_invite_claim.module_excluded(p_organization_id,v_user,p_module_key) THEN
    RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','invitation_module_ceiling');
  END IF;$new$;
BEGIN
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_decision)
    IS DISTINCT FROM '98cb90151432dba3e2b4cf60d9d73975'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure(
       'public.p6one_authorize(uuid,text,text,text,uuid)')) IS DISTINCT FROM 'f3007da2faa38dcfb1daf34b60142075'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_ceiling)
    IS DISTINCT FROM '0fc4d06f1eb0bfa675e5a4250dd88886'
 OR NOT EXISTS (
   SELECT FROM pg_proc p JOIN pg_proc veto ON veto.oid=v_ceiling AND veto.proowner=p.proowner
        JOIN pg_roles r ON r.oid=p.proowner AND (r.rolsuper OR r.rolbypassrls)
        JOIN pg_class c ON c.oid=to_regclass('p6one_admin_invite_claim.membership_module_ceilings')
   WHERE p.oid=v_decision AND p.prosecdef AND c.relowner=p.proowner AND c.relrowsecurity AND c.relforcerowsecurity)
 THEN RAISE EXCEPTION 'ADM_INVITE_MODULE_VETO_BASELINE'; END IF;
 v_definition:=replace(pg_get_functiondef(v_decision),chr(13)||chr(10),chr(10));
 IF cardinality(string_to_array(v_definition,v_anchor)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_INVITE_MODULE_VETO_ANCHOR'; END IF;
 EXECUTE replace(v_definition,v_anchor,v_anchor||v_veto);
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_decision) IS DISTINCT FROM 'b8876148a4826030bb5e6deac0b08bed'
 THEN RAISE EXCEPTION 'ADM_INVITE_MODULE_VETO_PATCH_DRIFT'; END IF;
END
$patch$;
COMMIT;
