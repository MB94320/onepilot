-- Independent DEMO ACL candidate. It removes only API-role TRUNCATE from the audit ledger.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='4s';

DO $verify$
DECLARE
 v_table regclass := 'public.canonical_audit_events'::regclass;
 v_owner oid := 'postgres'::regrole;
 v_grants text[];
 v_role text;
BEGIN
 IF current_user<>'postgres' OR NOT EXISTS (
   SELECT FROM pg_class WHERE oid=v_table AND relkind='r' AND relowner=v_owner AND relrowsecurity
 ) THEN RAISE EXCEPTION 'CANONICAL_AUDIT_ACL_OWNER_OR_RLS_MISMATCH'; END IF;
 SELECT array_agg(pg_get_userbyid(a.grantee) ORDER BY pg_get_userbyid(a.grantee))
 INTO v_grants
 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
 WHERE c.oid=v_table AND a.privilege_type='TRUNCATE'
   AND a.grantor=v_owner AND NOT a.is_grantable AND a.grantee<>0;
 IF v_grants IS DISTINCT FROM ARRAY['anon','authenticated','postgres','service_role'] OR EXISTS (
   SELECT FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
   WHERE c.oid=v_table AND a.privilege_type='TRUNCATE' AND (a.grantor<>v_owner OR a.is_grantable OR a.grantee=0)
 ) THEN RAISE EXCEPTION 'CANONICAL_AUDIT_TRUNCATE_ACL_MISMATCH'; END IF;
 FOREACH v_role IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
   IF has_table_privilege(v_role,v_table,'TRUNCATE') IS DISTINCT FROM true
     OR pg_has_role(v_role,v_owner,'USAGE') OR pg_has_role(v_role,v_owner,'SET')
   THEN RAISE EXCEPTION 'CANONICAL_AUDIT_TRUNCATE_INHERITANCE_MISMATCH'; END IF;
 END LOOP;
END
$verify$;

REVOKE TRUNCATE ON TABLE public.canonical_audit_events
 FROM anon, authenticated, service_role GRANTED BY postgres RESTRICT;

DO $verify$
DECLARE
 v_table regclass := 'public.canonical_audit_events'::regclass;
 v_owner oid := 'postgres'::regrole;
 v_grants text[];
 v_role text;
BEGIN
 IF current_user<>'postgres' OR NOT EXISTS (
   SELECT FROM pg_class WHERE oid=v_table AND relkind='r' AND relowner=v_owner AND relrowsecurity
 ) THEN RAISE EXCEPTION 'CANONICAL_AUDIT_ACL_OWNER_OR_RLS_MISMATCH'; END IF;
 SELECT array_agg(pg_get_userbyid(a.grantee) ORDER BY pg_get_userbyid(a.grantee))
 INTO v_grants
 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
 WHERE c.oid=v_table AND a.privilege_type='TRUNCATE'
   AND a.grantor=v_owner AND NOT a.is_grantable AND a.grantee<>0;
 IF v_grants IS DISTINCT FROM ARRAY['postgres'] OR EXISTS (
   SELECT FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
   WHERE c.oid=v_table AND a.privilege_type='TRUNCATE' AND (a.grantor<>v_owner OR a.is_grantable OR a.grantee=0)
 ) THEN RAISE EXCEPTION 'CANONICAL_AUDIT_TRUNCATE_ACL_MISMATCH'; END IF;
 FOREACH v_role IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
   IF has_table_privilege(v_role,v_table,'TRUNCATE') IS DISTINCT FROM false
     OR pg_has_role(v_role,v_owner,'USAGE') OR pg_has_role(v_role,v_owner,'SET')
   THEN RAISE EXCEPTION 'CANONICAL_AUDIT_TRUNCATE_INHERITANCE_MISMATCH'; END IF;
 END LOOP;
END
$verify$;
COMMIT;
