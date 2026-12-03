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
 RETURN current_setting('fixture.role',true);
END
$$;
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text,PRIMARY KEY(organization_id,user_id));
CREATE TABLE public.canonical_role_permissions(role_key text,module_key text,permission_key text);
CREATE TABLE public.canonical_access_grants (
 id uuid PRIMARY KEY,organization_id uuid NOT NULL,user_id uuid NOT NULL,module_key text,permission_key text,scope_key text,scope_id uuid,
 effect text,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz,created_at timestamptz NOT NULL
);
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_access_grants ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.organization_members,public.canonical_role_permissions,public.canonical_access_grants TO authenticated;
INSERT INTO public.organization_members VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','user'),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','user'),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000003','user'),
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000004','admin');
INSERT INTO public.canonical_role_permissions VALUES ('member','projects','READ'),('tenant_admin','admin','ADMIN');
INSERT INTO public.canonical_access_grants
 SELECT ('30000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,
   CASE WHEN n=323 THEN '10000000-0000-0000-0000-000000000002'::uuid ELSE '10000000-0000-0000-0000-000000000001'::uuid END,
   CASE WHEN n=322 THEN '20000000-0000-0000-0000-000000000002'::uuid WHEN n=323 THEN '20000000-0000-0000-0000-000000000004'::uuid ELSE '20000000-0000-0000-0000-000000000001'::uuid END,
   'projects','READ','project',NULL,'allow',NOW(),NULL,CASE WHEN n <= 10 THEN NOW() ELSE NULL END,
   CASE WHEN n <= 2 THEN '2026-04-04T00:00:00Z'::timestamptz ELSE '2025-03-03T00:00:00Z'::timestamptz END
 FROM generate_series(1,323) n;
\ir admin-access-sources.sql
\ir admin-access-rule-page.sql

SET ROLE authenticated;
SET fixture.aal='aal2';
SET fixture.role='tenant_admin';
SET fixture.allowed_tenant='10000000-0000-0000-0000-000000000001';
DO $test$
DECLARE
 tenant CONSTANT uuid := '10000000-0000-0000-0000-000000000001';
 another_tenant CONSTANT uuid := '10000000-0000-0000-0000-000000000002';
 recipient CONSTANT uuid := '20000000-0000-0000-0000-000000000001';
 another_recipient CONSTANT uuid := '20000000-0000-0000-0000-000000000002';
 empty_recipient CONSTANT uuid := '20000000-0000-0000-0000-000000000003';
 foreign_recipient CONSTANT uuid := '20000000-0000-0000-0000-000000000004';
 payload jsonb;
 cursor_data jsonb;
 all_ids uuid[] := '{}';
 page_number integer;
BEGIN
 IF EXISTS (SELECT FROM public.canonical_access_grants) THEN RAISE EXCEPTION 'Direct RLS opened'; END IF;
 FOR page_number IN 1..4 LOOP
   payload := public.p6_admin_access_rule_page(tenant,recipient,100,
     (cursor_data->>'created_at')::timestamptz,(cursor_data->>'id')::uuid);
   IF payload->>'organization_id' IS DISTINCT FROM tenant::text OR payload->>'recipient_id' IS DISTINCT FROM recipient::text
      OR payload#>>'{coverage,from_start}' IS DISTINCT FROM (page_number=1)::text
      OR payload#>>'{coverage,has_more}' IS DISTINCT FROM (page_number<4)::text
      OR payload#>>'{coverage,returned}' IS DISTINCT FROM (CASE WHEN page_number<4 THEN '100' ELSE '21' END)
      OR EXISTS (SELECT FROM jsonb_array_elements(payload->'rules') r
                 WHERE r->>'organization_id'<>tenant::text OR r->>'user_id'<>recipient::text
                 OR r ? 'justification' OR r ? 'granted_by')
   THEN RAISE EXCEPTION 'Invalid tenant bound page or coverage'; END IF;
   all_ids := all_ids || ARRAY(SELECT (value->>'id')::uuid FROM jsonb_array_elements(payload->'rules'));
   cursor_data := payload->'next_cursor';
   IF page_number<4 AND (cursor_data->>'id') IS DISTINCT FROM (payload->'rules'->99->>'id') THEN
      RAISE EXCEPTION 'Cursor does not refer to last emitted item';
   END IF;
 END LOOP;
 IF cursor_data IS DISTINCT FROM 'null'::jsonb
 OR all_ids IS DISTINCT FROM ARRAY(
   SELECT ('30000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid
   FROM generate_series(1,321) n ORDER BY (n<=2) DESC,n DESC
 ) THEN RAISE EXCEPTION 'Missing, duplicated or misordered rules'; END IF;
 IF (public.p6_admin_access_rule_page(tenant,empty_recipient)->'coverage')
    IS DISTINCT FROM '{"from_start":true,"has_more":false,"returned":0}'::jsonb
 THEN RAISE EXCEPTION 'Authorized empty not recognized'; END IF;
 IF jsonb_array_length(public.p6_admin_access_sources(tenant,ARRAY[recipient])->'rules')<>251
 THEN RAISE EXCEPTION 'Original projection changed'; END IF;

 BEGIN
   PERFORM public.p6_admin_access_rule_page(tenant,foreign_recipient);
   RAISE EXCEPTION 'Cross tenant recipient accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM public.p6_admin_access_rule_page(another_tenant,foreign_recipient);
   RAISE EXCEPTION 'Cross tenant scope accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM public.p6_admin_access_rule_page(tenant,recipient,20,'2025-03-03T00:00:00Z','30000000-0000-0000-0000-000000000322');
   RAISE EXCEPTION 'Cursor belongs to the other recipient';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
   PERFORM public.p6_admin_access_rule_page(tenant,another_recipient,20,'2025-03-02T00:00:00Z','30000000-0000-0000-0000-000000000322');
   RAISE EXCEPTION 'Cursor with wrong date accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
   PERFORM public.p6_admin_access_rule_page(tenant,recipient,20,'2025-03-03T00:00:00Z');
   RAISE EXCEPTION 'Incomplete cursor accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
   PERFORM public.p6_admin_access_rule_page(tenant,recipient,101);
   RAISE EXCEPTION 'Unbounded page accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('fixture.role','member',true);
 BEGIN
   PERFORM public.p6_admin_access_rule_page(tenant,recipient);
   RAISE EXCEPTION 'Ordinary member accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.role','tenant_owner',true);
 IF (public.p6_admin_access_rule_page(tenant,recipient,1)#>>'{coverage,returned}') IS DISTINCT FROM '1'
 THEN RAISE EXCEPTION 'Owner denied'; END IF;
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
   PERFORM public.p6_admin_access_rule_page(tenant,recipient);
   RAISE EXCEPTION 'AAL1 accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$test$;
RESET ROLE;

DO $$
BEGIN
 IF has_function_privilege('anon','public.p6_admin_access_rule_page(uuid,uuid,integer,timestamptz,uuid)','execute')
 OR has_function_privilege('service_role','public.p6_admin_access_rule_page(uuid,uuid,integer,timestamptz,uuid)','execute')
 OR NOT has_function_privilege('authenticated','public.p6_admin_access_rule_page(uuid,uuid,integer,timestamptz,uuid)','execute')
 OR NOT EXISTS(SELECT FROM pg_class WHERE oid='public.canonical_access_grants'::regclass AND relrowsecurity)
 THEN RAISE EXCEPTION 'Unexpected EXECUTE or RLS'; END IF;
END $$;
\ir admin-access-rule-page-rollback.sql
DO $$
BEGIN
 IF to_regprocedure('public.p6_admin_access_rule_page(uuid,uuid,integer,timestamptz,uuid)') IS NOT NULL
 OR to_regclass('public.p6_admin_access_rule_page_idx') IS NOT NULL
 OR to_regprocedure('public.p6_admin_access_sources(uuid,uuid[])') IS NULL
 OR (SELECT count(*) FROM public.canonical_access_grants)<>323
 THEN RAISE EXCEPTION 'Rollback did not preserve stores and original projection'; END IF;
END $$;
SELECT 'ADMIN_ACCESS_RULE_PAGE_ISOLATED_PASS';
