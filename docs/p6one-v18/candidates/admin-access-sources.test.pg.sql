\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA p6one_admin_membership;
CREATE FUNCTION p6one_admin_membership.require_authority(p_tenant uuid)
RETURNS text LANGUAGE plpgsql STABLE AS $$
BEGIN
 IF current_setting('fixture.aal',true) IS DISTINCT FROM 'aal2'
 OR p_tenant::text IS DISTINCT FROM current_setting('fixture.allowed_tenant',true)
 THEN RAISE EXCEPTION 'DENIED' USING ERRCODE='42501'; END IF;
 RETURN 'tenant_admin';
END
$$;
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text);
CREATE TABLE public.canonical_role_permissions(role_key text,module_key text,permission_key text);
CREATE TABLE public.canonical_access_grants (
 id uuid,organization_id uuid,user_id uuid,module_key text,permission_key text,scope_key text,scope_id uuid,
 effect text,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz,created_at timestamptz
);
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_access_grants ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.organization_members,public.canonical_role_permissions,public.canonical_access_grants TO authenticated;
INSERT INTO public.organization_members VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','user'),
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','admin');
INSERT INTO public.canonical_role_permissions VALUES ('member','projects','READ'),('tenant_admin','admin','ADMIN');
INSERT INTO public.canonical_access_grants VALUES
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','projects','READ','project',NULL,'allow',NOW(),NULL,NULL,NOW()),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','finance','READ','project',NULL,'deny',NOW(),NULL,NULL,NOW());
\ir admin-access-sources.sql
SET ROLE authenticated;
SET fixture.aal='aal2';
SET fixture.allowed_tenant='10000000-0000-0000-0000-000000000001';
DO $$
DECLARE
 v_tenant uuid := '10000000-0000-0000-0000-000000000001';
 v_user uuid := '20000000-0000-0000-0000-000000000001';
 v_other uuid := '20000000-0000-0000-0000-000000000002';
 v_payload jsonb;
BEGIN
 IF EXISTS(SELECT FROM public.canonical_access_grants) THEN RAISE EXCEPTION 'Direct RLS opened'; END IF;
 v_payload:=public.p6_admin_access_sources(v_tenant,ARRAY[v_user]);
 IF jsonb_array_length(v_payload->'rules')<>1 OR jsonb_array_length(v_payload->'role_permissions')<>1
 OR v_payload#>>'{rules,0,user_id}'<>v_user::text OR v_payload#>>'{role_permissions,0,role_key}'<>'member'
 THEN RAISE EXCEPTION 'Projection beyond scope or incomplete'; END IF;
 BEGIN
   PERFORM public.p6_admin_access_sources(v_tenant,ARRAY[v_user,v_other]);
   RAISE EXCEPTION 'Cross tenant recipient accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM public.p6_admin_access_sources(v_tenant,ARRAY[v_user,v_user]);
   RAISE EXCEPTION 'Duplicate recipient accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
   PERFORM public.p6_admin_access_sources(v_tenant,ARRAY[v_user]);
   RAISE EXCEPTION 'AAL1 accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$
BEGIN
 IF has_function_privilege('anon','public.p6_admin_access_sources(uuid,uuid[])','execute')
 OR has_function_privilege('service_role','public.p6_admin_access_sources(uuid,uuid[])','execute')
 THEN RAISE EXCEPTION 'Unexpected EXECUTE'; END IF;
END $$;
\ir admin-access-sources-rollback.sql
DO $$
BEGIN
 IF to_regprocedure('public.p6_admin_access_sources(uuid,uuid[])') IS NOT NULL
 OR (SELECT count(*) FROM public.canonical_access_grants)<>2
 THEN RAISE EXCEPTION 'Rollback did not preserve stores'; END IF;
END $$;
SELECT 'ADMIN_ACCESS_SOURCES_ISOLATED_PASS';
