-- QA-only assertions around the explicitly authorized repair transaction.
DO $$ BEGIN IF current_database()<>'p6one_business_completion_20261012a' THEN RAISE EXCEPTION 'QA_DATABASE_REQUIRED';END IF;END $$;
CREATE TEMP TABLE qa_audits_before ON COMMIT DROP AS SELECT id,to_jsonb(a) value FROM public.project_audits a;
CREATE TEMP TABLE qa_events_before ON COMMIT DROP AS SELECT id,to_jsonb(e) value FROM public.project_audit_events e;
CREATE FUNCTION pg_temp.audit_qa_catalog_state() RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object(
 'roles',(SELECT md5(string_agg(jsonb_build_array(rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolvaliduntil)::text,'' ORDER BY oid)) FROM pg_roles),
 'memberships',(SELECT md5(coalesce(string_agg(to_jsonb(m)::text,'' ORDER BY roleid,member,grantor),'')) FROM pg_auth_members m),
 'tables',(SELECT md5(string_agg(jsonb_build_array(oid,relowner,relacl,relrowsecurity,relforcerowsecurity)::text,'' ORDER BY oid)) FROM pg_class WHERE relkind IN ('r','p','v') AND relnamespace IN (SELECT oid FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname<>'information_schema')),
 'policies',(SELECT md5(coalesce(string_agg(to_jsonb(p)::text,'' ORDER BY oid),'')) FROM pg_policy p),
 'functions',(SELECT md5(string_agg(jsonb_build_array(oid,proowner,proacl,prosecdef,proconfig)::text,'' ORDER BY oid)) FROM pg_proc WHERE pronamespace IN (SELECT oid FROM pg_namespace WHERE nspname IN ('public','p6one_delivery'))),
 'projects',(SELECT md5(coalesce(string_agg(to_jsonb(p)::text,'' ORDER BY id),'')) FROM public.project_projects p),
 'responses',(SELECT md5(coalesce(string_agg(to_jsonb(p)::text,'' ORDER BY id),'')) FROM public.project_audit_responses p),
 'actions',(SELECT md5(coalesce(string_agg(to_jsonb(p)::text,'' ORDER BY id),'')) FROM public.project_actions p),
 'ncs',(SELECT md5(coalesce(string_agg(to_jsonb(p)::text,'' ORDER BY id),'')) FROM public.project_nonconformities p),
 'canonicalEvents',(SELECT md5(coalesce(string_agg(to_jsonb(p)::text,'' ORDER BY id),'')) FROM public.canonical_audit_events p)
 );
$$;
CREATE TEMP TABLE qa_catalog_before ON COMMIT DROP AS SELECT pg_temp.audit_qa_catalog_state() value;
