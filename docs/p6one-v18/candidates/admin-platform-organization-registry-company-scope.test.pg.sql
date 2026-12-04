\set ON_ERROR_STOP on
\ir admin-platform-organization-registry.test.pg.sql
\ir admin-platform-organization-registry.sql

INSERT INTO public.organizations(id,name,slug,type) VALUES
 ('40000000-0000-4000-8000-000000000001','Accessible personal space','personal-self','personal'),
 ('40000000-0000-4000-8000-000000000002','Private other space','personal-other','personal');
INSERT INTO public.organization_members(organization_id,user_id,role,status) VALUES
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','owner','active'),
 ('20000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000003','admin','active');

\ir admin-platform-organization-registry-company-scope.sql
SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
SET test.session='10000000-0000-4000-8000-000000000008';
DO $$
DECLARE
 v_company constant text:='20000000-0000-4000-8000-000000000007';
 v_private constant text:='40000000-0000-4000-8000-000000000002';
 v_self constant text:='40000000-0000-4000-8000-000000000001';
 v_exact jsonb:=public.p6_admin_platform_organization_registry(0,'registry_reference',v_company);
 v_first jsonb:=public.p6_admin_platform_organization_registry(0,'registry',NULL);
 v_second jsonb:=public.p6_admin_platform_organization_registry(50,'registry',NULL);
BEGIN
 IF (v_exact->>'total')::integer<>1 OR v_exact#>>'{rows,0,slug}'<>'customer-live'
 OR (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(v_exact#>'{rows,0}') key)
    IS DISTINCT FROM ARRAY['created_at','id','name','slug','type']
 OR (public.p6_admin_platform_organization_registry(0,'registry_name','CUSTOMER')->>'total')::integer<>1
 OR (public.p6_admin_platform_organization_registry(0,'registry_slug','CUSTOMER-LIVE')->>'total')::integer<>1
 THEN RAISE EXCEPTION 'missing or expanded administrative company identity'; END IF;

 IF (public.p6_admin_platform_organization_registry(0,'reference',v_company)->>'total')::integer<>0
 OR EXISTS(SELECT FROM public.organizations WHERE id=v_company::uuid)
 OR (public.p6_admin_platform_organization_registry(0,'registry_reference',v_private)->>'total')::integer<>0
 OR (public.p6_admin_platform_organization_registry(0,'registry_reference',v_self)->>'total')::integer<>1
 OR (public.p6_admin_platform_organization_registry(0,NULL,NULL)->>'total')::integer<>60
 THEN RAISE EXCEPTION 'legacy contract identity, personal scope or table RLS broadened'; END IF;

 IF (v_first->>'total')::integer<>63 OR (v_second->>'total')::integer<>63
 OR jsonb_array_length(v_first->'rows')<>50 OR jsonb_array_length(v_second->'rows')<>13
 OR EXISTS(SELECT FROM jsonb_array_elements(v_first->'rows') a
  JOIN jsonb_array_elements(v_second->'rows') b ON a->>'id'=b->>'id')
 THEN RAISE EXCEPTION 'registry pagination does not cover the expected population'; END IF;

 PERFORM set_config('test.actor','10000000-0000-4000-8000-000000000003',false);
 BEGIN
  PERFORM public.p6_admin_platform_organization_registry(0,'registry_reference',v_company);
  RAISE EXCEPTION 'tenant admin unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF;
 END;
 PERFORM set_config('test.actor','10000000-0000-4000-8000-000000000001',false),set_config('test.aal','aal1',false);
 BEGIN
  PERFORM public.p6_admin_platform_organization_registry(0,'registry',NULL);
  RAISE EXCEPTION 'AAL1 unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF;
 END;
 PERFORM set_config('test.aal','aal2',false),set_config('test.session','',false);
 BEGIN
  PERFORM public.p6_admin_platform_organization_registry(0,'registry',NULL);
  RAISE EXCEPTION 'inactive session unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'SESSION_REQUIRED' THEN RAISE; END IF;
 END;
END
$$;
RESET ROLE;

\ir admin-platform-organization-registry-company-scope-rollback.sql
SET ROLE authenticated;
SET test.session='10000000-0000-4000-8000-000000000008';
DO $$
BEGIN
 IF (public.p6_admin_platform_organization_registry(0,NULL,NULL)->>'total')::integer<>60
 OR (public.p6_admin_platform_organization_registry(0,'reference','20000000-0000-4000-8000-000000000007')->>'total')::integer<>0
 THEN RAISE EXCEPTION 'rollback does not restore legacy visibility'; END IF;
 BEGIN
  PERFORM public.p6_admin_platform_organization_registry(0,'registry',NULL);
  RAISE EXCEPTION 'registry mode retained after rollback';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'VALIDATION_ERROR' THEN RAISE; END IF;
 END;
END
$$;
RESET ROLE;
DO $$
BEGIN
 IF (SELECT count(*) FROM public.organizations)<>64
 OR (SELECT count(*) FROM public.organization_members)<>62
 OR (SELECT count(*) FROM public.authorization_audit_logs)<>2
 THEN RAISE EXCEPTION 'company registry or rollback changed operational data'; END IF;
END
$$;
\echo ADMIN_PLATFORM_ORGANIZATION_REGISTRY_COMPANY_SCOPE_PASS
