CREATE OR REPLACE FUNCTION public.s12_assert(condition boolean, message text)
RETURNS void LANGUAGE plpgsql SET search_path = pg_catalog
AS $function$
BEGIN
  IF NOT COALESCE(condition, false) THEN
    RAISE EXCEPTION 'S1_2_ASSERTION_FAILED: %', message;
  END IF;
END
$function$;
REVOKE ALL ON FUNCTION public.s12_assert(boolean,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.s12_assert(boolean,text) TO authenticated;

SELECT public.s12_assert(
  NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='password'),
  'profiles.password is removed');
SELECT public.s12_assert(
  NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND (qual ~* 'profiles[.]role' OR with_check ~* 'profiles[.]role')),
  'profiles.role is absent from policy authorization');
SELECT public.s12_assert(
  NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename IN ('organizations','clients','hr_absence_requests','hr_absence_approvals','hr_employee_skills','hr_skill_catalog','hr_skill_domains','hr_skills','hr_review_cycles','hr_onboarding_plans','hr_review_items','hr_time_activity_entries') AND (qual ILIKE '%is_platform_superadmin%' OR with_check ILIKE '%is_platform_superadmin%')),
  'Package A business RLS has no Platform Superadmin bypass');
SELECT public.s12_assert((SELECT count(*) FROM public.organizations WHERE id::text LIKE '20000000-%')=2, 'two organizations replayed');
SELECT public.s12_assert((SELECT count(*) FROM public.organization_members WHERE user_id::text LIKE '10000000-%')=2, 'two memberships replayed');
SELECT public.s12_assert((SELECT count(*) FROM public.hr_employees WHERE id::text LIKE '30000000-%')=6, 'six employees replayed');
SELECT public.s12_assert((SELECT count(*) FROM public.platform_access_grants WHERE id::text LIKE '40000000-%')=4, 'four grants replayed');
SELECT public.s12_assert(NOT has_table_privilege('authenticated','public.platform_access_grants','INSERT'), 'authenticated grant insert denied');
SELECT public.s12_assert(NOT has_table_privilege('authenticated','public.platform_access_grants','UPDATE'), 'authenticated grant update denied');
SELECT public.s12_assert(NOT has_table_privilege('authenticated','public.platform_access_grants','DELETE'), 'authenticated grant delete denied');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT public.s12_assert(public.is_platform_superadmin(), 'active Founder resolves Superadmin');
SELECT public.s12_assert((SELECT count(*) FROM public.s12_business_resources)=1, 'Superadmin remains tenant scoped by RLS');
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
SELECT public.s12_assert(NOT public.is_platform_superadmin(), 'tenant B owner is not Superadmin');
SELECT public.s12_assert((SELECT count(*) FROM public.s12_business_resources)=1, 'tenant B sees only tenant B');
RESET ROLE;

UPDATE public.platform_superadmins
SET status='suspended', suspended_at=now()
WHERE user_id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT public.s12_assert(NOT public.is_platform_superadmin(), 'suspended is false');
RESET ROLE;

UPDATE public.platform_superadmins
SET status='active', suspended_at=NULL, starts_at=now()+interval '1 day', ends_at=NULL
WHERE user_id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT public.s12_assert(NOT public.is_platform_superadmin(), 'future start is false');
RESET ROLE;

UPDATE public.platform_superadmins
SET starts_at=now()-interval '2 days', ends_at=now()-interval '1 day'
WHERE user_id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT public.s12_assert(NOT public.is_platform_superadmin(), 'expired is false');
RESET ROLE;

UPDATE public.platform_superadmins
SET starts_at=now()-interval '1 day', ends_at=NULL
WHERE user_id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT public.s12_assert(public.is_platform_superadmin(), 'valid current active is true');
RESET ROLE;

DO $immutable$
BEGIN
  BEGIN
    UPDATE public.authorization_audit_logs SET reason='forbidden';
    RAISE EXCEPTION 'audit update unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM public.authorization_audit_logs;
    RAISE EXCEPTION 'audit delete unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$immutable$;

SET ROLE postgres;
CREATE TABLE public.s12_future_table (id bigint PRIMARY KEY);
CREATE SEQUENCE public.s12_future_sequence;
CREATE FUNCTION public.s12_future_function() RETURNS boolean LANGUAGE sql AS 'SELECT true';
RESET ROLE;
SELECT public.s12_assert(NOT has_table_privilege('anon','public.s12_future_table','SELECT'), 'future table anon denied');
SELECT public.s12_assert(NOT has_table_privilege('authenticated','public.s12_future_table','SELECT'), 'future table authenticated denied');
SELECT public.s12_assert(NOT has_sequence_privilege('authenticated','public.s12_future_sequence','USAGE'), 'future sequence authenticated denied');
SELECT public.s12_assert(NOT has_function_privilege('authenticated','public.s12_future_function()','EXECUTE'), 'future function authenticated denied');
SELECT public.s12_assert(has_table_privilege('service_role','public.s12_future_table','SELECT,INSERT,UPDATE,DELETE'), 'future table service role retained');

UPDATE public.platform_superadmins
SET status='revoked', revoked_at=now()
WHERE user_id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT public.s12_assert(NOT public.is_platform_superadmin(), 'revoked is false');
RESET ROLE;

SELECT public.s12_assert(
  (SELECT count(*) FROM public.authorization_audit_logs WHERE target_user_id='10000000-0000-4000-8000-000000000001' AND action_key IN ('activate','suspend','revoke')) >= 3,
  'lifecycle audit events exist');
SELECT 'S1_2_SQL_REPLAY_PASS' AS result;
