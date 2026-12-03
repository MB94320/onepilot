\set ON_ERROR_STOP on
\ir admin-platform-organization-create.test.pg.sql
\ir admin-platform-organization-create.sql

ALTER TABLE public.organizations ADD COLUMN created_at timestamptz NOT NULL DEFAULT statement_timestamp();
ALTER TABLE public.organization_members ADD COLUMN starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 ADD COLUMN ends_at timestamptz;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT SELECT ON public.organizations,public.organization_members TO authenticated;
CREATE POLICY membership_self ON public.organization_members FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY organizations_member_select ON public.organizations FOR SELECT TO authenticated
 USING(EXISTS(SELECT FROM public.organization_members m WHERE m.organization_id=id
              AND m.user_id=auth.uid() AND m.status='active'));

INSERT INTO public.organizations(id,name,slug,type,owner_user_id) VALUES
 ('20000000-0000-4000-8000-000000000001','ORION','orion-freelance','company','10000000-0000-4000-8000-000000000002'),
 ('20000000-0000-4000-8000-000000000002','NEXA [50%]_','nexa-conseil','company','10000000-0000-4000-8000-000000000002'),
 ('20000000-0000-4000-8000-000000000003','ASTERIA','asteria-industries','company','10000000-0000-4000-8000-000000000002'),
 ('20000000-0000-4000-8000-000000000006','Unverified','qa-unverified','company','10000000-0000-4000-8000-000000000002'),
 ('20000000-0000-4000-8000-000000000007','Customer','customer-live','company','10000000-0000-4000-8000-000000000002'),
 ('20000000-0000-4000-8000-000000000008','Past tenant','qa-past','company','10000000-0000-4000-8000-000000000002');
INSERT INTO public.organization_members(organization_id,user_id,role,status)
 SELECT id,'10000000-0000-4000-8000-000000000001','admin','active' FROM public.organizations
 WHERE slug IN ('orion-freelance','nexa-conseil','asteria-industries');
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at,ends_at) VALUES
 ('20000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000001','admin','active',
  statement_timestamp()-interval '2 days',statement_timestamp()-interval '1 day');
INSERT INTO public.authorization_audit_logs(user_id,target_user_id,organization_id,module_key,action_key,
  resource_type,resource_id,decision,decision_source,reason,session_id,metadata)
 VALUES ('10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000006','administration','organization_created','organization',
  '20000000-0000-4000-8000-000000000006','allow','platform_superadmin','Unrelated actor creation',
  '10000000-0000-4000-8000-000000000008','{"slug":"qa-unverified","first_role":"owner","type":"company"}');

\ir admin-platform-organization-registry.sql

DO $$
BEGIN
 IF (SELECT proargnames FROM pg_proc WHERE oid=to_regprocedure('public.p6_admin_platform_organization_registry(integer,text,text)'))
      IS DISTINCT FROM ARRAY['p_offset','p_field','p_query']
 THEN RAISE EXCEPTION 'the public RPC must expose the named PostgREST argument contract'; END IF;
END
$$;
SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
SET test.session='10000000-0000-4000-8000-000000000008';
DO $$
DECLARE
 v_page jsonb;
