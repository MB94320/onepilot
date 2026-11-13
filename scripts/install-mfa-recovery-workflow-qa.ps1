param([ValidateSet('Rehearse','Apply')][string]$Mode='Rehearse')
$ErrorActionPreference='Stop'
$qaMigration=Join-Path $PSScriptRoot '../supabase/migrations/20261021140738_p6one_mfa_recovery_workflow_v1_qa.sql'
$qaSource=[IO.File]::ReadAllText($qaMigration)
if (($qaSource -match '(?im)^\s*(GRANT|REVOKE|ALTER\s+ROLE|ALTER\s+POLICY|CREATE\s+POLICY)\s') -or
 ($qaSource -match '(?im)^\s*ALTER\s+TABLE[^;]+(?:ENABLE|DISABLE)\s+ROW\s+LEVEL\s+SECURITY')) { throw 'Unexpected authorization or RLS change.' }
$qaPrelude=@'
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
CREATE TEMP TABLE mfa_existing_relation_acl AS SELECT oid,relacl,relrowsecurity,relforcerowsecurity FROM pg_class;
CREATE TEMP TABLE mfa_existing_function_acl AS SELECT oid,proacl,proowner,prosecdef FROM pg_proc;
CREATE TEMP TABLE mfa_existing_security AS SELECT
 (SELECT md5(jsonb_agg(to_jsonb(r) ORDER BY oid)::text) FROM pg_roles r) roles,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(m) ORDER BY roleid,member,grantor),'[]')::text) FROM pg_auth_members m) members,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY oid),'[]')::text) FROM pg_policy p) policies,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(d) ORDER BY oid),'[]')::text) FROM pg_default_acl d) defaults;
'@
$qaPostlude=@'

DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM mfa_existing_relation_acl b JOIN pg_class a USING(oid)
  WHERE ROW(a.relacl,a.relrowsecurity,a.relforcerowsecurity) IS DISTINCT FROM ROW(b.relacl,b.relrowsecurity,b.relforcerowsecurity))
 OR EXISTS(SELECT 1 FROM mfa_existing_function_acl b JOIN pg_proc a USING(oid)
  WHERE ROW(a.proacl,a.proowner,a.prosecdef) IS DISTINCT FROM ROW(b.proacl,b.proowner,b.prosecdef))
 OR (SELECT roles FROM mfa_existing_security) IS DISTINCT FROM (SELECT md5(jsonb_agg(to_jsonb(r) ORDER BY oid)::text) FROM pg_roles r)
 OR (SELECT members FROM mfa_existing_security) IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(m) ORDER BY roleid,member,grantor),'[]')::text) FROM pg_auth_members m)
 OR (SELECT policies FROM mfa_existing_security) IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY oid),'[]')::text) FROM pg_policy p)
 OR (SELECT defaults FROM mfa_existing_security) IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(d) ORDER BY oid),'[]')::text) FROM pg_default_acl d)
 THEN RAISE EXCEPTION 'EXISTING_ACL_ROLE_RLS_OR_POLICY_CHANGED'; END IF;
 RAISE NOTICE 'PASS: workflow SQL validated; existing roles/grants/RLS/policies/defaults unchanged.';
END $$;
'@
$qaEnd=if($Mode -eq 'Apply') {'COMMIT;'}else{'ROLLBACK;'}
($qaPrelude+[Environment]::NewLine+$qaSource+[Environment]::NewLine+$qaPostlude+[Environment]::NewLine+$qaEnd) |
 docker exec -i supabase_db_p6one-v18-lot0-restore psql -X -w -U postgres -d p6one_business_completion_20261012a -P pager=off -v ON_ERROR_STOP=1
if($LASTEXITCODE -ne 0){throw 'QA workflow transaction failed; no Auth action authorized by this runner.'}
