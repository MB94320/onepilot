\set ON_ERROR_STOP on

CREATE FUNCTION public.s1_assert(condition boolean, message text)
RETURNS void LANGUAGE plpgsql AS $function$
BEGIN
  IF NOT COALESCE(condition, false) THEN
    RAISE EXCEPTION 'S1_ASSERTION_FAILED: %', message;
  END IF;
END
$function$;

SELECT public.s1_assert(
  (SELECT relrowsecurity AND relforcerowsecurity
   FROM pg_class WHERE oid = 'public.platform_superadmins'::regclass),
  'platform_superadmins must force RLS');
SELECT public.s1_assert(
  (SELECT relrowsecurity AND relforcerowsecurity
   FROM pg_class WHERE oid = 'public.authorization_audit_logs'::regclass),
  'authorization_audit_logs must force RLS');
SELECT public.s1_assert(NOT has_table_privilege('anon', 'public.platform_superadmins', 'SELECT'), 'anon registry read denied');
SELECT public.s1_assert(NOT has_table_privilege('authenticated', 'public.platform_superadmins', 'SELECT'), 'authenticated registry read denied');
SELECT public.s1_assert(NOT has_table_privilege('service_role', 'public.platform_superadmins', 'SELECT'), 'service role registry direct read denied');
SELECT public.s1_assert(NOT has_table_privilege('authenticated', 'public.authorization_audit_logs', 'SELECT'), 'ordinary audit read denied');
SELECT public.s1_assert(has_table_privilege('service_role', 'public.authorization_audit_logs', 'SELECT,INSERT'), 'service audit append/read allowed');
SELECT public.s1_assert(NOT has_table_privilege('service_role', 'public.authorization_audit_logs', 'UPDATE,DELETE'), 'service audit rewrite denied');
SELECT public.s1_assert(has_function_privilege('authenticated', 'public.is_platform_superadmin()', 'EXECUTE'), 'authenticated RPC execute');
SELECT public.s1_assert(NOT has_function_privilege('anon', 'public.is_platform_superadmin()', 'EXECUTE'), 'anon RPC denied');
SELECT public.s1_assert(
  (SELECT prosecdef FROM pg_proc WHERE oid = 'public.is_platform_superadmin()'::regprocedure),
  'RPC is SECURITY DEFINER');
SELECT public.s1_assert(
  (SELECT proconfig @> ARRAY['search_path=pg_catalog, public, auth']::text[]
   FROM pg_proc WHERE oid = 'public.is_platform_superadmin()'::regprocedure),
  'RPC search_path hardened');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT public.s1_assert(NOT public.is_platform_superadmin(), 'null auth denied');
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', false);
SELECT public.s1_assert(NOT public.is_platform_superadmin(), 'before activation false');
RESET ROLE;

DO $constraints$
BEGIN
  BEGIN
    INSERT INTO public.platform_superadmins (user_id, reason, approved_by)
    VALUES ('10000000-0000-4000-8000-000000000001', 'self approval forbidden', '10000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'self approval unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public.platform_superadmins (user_id, status, starts_at, ends_at, reason, approved_by)
    VALUES ('10000000-0000-4000-8000-000000000001', 'active', statement_timestamp(), statement_timestamp() - interval '1 minute', 'invalid date window', '10000000-0000-4000-8000-000000000002');
    RAISE EXCEPTION 'invalid date window unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END
$constraints$;

INSERT INTO public.platform_superadmins (
  user_id, status, starts_at, reason, approved_by
) VALUES (
  '10000000-0000-4000-8000-000000000001', 'active',
  statement_timestamp() - interval '1 minute', 'Synthetic S1 activation',
  '10000000-0000-4000-8000-000000000002'
);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', false);
SELECT public.s1_assert(public.is_platform_superadmin(), 'active current range true');
SELECT public.s1_assert(
  (SELECT count(*) FROM public.s1_business_resources WHERE organization_id = '20000000-0000-4000-8000-000000000002') = 0,
  'superadmin does not bypass business tenant RLS');
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', false);
SELECT public.s1_assert(
  (SELECT count(*) FROM public.s1_business_resources WHERE organization_id = '20000000-0000-4000-8000-000000000002') = 0,
  'ordinary org A user denied org B');
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', false);
SELECT public.s1_assert(
  (SELECT count(*) FROM public.s1_business_resources WHERE organization_id = '20000000-0000-4000-8000-000000000001') = 0,
  'org B owner denied unrelated tenant A');
RESET ROLE;

SELECT public.s1_assert(
  EXISTS (SELECT 1 FROM public.organization_members
          WHERE user_id = '10000000-0000-4000-8000-000000000001'
            AND role = 'owner' AND status = 'active'),
  'Founder owner membership intact');

UPDATE public.platform_superadmins
SET starts_at = statement_timestamp() + interval '1 hour', reason = 'Synthetic future window'
WHERE user_id = '10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', false);
SELECT public.s1_assert(NOT public.is_platform_superadmin(), 'future starts_at false');
RESET ROLE;

