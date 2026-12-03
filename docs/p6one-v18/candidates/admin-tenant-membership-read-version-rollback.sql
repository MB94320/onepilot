-- Roll back the read contract split only. The revocation command and its audit remain installed.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $patch$
DECLARE
 v_target regprocedure;
 v_definition text;
 routine record;
BEGIN
 FOR routine IN SELECT * FROM (VALUES
  ('public.p6_admin_membership_capabilities(uuid)','c1f1aa80b904efda66067dc32fda7765','017c08765f7cd5cd7f59367366ab744f',$a$'set_membership_expiry')$a$,$b$'set_membership_expiry','revoke_membership')$b$),
  ('p6one_admin_membership.read_history(uuid,uuid)','4550784bc15bf9245a882e071c0f0ef2','423b4bd2330f58bb0e58398b64e233b1',$a$'admin.set_membership_expiry')$a$,$b$'admin.set_membership_expiry','admin.revoke_membership')$b$)
 ) AS definitions(signature,current_hash,restored_hash,legacy_anchor,full_anchor)
 LOOP
  v_target:=to_regprocedure(routine.signature);
  IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM routine.current_hash
  THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_READ_VERSION_ROLLBACK_DRIFT: %',routine.signature; END IF;
  v_definition:=pg_get_functiondef(v_target);
  IF cardinality(string_to_array(v_definition,routine.legacy_anchor)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_READ_VERSION_ROLLBACK_ANCHOR: %',routine.signature; END IF;
  EXECUTE replace(v_definition,routine.legacy_anchor,routine.full_anchor);
  IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM routine.restored_hash
  THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_READ_VERSION_ROLLBACK_RESULT: %',routine.signature; END IF;
 END LOOP;

 v_target:=to_regprocedure('p6one_admin_membership.read_history_page(uuid,uuid,timestamptz,bigint)');
 IF (SELECT btrim(replace(prosrc,chr(13)||chr(10),chr(10)),E' \n') FROM pg_proc WHERE oid=v_target)
  IS DISTINCT FROM 'SELECT p6one_admin_membership.read_history_page_v2(p_tenant,p_target,p_before_at,p_before_id,false)'
 THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_READ_VERSION_ROLLBACK_DRIFT: history page wrapper'; END IF;
 v_definition:=pg_get_functiondef(to_regprocedure('p6one_admin_membership.read_history_page_v2(uuid,uuid,timestamptz,bigint,boolean)'));
 EXECUTE replace(replace(replace(
  v_definition,'read_history_page_v2(','read_history_page('),'p_before_id bigint, p_include_revocation boolean)','p_before_id bigint)'),
  $b$AND (action_key IN ('admin.suspend_membership','admin.reactivate_membership','admin.set_membership_expiry') OR (p_include_revocation IS TRUE AND action_key='admin.revoke_membership'))$b$,
  $a$AND action_key IN ('admin.suspend_membership','admin.reactivate_membership','admin.set_membership_expiry','admin.revoke_membership')$a$);
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '0df6cd272c20046d6f30c782248fc0ae'
 THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_READ_VERSION_ROLLBACK_RESULT: history page'; END IF;
END
$patch$;

DROP FUNCTION public.p6_admin_membership_capabilities_v2(uuid);
DROP FUNCTION public.p6_admin_membership_history_page_v2(uuid,uuid,timestamptz,bigint);
DROP FUNCTION p6one_admin_membership.read_history_page_v2(uuid,uuid,timestamptz,bigint,boolean);
NOTIFY pgrst,'reload schema';
COMMIT;
