param([ValidateSet('Rehearse','Apply','Verify')][string]$Mode='Rehearse')
$ErrorActionPreference='Stop'
$guardSource=Get-Content -LiteralPath (Join-Path $PSScriptRoot '../supabase/migrations/20261021092030_p6one_mfa_recovery_guard_qa.sql') -Raw
$guardTests=Get-Content -LiteralPath (Join-Path $PSScriptRoot '../tests/v17-founder-mfa/recovery-guard.sql') -Raw
$sql=@'
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout='30s';
DO $$ BEGIN IF current_database()<>'p6one_business_completion_20261012a' THEN RAISE EXCEPTION 'WRONG_QA_DATABASE'; END IF; END $$;
CREATE TEMP TABLE mfa_existing_relations AS
 SELECT oid,relacl,relowner,relrowsecurity,relforcerowsecurity FROM pg_class;
CREATE TEMP TABLE mfa_existing_functions AS
 SELECT p.oid,p.proacl,p.proowner,p.prosecdef,p.proconfig,pg_get_functiondef(p.oid) definition
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE p.prokind='f' AND (n.nspname IN ('public','auth') OR n.nspname LIKE 'p6one%');
CREATE TEMP TABLE mfa_existing_schemas AS SELECT oid,nspowner,nspacl FROM pg_namespace;
CREATE TEMP TABLE mfa_existing_triggers AS SELECT oid,pg_get_triggerdef(oid) definition FROM pg_trigger;
CREATE TEMP TABLE mfa_metadata_before AS SELECT
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.oid)::text,'')) FROM pg_policy p) policies,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.oid)::text,'')) FROM pg_default_acl p) defaults,
 (SELECT md5(coalesce(jsonb_agg(jsonb_build_array(oid,rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolconfig) ORDER BY oid)::text,'')) FROM pg_roles) roles,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(m) ORDER BY roleid,member,grantor)::text,'')) FROM pg_auth_members m) memberships;
CREATE FUNCTION pg_temp.mfa_business_fingerprint() RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE item record; digest text; result jsonb:='{}';
BEGIN
 FOR item IN SELECT n.nspname schema_name,c.relname table_name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE c.relkind IN ('r','p') AND n.nspname IN ('public','p6one_admin','p6one_commercial','p6one_delivery','p6one_profile')
 AND NOT (n.nspname='p6one_admin' AND c.relname IN ('mfa_recovery_quarantines','mfa_recovery_audit_events'))
 ORDER BY 1,2 LOOP
 EXECUTE format('SELECT md5(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text)::text,''[]'')) FROM %I.%I t',item.schema_name,item.table_name) INTO digest;
 result:=result||jsonb_build_object(item.schema_name||'.'||item.table_name,digest);
 END LOOP;
 RETURN result;
END $$;
CREATE TEMP TABLE mfa_business_before AS SELECT pg_temp.mfa_business_fingerprint() fingerprint;
'@
if($Mode -ne 'Verify'){$sql+="`n"+$guardSource+"`n"}
$sql+="`nSAVEPOINT mfa_tests;`n"+$guardTests+"`nROLLBACK TO SAVEPOINT mfa_tests;`n"
$sql+=@'
DO $check$
BEGIN
 IF (SELECT fingerprint FROM mfa_business_before) IS DISTINCT FROM pg_temp.mfa_business_fingerprint() THEN
   RAISE EXCEPTION 'BUSINESS_OR_NOVA_CHANGED'; END IF;
 IF EXISTS(SELECT 1 FROM mfa_existing_relations b LEFT JOIN pg_class p ON p.oid=b.oid
   WHERE p.oid IS NULL OR ROW(b.relacl,b.relowner,b.relrowsecurity,b.relforcerowsecurity)
     IS DISTINCT FROM ROW(p.relacl,p.relowner,p.relrowsecurity,p.relforcerowsecurity)) THEN
   RAISE EXCEPTION 'EXISTING_RELATION_ACL_OWNER_RLS_CHANGED'; END IF;
 IF EXISTS(SELECT 1 FROM mfa_existing_functions b LEFT JOIN pg_proc p ON p.oid=b.oid
   WHERE p.oid IS NULL OR ROW(b.proacl,b.proowner,b.prosecdef,b.proconfig,b.definition)
     IS DISTINCT FROM ROW(p.proacl,p.proowner,p.prosecdef,p.proconfig,pg_get_functiondef(p.oid))) THEN
   RAISE EXCEPTION 'EXISTING_FUNCTION_OR_EXECUTE_ACL_CHANGED'; END IF;
 IF EXISTS(SELECT 1 FROM mfa_existing_schemas b LEFT JOIN pg_namespace p ON p.oid=b.oid
   WHERE p.oid IS NULL OR ROW(b.nspowner,b.nspacl) IS DISTINCT FROM ROW(p.nspowner,p.nspacl)) THEN
   RAISE EXCEPTION 'EXISTING_SCHEMA_ACL_CHANGED'; END IF;
 IF EXISTS(SELECT 1 FROM mfa_existing_triggers b LEFT JOIN pg_trigger p ON p.oid=b.oid
   WHERE p.oid IS NULL OR b.definition IS DISTINCT FROM pg_get_triggerdef(p.oid)) THEN
   RAISE EXCEPTION 'EXISTING_TRIGGER_CHANGED'; END IF;
 IF (SELECT policies FROM mfa_metadata_before) IS DISTINCT FROM
   (SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.oid)::text,'')) FROM pg_policy p)
 OR (SELECT defaults FROM mfa_metadata_before) IS DISTINCT FROM
   (SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.oid)::text,'')) FROM pg_default_acl p)
 OR (SELECT roles FROM mfa_metadata_before) IS DISTINCT FROM
   (SELECT md5(coalesce(jsonb_agg(jsonb_build_array(oid,rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolconfig) ORDER BY oid)::text,'')) FROM pg_roles)
 OR (SELECT memberships FROM mfa_metadata_before) IS DISTINCT FROM
   (SELECT md5(coalesce(jsonb_agg(to_jsonb(m) ORDER BY roleid,member,grantor)::text,'')) FROM pg_auth_members m) THEN
   RAISE EXCEPTION 'POLICIES_DEFAULTS_ROLES_OR_MEMBERSHIPS_CHANGED'; END IF;
 RAISE NOTICE 'PASS integrity: existing role/grant/RLS/default/function/schema/trigger/business/NOVA unchanged; QA guard objects only.';
END
$check$;
SELECT 'MFA_GUARD_SQL_ONLY_NOT_HOOK_ACTIVATION' check_name,current_database();
'@
$sql+="`n"+$(if($Mode -eq 'Apply'){'COMMIT;'}else{'ROLLBACK;'})
$sql | docker exec -i supabase_db_p6one-v18-lot0-restore psql -X -U postgres -d p6one_business_completion_20261012a -P pager=off -v ON_ERROR_STOP=1
if($LASTEXITCODE -ne 0){throw "MFA guard $Mode failed: transaction closes in ROLLBACK. Do not apply on failure."}
