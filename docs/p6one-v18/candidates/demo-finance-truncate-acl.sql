-- V4 candidate for the dedicated DEMO only after independent review and technical confirmation.
-- The table ACL must match the read-only inventory. No default privilege changes.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '4s';

DO $verify$
DECLARE
  target regclass;
  found_acl text[];
  api_role text;
  owner_id oid := 'postgres'::regrole;
  expected_acl text[] := ARRAY['anon','authenticated','postgres','service_role'];
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run as the owner after confirming the dedicated DEMO target';
  END IF;

  FOREACH target IN ARRAY ARRAY[
    'public.canonical_access_grants'::regclass,
    'public.platform_access_grants'::regclass,
    'public.project_financial_periods'::regclass
  ] LOOP
    SELECT array_agg(pg_get_userbyid(a.grantee) ORDER BY pg_get_userbyid(a.grantee))
      INTO found_acl
    FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
    WHERE c.oid = target AND c.relkind = 'r' AND c.relowner = owner_id AND c.relrowsecurity
      AND a.privilege_type = 'TRUNCATE' AND a.grantor = owner_id AND NOT a.is_grantable
      AND a.grantee <> 0;
    IF found_acl IS DISTINCT FROM expected_acl OR EXISTS (
      SELECT FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
      WHERE c.oid = target AND a.privilege_type = 'TRUNCATE'
        AND (a.grantor <> owner_id OR a.is_grantable OR a.grantee = 0)
    ) THEN
      RAISE EXCEPTION 'Unexpected TRUNCATE ACL, owner, table type or RLS on %', target;
    END IF;
    FOREACH api_role IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
      IF has_table_privilege(api_role, target, 'TRUNCATE') IS DISTINCT FROM true
        OR pg_has_role(api_role, owner_id, 'USAGE') OR pg_has_role(api_role, owner_id, 'SET') THEN
        RAISE EXCEPTION 'Unexpected effective privileges on % for %', target, api_role;
      END IF;
    END LOOP;
  END LOOP;
END
$verify$;

REVOKE TRUNCATE ON TABLE
  public.canonical_access_grants, public.platform_access_grants, public.project_financial_periods
FROM anon, authenticated, service_role GRANTED BY postgres RESTRICT;

DO $verify$
DECLARE
  target regclass;
  found_acl text[];
  api_role text;
  owner_id oid := 'postgres'::regrole;
  expected_acl text[] := ARRAY['postgres'];
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run as the owner after confirming the dedicated DEMO target';
  END IF;

  FOREACH target IN ARRAY ARRAY[
    'public.canonical_access_grants'::regclass,
    'public.platform_access_grants'::regclass,
    'public.project_financial_periods'::regclass
  ] LOOP
    SELECT array_agg(pg_get_userbyid(a.grantee) ORDER BY pg_get_userbyid(a.grantee))
      INTO found_acl
    FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
    WHERE c.oid = target AND c.relkind = 'r' AND c.relowner = owner_id AND c.relrowsecurity
      AND a.privilege_type = 'TRUNCATE' AND a.grantor = owner_id AND NOT a.is_grantable
      AND a.grantee <> 0;
    IF found_acl IS DISTINCT FROM expected_acl OR EXISTS (
      SELECT FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
      WHERE c.oid = target AND a.privilege_type = 'TRUNCATE'
        AND (a.grantor <> owner_id OR a.is_grantable OR a.grantee = 0)
    ) THEN
      RAISE EXCEPTION 'Unexpected TRUNCATE ACL, owner, table type or RLS on %', target;
    END IF;
    FOREACH api_role IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
      IF has_table_privilege(api_role, target, 'TRUNCATE') IS DISTINCT FROM false
        OR pg_has_role(api_role, owner_id, 'USAGE') OR pg_has_role(api_role, owner_id, 'SET') THEN
        RAISE EXCEPTION 'Unexpected effective privileges on % for %', target, api_role;
      END IF;
    END LOOP;
  END LOOP;
END
$verify$;

COMMIT;
