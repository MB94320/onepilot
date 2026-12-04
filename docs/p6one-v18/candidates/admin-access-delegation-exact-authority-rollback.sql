-- Retire only the exact branch of the canonical resolver.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $rollback$
DECLARE
 v_target regprocedure:=to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)');
 v_definition text;
 v_before constant text:=$anchor$  IF NOT v_has_primary AND NOT v_has_additional THEN
    RETURN jsonb_build_object('allowed',false,'code','ROLE_DENIED','source','role');
  END IF;$anchor$;
 v_after constant text:=$anchor$  IF NOT v_has_primary AND NOT v_has_additional THEN
    CASE p6one_admin_access_delegation.exact_authority(p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id)
    WHEN 'exact_delegation' THEN RETURN jsonb_build_object('allowed',true,'code','ALLOW','source','exact_delegation');
    WHEN 'explicit_deny' THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','explicit_deny');
    WHEN 'consumer_guard' THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','consumer_guard');
    ELSE RETURN jsonb_build_object('allowed',false,'code','ROLE_DENIED','source','role');
    END CASE;
  END IF;$anchor$;
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM 'dd9549604d1cd40aeebab2800493c4e2'
 THEN RAISE EXCEPTION 'ADM_EXACT_AUTHORITY_ROLLBACK_BASELINE_DRIFT'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 IF cardinality(string_to_array(v_definition,v_after)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_EXACT_AUTHORITY_ROLLBACK_ANCHOR_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_after,v_before);
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM 'b8876148a4826030bb5e6deac0b08bed'
 THEN RAISE EXCEPTION 'ADM_EXACT_AUTHORITY_ROLLBACK_RESULT_DRIFT'; END IF;
END
$rollback$;
DROP FUNCTION p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid);
COMMIT;
