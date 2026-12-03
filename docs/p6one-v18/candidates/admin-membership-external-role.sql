-- Add a reversible member/external transition to the active scoped commands.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE
 v_command regprocedure:=to_regprocedure('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)');
 v_caps regprocedure:=to_regprocedure('public.p6_admin_membership_capabilities(uuid)');
 v_definition text;
 v_capabilities text;
 patch record;
BEGIN
 v_definition:=pg_get_functiondef(v_command);
 v_capabilities:=pg_get_functiondef(v_caps);
 IF md5(v_definition) IS DISTINCT FROM 'd2b360eba2b6f53fee266a48754b5c4c'
    OR md5(v_capabilities) IS DISTINCT FROM '24e1ee0ba2962dd1660481d7e9b4be0b'
    OR md5(pg_get_functiondef(to_regprocedure('p6one_admin_membership.require_authority(uuid)')))
       IS DISTINCT FROM '60ab870969d7b3a589329d376d84aaf3'
    OR NOT EXISTS(SELECT FROM pg_class WHERE oid='public.canonical_audit_events'::regclass AND relrowsecurity)
    OR EXISTS(SELECT FROM pg_policy WHERE polrelid='public.canonical_audit_events'::regclass AND polcmd IN ('a','*'))
 THEN RAISE EXCEPTION 'ADM06_EXTERNAL_ROLE_BASELINE_MISMATCH'; END IF;
 FOR patch IN SELECT * FROM (VALUES
  ($a$p_payload->>'role' NOT IN ('admin','manager','member')$a$,
   $b$p_payload->>'role' NOT IN ('admin','manager','member','external')$b$),
  ($a$v_member.role NOT IN ('admin','manager','member','user')$a$,
   $b$v_member.role NOT IN ('admin','manager','member','user','external')
      OR (p_payload->>'role'='external' AND v_member.role NOT IN ('member','user'))
      OR (v_member.role='external' AND (
        p_payload->>'role'<>'member' OR NOT coalesce((
          SELECT a.metadata#>>'{previous_state,role}' IN ('member','user')
            AND a.metadata#>>'{resulting_state,role}'='external'
            AND a.actor_user_id=auth.uid()
            AND a.occurred_at>=v_member.starts_at
          FROM public.canonical_audit_events a
          WHERE a.organization_id=p_tenant AND a.target_id=p_target AND a.target_type='membership'
            AND a.action_key='admin.set_membership_role' AND a.result='success'
          ORDER BY a.occurred_at DESC,a.id DESC LIMIT 1
        ),false)
      ))$b$)
 ) a(before_text,after_text) LOOP
   IF cardinality(string_to_array(v_definition,patch.before_text))<>2
   THEN RAISE EXCEPTION 'ADM06_EXTERNAL_ROLE_SOURCE_DRIFT'; END IF;
   v_definition:=replace(v_definition,patch.before_text,patch.after_text);
 END LOOP;
 IF cardinality(string_to_array(v_capabilities,$a$'actions',jsonb_build_array($a$))<>2
 THEN RAISE EXCEPTION 'ADM06_EXTERNAL_ROLE_CAPABILITY_DRIFT'; END IF;
 v_capabilities:=replace(v_capabilities,$a$'actions',jsonb_build_array($a$,
     $b$'external_role_transition',true,'actions',jsonb_build_array($b$);
 EXECUTE v_definition;
 EXECUTE v_capabilities;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
