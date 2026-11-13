\set ON_ERROR_STOP on
DO $$
DECLARE payload jsonb;
BEGIN
  IF current_setting('server_version_num')::int < 170000 OR current_setting('server_version_num')::int >= 180000 THEN
    RAISE EXCEPTION 'PG17_REQUIRED';
  END IF;
  IF to_regclass('public.organization_admin_capacity') IS NULL THEN RAISE EXCEPTION 'CAPACITY_TABLE_MISSING'; END IF;
  IF to_regprocedure('public.get_platform_admin_control_plane()') IS NULL THEN RAISE EXCEPTION 'CONTROL_PLANE_RPC_MISSING'; END IF;
  IF has_table_privilege('authenticated','public.organization_admin_capacity','INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'AUTHENTICATED_CAPACITY_MUTATION_FORBIDDEN';
  END IF;
  IF has_function_privilege('anon','public.get_platform_admin_control_plane()','EXECUTE') THEN
    RAISE EXCEPTION 'ANON_CONTROL_PLANE_EXECUTE_FORBIDDEN';
  END IF;
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
  payload := public.get_platform_admin_control_plane();
  IF (payload->>'tenants')::int<>2 OR (payload->>'users')::int<>2 OR (payload->>'active_users')::int<>2
     OR (payload->>'resources_without_account')::int<>1 OR (payload->>'identity_conflicts')::int<>1 THEN
    RAISE EXCEPTION 'CONTROL_PLANE_AGGREGATES_INVALID %',payload;
  END IF;
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
  BEGIN
    PERFORM public.get_platform_admin_control_plane();
    RAISE EXCEPTION 'NON_FOUNDER_CONTROL_PLANE_ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

INSERT INTO public.organization_admin_capacity(organization_id,seats_limit,billing_status)
VALUES ('10000000-0000-4000-8000-000000000001',3,'active');
INSERT INTO public.admin_user_invitations(organization_id,email,status)
VALUES ('10000000-0000-4000-8000-000000000001','reserved@example.test','pending');
DO $$ BEGIN
  BEGIN
    INSERT INTO public.admin_user_invitations(organization_id,email,status)
    VALUES ('10000000-0000-4000-8000-000000000001','blocked@example.test','pending');
    RAISE EXCEPTION 'SEAT_LIMIT_DID_NOT_FAIL_CLOSED';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM NOT LIKE 'ADMIN_SEAT_LIMIT_REACHED:%' THEN RAISE; END IF;
  END;
END $$;
SELECT 'PLATFORM_ADMIN_CONTROL_PLANE_PG17_PASS' AS verdict;
