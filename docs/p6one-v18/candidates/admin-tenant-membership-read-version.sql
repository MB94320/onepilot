-- Preserve the published membership read contracts when rolling the UI back independently of DEMO.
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
  ('public.p6_admin_membership_capabilities(uuid)','017c08765f7cd5cd7f59367366ab744f','c1f1aa80b904efda66067dc32fda7765',$a$,'revoke_membership'$a$),
  ('p6one_admin_membership.read_history(uuid,uuid)','423b4bd2330f58bb0e58398b64e233b1','4550784bc15bf9245a882e071c0f0ef2',$a$,'admin.revoke_membership'$a$)
 ) AS definitions(signature,current_hash,legacy_hash,addition)
 LOOP
  v_target:=to_regprocedure(routine.signature);
  IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM routine.current_hash
  THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_READ_VERSION_DRIFT: %',routine.signature; END IF;
  v_definition:=pg_get_functiondef(v_target);
  IF cardinality(string_to_array(v_definition,routine.addition)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_READ_VERSION_ANCHOR: %',routine.signature; END IF;
  EXECUTE replace(v_definition,routine.addition,'');
  IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM routine.legacy_hash
  THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_READ_VERSION_RESULT: %',routine.signature; END IF;
 END LOOP;

 v_target:=to_regprocedure('p6one_admin_membership.read_history_page(uuid,uuid,timestamptz,bigint)');
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '0df6cd272c20046d6f30c782248fc0ae'
 THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_READ_VERSION_DRIFT: history page'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 IF cardinality(string_to_array(v_definition,'read_history_page(')) IS DISTINCT FROM 2
  OR cardinality(string_to_array(v_definition,'p_before_id bigint)')) IS DISTINCT FROM 2
  OR cardinality(string_to_array(v_definition,$a$AND action_key IN ('admin.suspend_membership','admin.reactivate_membership','admin.set_membership_expiry','admin.revoke_membership')$a$)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_MEMBERSHIP_READ_VERSION_ANCHOR: history page'; END IF;
 EXECUTE replace(replace(replace(
  v_definition,'read_history_page(','read_history_page_v2('),'p_before_id bigint)','p_before_id bigint, p_include_revocation boolean)'),
  $a$AND action_key IN ('admin.suspend_membership','admin.reactivate_membership','admin.set_membership_expiry','admin.revoke_membership')$a$,
  $b$AND (action_key IN ('admin.suspend_membership','admin.reactivate_membership','admin.set_membership_expiry') OR (p_include_revocation IS TRUE AND action_key='admin.revoke_membership'))$b$);
END
$patch$;

CREATE OR REPLACE FUNCTION p6one_admin_membership.read_history_page(
 p_tenant uuid,p_target uuid,p_before_at timestamptz,p_before_id bigint
) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER STABLE SET search_path=pg_catalog
AS $page$
 SELECT p6one_admin_membership.read_history_page_v2(p_tenant,p_target,p_before_at,p_before_id,false)
$page$;

CREATE FUNCTION public.p6_admin_membership_capabilities_v2(p_tenant uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER STABLE SET search_path=pg_catalog
AS $capabilities$
 SELECT receipt||jsonb_build_object('actions',receipt->'actions'||jsonb_build_array('revoke_membership'))
 FROM (SELECT public.p6_admin_membership_capabilities(p_tenant) AS receipt) capabilities
$capabilities$;

CREATE FUNCTION public.p6_admin_membership_history_page_v2(
 p_tenant uuid,p_target uuid,p_before_at timestamptz,p_before_id bigint
) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER STABLE SET search_path=pg_catalog
AS $page$
 SELECT p6one_admin_membership.read_history_page_v2(p_tenant,p_target,p_before_at,p_before_id,true)
$page$;

REVOKE ALL ON FUNCTION p6one_admin_membership.read_history_page_v2(uuid,uuid,timestamptz,bigint,boolean),
 public.p6_admin_membership_history_page_v2(uuid,uuid,timestamptz,bigint),
 public.p6_admin_membership_capabilities_v2(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_membership.read_history_page_v2(uuid,uuid,timestamptz,bigint,boolean),
 public.p6_admin_membership_history_page_v2(uuid,uuid,timestamptz,bigint),
 public.p6_admin_membership_capabilities_v2(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
