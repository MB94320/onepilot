param([ValidateSet('Apply','Verify')][string]$Mode='Verify')
$ErrorActionPreference='Stop'
$hookSql=@'
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout='10s';
DO $$ BEGIN
 IF current_database()<>'p6one_business_completion_20261012a' OR current_user<>'supabase_admin' THEN
  RAISE EXCEPTION 'QA_HOOK_INSTALLER_CONTEXT_REQUIRED'; END IF;
 IF to_regprocedure('public.p6one_mfa_recovery_guard()') IS NULL THEN
  RAISE EXCEPTION 'QA_GUARD_NOT_INSTALLED'; END IF;
END $$;
CREATE TEMP TABLE mfa_hook_before AS SELECT
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.oid)::text,'')) FROM pg_roles r) roles,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(m) ORDER BY roleid,member,grantor)::text,'')) FROM pg_auth_members m) members,
 (SELECT md5(coalesce(jsonb_agg(jsonb_build_array(oid,relacl,relrowsecurity,relforcerowsecurity) ORDER BY oid)::text,'')) FROM pg_class WHERE relnamespace NOT IN (SELECT oid FROM pg_namespace WHERE nspname LIKE 'pg_temp_%' OR nspname LIKE 'pg_toast_temp_%')) relations,
 (SELECT md5(coalesce(jsonb_agg(jsonb_build_array(oid,proacl,proowner,prosecdef,proconfig) ORDER BY oid)::text,'')) FROM pg_proc) functions,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.oid)::text,'')) FROM pg_policy p) policies,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.oid)::text,'')) FROM pg_default_acl d) defaults;
'@
if($Mode -eq 'Apply') {
 $hookSql+=@'

ALTER ROLE authenticator
IN DATABASE p6one_business_completion_20261012a
SET pgrst.db_pre_request = 'public.p6one_mfa_recovery_guard';
NOTIFY pgrst, 'reload config';
'@
}
$hookSql+=@'

DO $check$
BEGIN
 IF (SELECT roles FROM mfa_hook_before) IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.oid)::text,'')) FROM pg_roles r)
 OR (SELECT members FROM mfa_hook_before) IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(m) ORDER BY roleid,member,grantor)::text,'')) FROM pg_auth_members m)
 OR (SELECT relations FROM mfa_hook_before) IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(jsonb_build_array(oid,relacl,relrowsecurity,relforcerowsecurity) ORDER BY oid)::text,'')) FROM pg_class WHERE relnamespace NOT IN (SELECT oid FROM pg_namespace WHERE nspname LIKE 'pg_temp_%' OR nspname LIKE 'pg_toast_temp_%'))
 OR (SELECT functions FROM mfa_hook_before) IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(jsonb_build_array(oid,proacl,proowner,prosecdef,proconfig) ORDER BY oid)::text,'')) FROM pg_proc)
 OR (SELECT policies FROM mfa_hook_before) IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.oid)::text,'')) FROM pg_policy p)
 OR (SELECT defaults FROM mfa_hook_before) IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.oid)::text,'')) FROM pg_default_acl d) THEN
  RAISE EXCEPTION 'ROLE_ATTRIBUTES_MEMBERSHIPS_GRANTS_RLS_OR_DEFAULTS_CHANGED';
 END IF;
 IF NOT EXISTS (
  SELECT 1 FROM pg_db_role_setting s JOIN pg_roles r ON r.oid=s.setrole
  JOIN pg_database d ON d.oid=s.setdatabase CROSS JOIN LATERAL unnest(s.setconfig) setting
  WHERE r.rolname='authenticator' AND d.datname=current_database()
   AND setting='pgrst.db_pre_request=public.p6one_mfa_recovery_guard'
 ) THEN RAISE EXCEPTION 'QA_HOOK_SETTING_NOT_EFFECTIVE'; END IF;
 RAISE NOTICE 'PASS: exact QA technical-role parameter only; role attributes/memberships/ACL/RLS/defaults unchanged.';
END
$check$;
COMMIT;
'@
$hookSql | docker exec -i supabase_db_p6one-v18-lot0-restore psql -X -w -U supabase_admin -d p6one_business_completion_20261012a -P pager=off -v ON_ERROR_STOP=1
if($LASTEXITCODE -ne 0){throw 'QA hook transaction failed; no authorized follow-up Auth mutation.'}
# The server uses peer auth for local sockets; do not request an authenticator
# password. Resolve the same role/database setting used by PostgREST instead.
$effectiveSql=@'
SELECT r.rolname technical_role,d.datname database_name,split_part(setting,'=',2) effective_pre_request
FROM pg_db_role_setting s JOIN pg_roles r ON r.oid=s.setrole JOIN pg_database d ON d.oid=s.setdatabase
CROSS JOIN LATERAL unnest(s.setconfig) setting
WHERE r.rolname='authenticator' AND d.datname=current_database()
 AND split_part(setting,'=',1)='pgrst.db_pre_request';
'@
$effectiveSql | docker exec -i supabase_db_p6one-v18-lot0-restore psql -X -w -U postgres -d p6one_business_completion_20261012a -P pager=off -v ON_ERROR_STOP=1
if($LASTEXITCODE -ne 0){throw 'QA hook effective-setting read failed; do not infer a successful reload.'}