UPDATE public.platform_superadmins
SET starts_at = statement_timestamp() - interval '2 hours',
    ends_at = statement_timestamp() - interval '1 hour',
    reason = 'Synthetic expired window'
WHERE user_id = '10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', false);
SELECT public.s1_assert(NOT public.is_platform_superadmin(), 'expired ends_at false');
RESET ROLE;

UPDATE public.platform_superadmins
SET starts_at = statement_timestamp() - interval '1 minute', ends_at = NULL,
    reason = 'Synthetic restored valid window'
WHERE user_id = '10000000-0000-4000-8000-000000000001';
UPDATE public.platform_superadmins
SET status = 'suspended', suspended_at = statement_timestamp(),
    reason = 'Synthetic emergency suspension'
WHERE user_id = '10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', false);
SELECT public.s1_assert(NOT public.is_platform_superadmin(), 'suspended false');
RESET ROLE;

UPDATE public.platform_superadmins
SET status = 'active', suspended_at = NULL,
    reason = 'Synthetic authorized restoration'
WHERE user_id = '10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', false);
SELECT public.s1_assert(public.is_platform_superadmin(), 'restoration true');
RESET ROLE;

UPDATE public.platform_superadmins
SET status = 'revoked', revoked_at = statement_timestamp(),
    reason = 'Synthetic terminal revocation'
WHERE user_id = '10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', false);
SELECT public.s1_assert(NOT public.is_platform_superadmin(), 'revoked false');
RESET ROLE;

DO $terminal_and_duplicate$
BEGIN
  BEGIN
    UPDATE public.platform_superadmins
    SET status = 'active', revoked_at = NULL, reason = 'Unsafe silent reactivation'
    WHERE user_id = '10000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'revoked row unexpectedly reactivated';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.platform_superadmins (user_id, reason, approved_by)
    VALUES ('10000000-0000-4000-8000-000000000001', 'Duplicate activation blocked', '10000000-0000-4000-8000-000000000002');
    RAISE EXCEPTION 'duplicate activation unexpectedly accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END
$terminal_and_duplicate$;

INSERT INTO public.platform_superadmins (
  user_id, status, starts_at, reason, approved_by, created_at, updated_at
) VALUES (
  '10000000-0000-4000-8000-000000000005', 'active',
  '2026-09-09T00:00:00Z', 'Synthetic rollback provenance',
  '10000000-0000-4000-8000-000000000002',
  '2026-09-09T00:00:00Z', '2026-09-09T00:00:00Z'
);
WITH attempted AS (
  DELETE FROM public.platform_superadmins
  WHERE user_id = '10000000-0000-4000-8000-000000000005'
    AND reason = 'wrong provenance'
  RETURNING 1
)
SELECT public.s1_assert((SELECT count(*) FROM attempted) = 0, 'wrong provenance cannot rollback');
WITH exact AS (
  DELETE FROM public.platform_superadmins
  WHERE user_id = '10000000-0000-4000-8000-000000000005'
    AND status = 'active'
    AND starts_at = '2026-09-09T00:00:00Z'
    AND created_at = '2026-09-09T00:00:00Z'
    AND approved_by = '10000000-0000-4000-8000-000000000002'
    AND reason = 'Synthetic rollback provenance'
  RETURNING 1
)
SELECT public.s1_assert((SELECT count(*) FROM exact) = 1, 'exact provenance rollback succeeds');

SELECT public.s1_assert(
  (SELECT count(*) FROM public.authorization_audit_logs
   WHERE target_user_id = '10000000-0000-4000-8000-000000000001'
     AND action_key IN ('activate', 'suspend', 'restore', 'revoke')) >= 4,
  'activation lifecycle audit exists');
SELECT public.s1_assert(
  EXISTS (SELECT 1 FROM public.authorization_audit_logs
          WHERE target_user_id = '10000000-0000-4000-8000-000000000005'
            AND action_key = 'activation_rollback'),
  'provenance rollback audit exists');

DO $audit_immutable$
BEGIN
  BEGIN
    UPDATE public.authorization_audit_logs SET reason = 'tampered';
    RAISE EXCEPTION 'audit update unexpectedly accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM public.authorization_audit_logs;
    RAISE EXCEPTION 'audit delete unexpectedly accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$audit_immutable$;

SELECT 'S1_SQL_TESTS_PASS' AS result,
       (SELECT count(*) FROM public.platform_superadmins) AS registry_rows,
       (SELECT count(*) FROM public.authorization_audit_logs) AS audit_rows,
       (SELECT count(*) FROM public.organization_members) AS membership_rows;
