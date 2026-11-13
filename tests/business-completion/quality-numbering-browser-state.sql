BEGIN;
CREATE TEMP TABLE qa_browser_number_rows(table_name text,id uuid,row_hash text) ON COMMIT DROP;
DO $$ DECLARE t text;BEGIN
 IF current_database()<>'p6one_business_completion_20261012a' THEN RAISE EXCEPTION 'QA_DATABASE_REQUIRED';END IF;
 FOREACH t IN ARRAY ARRAY['project_audits','project_risks','project_nonconformities','project_deliverables','project_projects'] LOOP
  EXECUTE format('INSERT INTO qa_browser_number_rows SELECT %L,id,md5(to_jsonb(r)::text) FROM public.%I r',t,t);
 END LOOP;
END $$;
SELECT jsonb_build_object('rows',(SELECT jsonb_agg(to_jsonb(r) ORDER BY table_name,id) FROM qa_browser_number_rows r),
 'counters',(SELECT jsonb_agg(to_jsonb(c) ORDER BY organization_id,entity_type,year) FROM p6one_delivery.counters c),
 'novaRelated',(SELECT jsonb_object_agg(key,value) FROM (
 SELECT 'actions' key,md5(coalesce(string_agg(to_jsonb(r)::text,'' ORDER BY id),'')) value FROM public.project_actions r WHERE project_id='7414c12d-a00e-4450-821f-7f09455b868e'
 UNION ALL SELECT 'auditEvents',md5(coalesce(string_agg(to_jsonb(r)::text,'' ORDER BY id),'')) FROM public.project_audit_events r WHERE project_id='7414c12d-a00e-4450-821f-7f09455b868e'
 UNION ALL SELECT 'responses',md5(coalesce(string_agg(to_jsonb(r)::text,'' ORDER BY id),'')) FROM public.project_audit_responses r WHERE project_id='7414c12d-a00e-4450-821f-7f09455b868e') v),
 'security',jsonb_build_object(
 'roles',(SELECT md5(string_agg(jsonb_build_array(rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolvaliduntil)::text,'' ORDER BY oid)) FROM pg_roles),
 'memberships',(SELECT md5(coalesce(string_agg(to_jsonb(m)::text,'' ORDER BY roleid,member,grantor),'')) FROM pg_auth_members m),
 'relations',(SELECT md5(string_agg(jsonb_build_array(oid,relowner,relacl,relrowsecurity,relforcerowsecurity)::text,'' ORDER BY oid)) FROM pg_class WHERE relnamespace IN ('public'::regnamespace,'p6one_delivery'::regnamespace)),
 'policies',(SELECT md5(coalesce(string_agg(to_jsonb(p)::text,'' ORDER BY oid),'')) FROM pg_policy p),
 'functions',(SELECT md5(string_agg(jsonb_build_array(oid,proowner,proacl,prosecdef,proconfig)::text,'' ORDER BY oid)) FROM pg_proc WHERE pronamespace IN ('public'::regnamespace,'p6one_delivery'::regnamespace))));
ROLLBACK;
