-- Explicitly authorized clone only. Run inside a transaction.
DO $$ BEGIN
 IF current_database()<>'p6one_business_completion_20261012a' THEN RAISE EXCEPTION 'QA_DATABASE_REQUIRED';END IF;
END $$;
CREATE FUNCTION pg_temp.quality_numbering_state() RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r record; fingerprint text; rows jsonb:='{}'; security jsonb;
BEGIN
 FOR r IN SELECT n.nspname,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('public','p6one_delivery') AND c.relkind IN ('r','p') ORDER BY 1,2 LOOP
  EXECUTE format('SELECT md5(coalesce(string_agg(to_jsonb(t)::text,'''' ORDER BY to_jsonb(t)::text),'''')) FROM %I.%I t',r.nspname,r.relname) INTO fingerprint;
  rows:=rows||jsonb_build_object(r.nspname||'.'||r.relname,fingerprint);
 END LOOP;
 SELECT jsonb_build_object(
 'roles',(SELECT md5(string_agg(jsonb_build_array(rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolvaliduntil)::text,'' ORDER BY oid)) FROM pg_roles),
 'memberships',(SELECT md5(coalesce(string_agg(to_jsonb(m)::text,'' ORDER BY roleid,member,grantor),'')) FROM pg_auth_members m),
 'relations',(SELECT md5(string_agg(jsonb_build_array(oid,relowner,relacl,relrowsecurity,relforcerowsecurity)::text,'' ORDER BY oid)) FROM pg_class WHERE relnamespace IN ('public'::regnamespace,'p6one_delivery'::regnamespace)),
 'policies',(SELECT md5(coalesce(string_agg(to_jsonb(p)::text,'' ORDER BY oid),'')) FROM pg_policy p),
 'schemas',(SELECT md5(string_agg(jsonb_build_array(oid,nspowner,nspacl)::text,'' ORDER BY oid)) FROM pg_namespace WHERE nspname IN ('public','p6one_delivery')),
 'functions',(SELECT md5(string_agg(jsonb_build_array(oid,proowner,proacl,prosecdef,proconfig)::text,'' ORDER BY oid)) FROM pg_proc WHERE pronamespace IN ('public'::regnamespace,'p6one_delivery'::regnamespace))
 ) INTO security;
 RETURN jsonb_build_object('rows',rows,'security',security);
END $$;
CREATE TEMP TABLE qa_numbering_before ON COMMIT DROP AS SELECT pg_temp.quality_numbering_state() state;
CREATE TEMP TABLE qa_numbering_definitions ON COMMIT DROP AS
 SELECT oid,oid::regprocedure::text signature,pg_get_functiondef(oid) definition
 FROM pg_proc WHERE pronamespace IN ('public'::regnamespace,'p6one_delivery'::regnamespace);
SELECT entity_type,year,counter,prefix,padding FROM p6one_delivery.counters ORDER BY organization_id,entity_type,year;
SELECT organization_id,sequence_kind,sequence_year,last_value FROM public.project_number_sequences ORDER BY 1,2,3;