BEGIN
 IF EXISTS(SELECT FROM public.organizations WHERE slug='qa-example')
 THEN RAISE EXCEPTION 'membership RLS broadened'; END IF;
 v_page:=public.p6_admin_platform_organization_registry(0,NULL,NULL);
 IF (v_page->>'total')::integer<>4 OR
  (SELECT array_agg(row->>'slug' ORDER BY row->>'slug') FROM jsonb_array_elements(v_page->'rows') row)
   IS DISTINCT FROM ARRAY['asteria-industries','nexa-conseil','orion-freelance','qa-example']
 THEN RAISE EXCEPTION 'registry did not preserve memberships and exact synthetic scope'; END IF;
 v_page:=public.p6_admin_platform_organization_registry(p_offset=>0,p_field=>'reference',p_query=>'10000000-0000-4000-8000-000000000004');
 IF (v_page->>'total')::integer<>1 OR v_page#>>'{rows,0,slug}'<>'qa-example' OR
    (SELECT count(*) FROM jsonb_object_keys(v_page#>'{rows,0}'))<>5
 THEN RAISE EXCEPTION 'new organization administrative data not returned exactly'; END IF;
 IF (public.p6_admin_platform_organization_registry(0,'name','[50%]_')->>'total')::integer<>1
 OR (public.p6_admin_platform_organization_registry(0,'name','%Wild*')->>'total')::integer<>0
 OR (public.p6_admin_platform_organization_registry(0,'slug','QA-EXAMPLE')->>'total')::integer<>1
 OR (public.p6_admin_platform_organization_registry(0,'reference','20000000-0000-4000-8000-000000000007')->>'total')::integer<>0
 THEN RAISE EXCEPTION 'literal filters or exclusion did not match'; END IF;
 BEGIN
  PERFORM public.p6_admin_platform_organization_registry(1,NULL,NULL);
  RAISE EXCEPTION 'invalid offset unexpectedly accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
 PERFORM set_config('test.aal','aal1',false);
 BEGIN
  PERFORM public.p6_admin_platform_organization_registry(0,NULL,NULL);
  RAISE EXCEPTION 'AAL1 unexpectedly accepted';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF;
 END;
 PERFORM set_config('test.aal','aal2',false),set_config('test.actor','10000000-0000-4000-8000-000000000002',false);
 BEGIN
  PERFORM public.p6_admin_platform_organization_registry(0,NULL,NULL);
  RAISE EXCEPTION 'tenant owner unexpectedly accepted';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF;
 END;
 PERFORM set_config('test.actor','10000000-0000-4000-8000-000000000001',false),set_config('test.session','',false);
 BEGIN
  PERFORM public.p6_admin_platform_organization_registry(0,NULL,NULL);
  RAISE EXCEPTION 'inactive session unexpectedly accepted';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'SESSION_REQUIRED' THEN RAISE; END IF;
 END;
END
$$;
RESET ROLE;

WITH extra AS (
 INSERT INTO public.organizations(id,name,slug,type)
 SELECT ('30000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'Page fixture '||n,'qa-page-'||n,'company'
 FROM generate_series(1,55) n RETURNING id
)
INSERT INTO public.organization_members(organization_id,user_id,role,status)
 SELECT id,'10000000-0000-4000-8000-000000000001','admin','active' FROM extra;
SET ROLE authenticated;
SET test.session='10000000-0000-4000-8000-000000000008';
DO $$
DECLARE
 v_first jsonb:=public.p6_admin_platform_organization_registry(0,NULL,NULL);
 v_second jsonb:=public.p6_admin_platform_organization_registry(50,NULL,NULL);
BEGIN
 IF (v_first->>'total')::integer<>59 OR (v_second->>'total')::integer<>59
 OR jsonb_array_length(v_first->'rows')<>50 OR jsonb_array_length(v_second->'rows')<>9
 OR EXISTS(SELECT FROM jsonb_array_elements(v_first->'rows') a
   JOIN jsonb_array_elements(v_second->'rows') b ON a->>'id'=b->>'id')
 THEN RAISE EXCEPTION 'registry paging duplicates or loses authorized records'; END IF;
END
$$;
RESET ROLE;

DO $$
BEGIN
 IF has_function_privilege('anon','public.p6_admin_platform_organization_registry(integer,text,text)','execute')
 OR has_function_privilege('service_role','public.p6_admin_platform_organization_registry(integer,text,text)','execute')
 OR NOT has_function_privilege('authenticated','public.p6_admin_platform_organization_registry(integer,text,text)','execute')
 THEN RAISE EXCEPTION 'registry RPC grant mismatch'; END IF;
END
$$;
\ir admin-platform-organization-registry-rollback.sql
DO $$
BEGIN
 IF to_regnamespace('p6one_admin_platform_organization_registry') IS NOT NULL
 OR to_regprocedure('public.p6_admin_platform_organization_registry(integer,text,text)') IS NOT NULL
 OR (SELECT count(*) FROM public.organizations)<>62
 OR (SELECT count(*) FROM public.organization_members)<>60
 OR (SELECT count(*) FROM public.authorization_audit_logs)<>2
 THEN RAISE EXCEPTION 'rollback changes operational data or retains entry point'; END IF;
END
$$;
\echo ADMIN_PLATFORM_ORGANIZATION_REGISTRY_PASS
