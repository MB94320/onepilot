param([ValidateSet('Rehearse','Apply','Verify')][string]$Mode='Rehearse')
$ErrorActionPreference='Stop'
$migrationPath=Join-Path $PSScriptRoot '../supabase/migrations/20261019061116_p6one_business_reference_immutability.sql'
$testsPath=Join-Path $PSScriptRoot '../tests/business-completion/reference-immutability.sql'
$migration=Get-Content -LiteralPath $migrationPath -Raw
$migrationBody=$migration -replace '(?m)^BEGIN;\s*$','' -replace '(?m)^COMMIT;\s*$',''
$baseline=@'
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_database()<>'p6one_business_completion_20261012a' THEN RAISE EXCEPTION 'WRONG_QA_DATABASE';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.project_projects WHERE organization_id<>'a5700000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'CROSS_TENANT_FIXTURE_MISSING';END IF;
END $$;
CREATE FUNCTION pg_temp.business_fingerprint() RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE item record; digest text; result jsonb:='{}';
BEGIN
 FOR item IN SELECT n.nspname schema_name,c.relname table_name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE c.relkind IN ('r','p') AND (
   (n.nspname='public' AND (c.relname LIKE 'project_%' OR c.relname='organization_members'))
   OR (n.nspname='p6one_delivery' AND c.relname IN ('counters','number_policies')))
  ORDER BY 1,2 LOOP
  EXECUTE format('SELECT md5(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text)::text,''[]'')) FROM %I.%I t',item.schema_name,item.table_name) INTO digest;
  result:=result||jsonb_build_object(item.schema_name||'.'||item.table_name,digest);
 END LOOP;
 RETURN result;
END $$;
CREATE FUNCTION pg_temp.security_fingerprint() RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object(
  'relations',(SELECT jsonb_agg(jsonb_build_array(oid,relacl,relrowsecurity,relforcerowsecurity) ORDER BY oid) FROM pg_class WHERE relnamespace NOT IN (SELECT oid FROM pg_namespace WHERE nspname LIKE 'pg_temp_%' OR nspname LIKE 'pg_toast_temp_%')),
  'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY oid) FROM pg_policy p),
  'defaults',(SELECT jsonb_agg(to_jsonb(d) ORDER BY oid) FROM pg_default_acl d),
  'namespaces',(SELECT jsonb_agg(jsonb_build_array(oid,nspowner,nspacl) ORDER BY oid) FROM pg_namespace WHERE nspname NOT LIKE 'pg_temp_%' AND nspname NOT LIKE 'pg_toast_temp_%'),
  'roles',(SELECT jsonb_agg(jsonb_build_array(oid,rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolconfig) ORDER BY oid) FROM pg_roles),
  'members',(SELECT jsonb_agg(to_jsonb(m) ORDER BY roleid,member,grantor) FROM pg_auth_members m)
 )
$$;
CREATE TEMP TABLE qa_reference_before AS SELECT pg_temp.business_fingerprint() business,pg_temp.security_fingerprint() security;
CREATE TEMP TABLE qa_functions_before AS SELECT p.oid,pg_get_functiondef(p.oid) definition,p.proacl,p.proowner FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname IN ('public','p6one_delivery') AND p.prokind='f';
CREATE TEMP TABLE qa_triggers_before AS SELECT t.oid,pg_get_triggerdef(t.oid) definition FROM pg_trigger t WHERE NOT t.tgisinternal;
SELECT 'QA_TARGET_CONFIRMED' check_name,current_database() target;
'@
$checks=@'
DO $assert$
DECLARE added_functions integer; added_triggers integer;
BEGIN
 IF (SELECT business FROM qa_reference_before) IS DISTINCT FROM pg_temp.business_fingerprint() THEN RAISE EXCEPTION 'EXISTING_BUSINESS_OR_HISTORY_CHANGED';END IF;
 IF (SELECT security FROM qa_reference_before) IS DISTINCT FROM pg_temp.security_fingerprint() THEN RAISE EXCEPTION 'ACL_RLS_ROLE_MEMBERSHIP_CHANGED';END IF;
 IF EXISTS(SELECT 1 FROM qa_functions_before b LEFT JOIN pg_proc p ON p.oid=b.oid WHERE p.oid IS NULL OR b.definition IS DISTINCT FROM pg_get_functiondef(p.oid) OR b.proacl IS DISTINCT FROM p.proacl OR b.proowner<>p.proowner) THEN RAISE EXCEPTION 'EXISTING_FUNCTION_OR_ALLOCATOR_CHANGED';END IF;
 IF EXISTS(SELECT 1 FROM qa_triggers_before b LEFT JOIN pg_trigger t ON t.oid=b.oid WHERE t.oid IS NULL OR b.definition IS DISTINCT FROM pg_get_triggerdef(t.oid)) THEN RAISE EXCEPTION 'EXISTING_TRIGGER_CHANGED';END IF;
 IF (SELECT count(*) FROM pg_trigger WHERE tgname='zz_p6_business_reference_immutable')<>9 THEN RAISE EXCEPTION 'REFERENCE_GUARD_COVERAGE';END IF;
 IF (SELECT prosecdef FROM pg_proc WHERE oid='p6one_delivery.business_reference_immutable()'::regprocedure) THEN RAISE EXCEPTION 'UNEXPECTED_SECURITY_DEFINER';END IF;
 SELECT count(*) INTO added_functions FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','p6one_delivery') AND p.prokind='f' AND NOT EXISTS(SELECT 1 FROM qa_functions_before b WHERE b.oid=p.oid);
 SELECT count(*) INTO added_triggers FROM pg_trigger t WHERE NOT t.tgisinternal AND NOT EXISTS(SELECT 1 FROM qa_triggers_before b WHERE b.oid=t.oid);
 IF added_functions NOT IN (0,1) OR added_triggers NOT IN (0,9) THEN RAISE EXCEPTION 'UNEXPECTED_SCHEMA_DIFF';END IF;
 RAISE NOTICE 'PASS exact diff: % added invoker function, % added guards; zero existing business/reference/history/allocator/function/trigger/ACL/RLS/role/membership changes; NOVA unchanged',added_functions,added_triggers;
END;
$assert$;
SELECT 'ADDED_TRIGGER' check_name,t.tgrelid::regclass object,pg_get_triggerdef(t.oid) definition FROM pg_trigger t WHERE NOT t.tgisinternal AND NOT EXISTS(SELECT 1 FROM qa_triggers_before b WHERE b.oid=t.oid) ORDER BY 2;
'@
$sql=$baseline+"`n"
if($Mode -ne 'Verify'){$sql+=$migrationBody+"`n"}
if($Mode -ne 'Apply'){$sql+=(Get-Content -LiteralPath $testsPath -Raw)+"`n"}
$sql+=$checks+"`n"
$sql+=if($Mode -eq 'Apply'){'COMMIT;'}else{'ROLLBACK;'}
$sql | docker exec -i supabase_db_p6one-v18-lot0-restore psql -X -U postgres -d p6one_business_completion_20261012a -P pager=off -v ON_ERROR_STOP=1
if($LASTEXITCODE -ne 0){throw "QA reference guard $Mode failed; connection closure rolls back the transaction. No follow-on application authorized on failure."}
