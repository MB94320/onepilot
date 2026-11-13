param([ValidateSet('Rehearse','Apply','Verify')][string]$Mode='Rehearse')
$ErrorActionPreference='Stop'
$migration=Get-Content -LiteralPath (Join-Path $PSScriptRoot '../supabase/migrations/20261019163540_p6one_wbs_task_dependency_transaction.sql') -Raw
$migrationBody=$migration -replace '(?m)^BEGIN;\s*$','' -replace '(?m)^COMMIT;\s*$',''
$tests=Get-Content -LiteralPath (Join-Path $PSScriptRoot '../tests/business-completion/wbs-task-dependency-transaction.sql') -Raw
$baseline=@'
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout='30s';
DO $$ BEGIN IF current_database()<>'p6one_business_completion_20261012a' THEN RAISE EXCEPTION 'WRONG_QA_DATABASE';END IF;END $$;
CREATE FUNCTION pg_temp.business_fingerprint() RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE item record; digest text; result jsonb:='{}';BEGIN
 FOR item IN SELECT n.nspname schema_name,c.relname table_name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE c.relkind IN ('r','p') AND ((n.nspname='public' AND (c.relname LIKE 'project_%' OR c.relname IN ('organization_members','platform_access_grants'))) OR (n.nspname='p6one_delivery' AND c.relname IN ('counters','number_policies'))) ORDER BY 1,2 LOOP
 EXECUTE format('SELECT md5(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text)::text,''[]'')) FROM %I.%I t',item.schema_name,item.table_name) INTO digest;
 result:=result||jsonb_build_object(item.schema_name||'.'||item.table_name,digest);END LOOP;RETURN result;END $$;
CREATE FUNCTION pg_temp.security_fingerprint() RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object(
 'relations',(SELECT jsonb_agg(jsonb_build_array(oid,relacl,relrowsecurity,relforcerowsecurity) ORDER BY oid) FROM pg_class WHERE relnamespace NOT IN (SELECT oid FROM pg_namespace WHERE nspname LIKE 'pg_temp_%' OR nspname LIKE 'pg_toast_temp_%')),
 'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY oid) FROM pg_policy p),
 'defaults',(SELECT jsonb_agg(to_jsonb(d) ORDER BY oid) FROM pg_default_acl d),
 'roles',(SELECT jsonb_agg(jsonb_build_array(oid,rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolconfig) ORDER BY oid) FROM pg_roles),
 'members',(SELECT jsonb_agg(to_jsonb(m) ORDER BY roleid,member,grantor) FROM pg_auth_members m),
 'function_acls',(SELECT jsonb_agg(jsonb_build_array(p.oid,p.proacl,p.proowner,p.prosecdef,p.proconfig) ORDER BY p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','p6one_delivery')),
 'triggers',(SELECT jsonb_agg(pg_get_triggerdef(t.oid) ORDER BY t.oid) FROM pg_trigger t WHERE NOT t.tgisinternal)) $$;
CREATE TEMP TABLE qa_wbs_before AS SELECT pg_temp.business_fingerprint() business,pg_temp.security_fingerprint() security;
CREATE TEMP TABLE qa_wbs_functions AS SELECT p.oid,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','p6one_delivery') AND p.prokind='f';
SELECT 'QA_TARGET_CONFIRMED' check_name,current_database();
'@
$sql=$baseline+"`n"
if($Mode -ne 'Verify'){$sql+=$migrationBody+"`n"}
# Auth-context simulation is strictly BEGIN/ROLLBACK, never inside Apply/COMMIT.
if($Mode -ne 'Apply'){$sql+="SAVEPOINT qa_cases;`n"+$tests+"`nROLLBACK TO SAVEPOINT qa_cases;`n"}
$sql+=@'
DO $check$ DECLARE changed_functions integer;BEGIN
 IF (SELECT business FROM qa_wbs_before) IS DISTINCT FROM pg_temp.business_fingerprint() THEN RAISE EXCEPTION 'BUSINESS_REFERENCE_HISTORY_NOVA_OR_COUNTER_CHANGED';END IF;
 IF (SELECT security FROM qa_wbs_before) IS DISTINCT FROM pg_temp.security_fingerprint() THEN RAISE EXCEPTION 'ACL_RLS_ROLES_GRANTS_OR_TRIGGERS_CHANGED';END IF;
 IF EXISTS(SELECT 1 FROM qa_wbs_functions b LEFT JOIN pg_proc p ON p.oid=b.oid WHERE p.oid IS NULL OR (b.definition IS DISTINCT FROM pg_get_functiondef(p.oid) AND b.oid<>'public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text)'::regprocedure)) THEN RAISE EXCEPTION 'UNRELATED_FUNCTION_OR_ALLOCATOR_CHANGED';END IF;
 IF (SELECT count(*) FROM qa_wbs_functions)<>(SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','p6one_delivery') AND p.prokind='f') THEN RAISE EXCEPTION 'FUNCTION_ADDED_OR_REMOVED';END IF;
 IF (SELECT prosecdef FROM pg_proc WHERE oid='public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text)'::regprocedure) THEN RAISE EXCEPTION 'INVOKER_CHANGED';END IF;
 IF has_function_privilege('anon','public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text)','EXECUTE') OR NOT has_function_privilege('authenticated','public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text)','EXECUTE') THEN RAISE EXCEPTION 'EXISTING_RPC_ACL_NOT_PRESERVED';END IF;
 SELECT count(*) INTO changed_functions FROM qa_wbs_functions b JOIN pg_proc p ON p.oid=b.oid WHERE b.definition IS DISTINCT FROM pg_get_functiondef(p.oid);
 RAISE NOTICE 'PASS exact diff: % existing INVOKER function body changed; zero new function, grant, ACL/RLS/role/default/trigger/generator/reference/business/history/NOVA delta after fixture rollback',changed_functions;
END $check$;
SELECT 'CHANGED_FUNCTION' check_name,p.oid::regprocedure FROM qa_wbs_functions b JOIN pg_proc p ON p.oid=b.oid WHERE b.definition IS DISTINCT FROM pg_get_functiondef(p.oid);
'@
$sql+="`n"+$(if($Mode -eq 'Apply'){'COMMIT;'}else{'ROLLBACK;'})
$sql | docker exec -i supabase_db_p6one-v18-lot0-restore psql -X -U postgres -d p6one_business_completion_20261012a -P pager=off -v ON_ERROR_STOP=1
if($LASTEXITCODE -ne 0){throw "WBS transaction $Mode failed; connection closure rolls back everything. Do not apply on failure."}
