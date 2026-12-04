-- Opt-in platform registry of company identities. Legacy modes still gate contract lookup.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_admin_platform_organization_registry.read_page(integer,text,text)');
 v_wrapper regprocedure:=to_regprocedure('public.p6_admin_platform_organization_registry(integer,text,text)');
 v_definition text;
 v_declare constant text:=$anchor$ v_actor uuid:=auth.uid();
 v_reference uuid;$anchor$;
 v_declare_new constant text:=$anchor$ v_actor uuid:=auth.uid();
 v_company_registry boolean:=coalesce(p_field IN ('registry','registry_name','registry_slug','registry_reference'),false);
 v_reference uuid;$anchor$;
 v_validate constant text:=$anchor$ IF p_offset IS NULL OR p_offset<0 OR p_offset>100000 OR p_offset%50<>0$anchor$;
 v_validate_new constant text:=$anchor$ IF v_company_registry THEN
  p_field:=CASE p_field WHEN 'registry_name' THEN 'name' WHEN 'registry_slug' THEN 'slug'
    WHEN 'registry_reference' THEN 'reference' END;
 END IF;

 IF p_offset IS NULL OR p_offset<0 OR p_offset>100000 OR p_offset%50<>0$anchor$;
 v_scope constant text:=$anchor$   )))
 ), page AS ($anchor$;
 v_scope_new constant text:=$anchor$   )) OR (v_company_registry AND o.type='company'))
 ), page AS ($anchor$;
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '91625640eefe51527ea6f65cfb4b85f8'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_wrapper) IS DISTINCT FROM 'c2e4b6bc219754d7c80bf09c6a4a3ff8'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_REGISTRY_BASELINE_DRIFT'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 IF cardinality(string_to_array(v_definition,v_declare)) IS DISTINCT FROM 2
 OR cardinality(string_to_array(v_definition,v_validate)) IS DISTINCT FROM 2
 OR cardinality(string_to_array(v_definition,v_scope)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_REGISTRY_ANCHOR_DRIFT'; END IF;
 EXECUTE replace(replace(replace(v_definition,v_declare,v_declare_new),v_validate,v_validate_new),v_scope,v_scope_new);
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '399d9ef294ff9805e1137a5b1415e6c1'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_REGISTRY_RESULT_DRIFT'; END IF;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
