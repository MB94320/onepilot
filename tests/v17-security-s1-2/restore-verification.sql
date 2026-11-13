SELECT public.s12_assert(to_regclass('public.organizations') IS NOT NULL, 'schema restored');
SELECT public.s12_assert((SELECT count(*) FROM supabase_migrations.schema_migrations)=6, 'migration history restored');
SELECT public.s12_assert((SELECT count(*) FROM pg_policies WHERE schemaname='public') >= 100, 'RLS policies restored');
SELECT public.s12_assert(
  (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname IN ('is_platform_superadmin','has_organization_role','has_platform_access'))=3,
  'authorization functions restored');
SELECT public.s12_assert((SELECT count(*) FROM public.platform_superadmins)>=1, 'platform registry state restored');
SELECT public.s12_assert((SELECT count(*) FROM public.authorization_audit_logs)>=3, 'authorization audit restored');
SELECT public.s12_assert((SELECT count(*) FROM public.organizations WHERE id::text LIKE '20000000-%')=2, 'fixture organizations restored');
SELECT public.s12_assert((SELECT count(*) FROM public.platform_access_grants WHERE id::text LIKE '40000000-%')=4, 'fixture grants restored');
SELECT public.s12_assert(NOT has_table_privilege('authenticated','public.platform_access_grants','UPDATE'), 'grant ACL restored');
SELECT 'S1_2_RESTORE_PASS' AS result;
