\set ON_ERROR_STOP on
\ir admin-platform-organization-members.test.pg.sql
\ir admin-platform-organization-members.sql
\ir admin-platform-organization-registry-company-scope.sql
\ir admin-platform-organization-create-rpc-argument-names.sql

CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('test.aal',true),'iss',current_setting('test.issuer',true),
  'role',current_setting('test.jwt_role',true))
$$;
CREATE TEMP TABLE provenance_baseline AS
 SELECT oid,oid::regprocedure::text AS signature,md5(prosrc) AS body_hash,proacl,prosecdef,proowner FROM pg_proc WHERE oid IN (
  'p6one_admin_organization_create.create_company(uuid,text,text,uuid,text)'::regprocedure,
  'p6one_admin_organization_designation.governed_company(uuid)'::regprocedure,
  'p6one_admin_platform_organization_registry.read_page(integer,text,text)'::regprocedure);
\ir admin-platform-organization-provenance.sql
SELECT b.signature,b.body_hash AS before_md5,md5(p.prosrc) AS after_md5
 FROM provenance_baseline b JOIN pg_proc p USING (oid) ORDER BY 1;

SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
SET test.issuer='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET test.jwt_role='authenticated';
SET test.session='10000000-0000-4000-8000-000000000008';
SET ROLE authenticated;
SELECT public.p6_admin_create_organization('40000000-0000-4000-8000-000000000001','Synthetic marked',
 'qa-provenance-marked','10000000-0000-4000-8000-000000000002','Local qualification only');
RESET ROLE;

INSERT INTO public.organizations(id,name,slug,type) VALUES
 ('40000000-0000-4000-8000-000000000002','Unverified','qa-unverified-provenance','company'),
 ('40000000-0000-4000-8000-000000000003','Wrong project','qa-wrong-project','company'),
 ('40000000-0000-4000-8000-000000000004','Mismatched target','qa-mismatched-target','company');
INSERT INTO public.authorization_audit_logs(user_id,target_user_id,organization_id,module_key,action_key,resource_type,
 resource_id,decision,decision_source,reason,session_id,metadata)
SELECT auth.uid(),'10000000-0000-4000-8000-000000000002',o.id,'administration','organization_created','organization',
 CASE WHEN o.slug='qa-mismatched-target' THEN '40000000-0000-4000-8000-000000000003'::uuid ELSE o.id END,
 'allow','platform_superadmin','Local negative fixture','10000000-0000-4000-8000-000000000008',
 jsonb_build_object('slug',o.slug,'first_role','owner','type','company') ||
 CASE WHEN o.slug='qa-wrong-project' THEN '{"provisioning_scope":"synthetic_demo","project_ref":"other-project"}'::jsonb ELSE '{}'::jsonb END
 FROM public.organizations o WHERE o.slug IN ('qa-wrong-project','qa-mismatched-target');

DO $$
BEGIN
 IF NOT EXISTS(SELECT FROM public.authorization_audit_logs a
   WHERE a.organization_id='40000000-0000-4000-8000-000000000001' AND a.action_key='organization_created'
    AND a.metadata@>'{"slug":"qa-provenance-marked","provisioning_scope":"synthetic_demo","project_ref":"rstazhtzkfftspusooqc"}')
 THEN RAISE EXCEPTION 'real provisioning did not mark provenance'; END IF;
 IF EXISTS(SELECT FROM provenance_baseline b JOIN pg_proc p USING (oid)
   WHERE (b.proacl,b.prosecdef,b.proowner) IS DISTINCT FROM (p.proacl,p.prosecdef,p.proowner))
 THEN RAISE EXCEPTION 'ACL or function owner changed'; END IF;
END
$$;
-- Move only the local fixture's URL after trusted creation to prove that it is no longer its authority.
UPDATE public.organizations SET slug='synthetic-company-no-prefix' WHERE id='40000000-0000-4000-8000-000000000001';
GRANT INSERT ON public.authorization_audit_logs TO authenticated;
SET ROLE authenticated;
DO $$
DECLARE
 v_marked uuid:='40000000-0000-4000-8000-000000000001';
 v_legacy uuid:='10000000-0000-4000-8000-000000000004';
 v_bad uuid;
BEGIN
 BEGIN
  INSERT INTO public.authorization_audit_logs(user_id,organization_id,decision,metadata)
   VALUES(auth.uid(),'40000000-0000-4000-8000-000000000002','allow','{}');
  RAISE EXCEPTION 'caller can write provenance';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF EXISTS(SELECT FROM public.organizations o WHERE o.id=v_marked)
 OR has_function_privilege('authenticated','p6one_admin_organization_designation.governed_company(uuid)','execute')
 THEN RAISE EXCEPTION 'existing tenant RLS or ACL isolation was weakened'; END IF;
 IF public.p6_admin_organization_designation(v_legacy)->>'name' IS NULL
 OR public.p6_admin_organization_designation(v_marked)->>'name' IS DISTINCT FROM 'Synthetic marked'
 OR (public.p6_admin_platform_organization_registry(0,'reference',v_marked::text)->>'total')::integer<>1
 OR (public.p6_admin_platform_organization_members(v_marked)->>'organization_id')::uuid IS DISTINCT FROM v_marked
 THEN RAISE EXCEPTION 'governed capability does not consume proven provenance'; END IF;
 PERFORM public.p6_admin_rename_organization(v_marked,'Synthetic marked','Synthetic revised','Local verification only');
 IF public.p6_admin_organization_designation(v_marked)->>'name' IS DISTINCT FROM 'Synthetic revised'
 THEN RAISE EXCEPTION 'designation did not persist'; END IF;
 FOREACH v_bad IN ARRAY ARRAY['40000000-0000-4000-8000-000000000002'::uuid,
  '40000000-0000-4000-8000-000000000003'::uuid,'40000000-0000-4000-8000-000000000004'::uuid,
  '20000000-0000-4000-8000-000000000006'::uuid,'20000000-0000-4000-8000-000000000007'::uuid] LOOP
  IF (public.p6_admin_platform_organization_registry(0,'reference',v_bad::text)->>'total')::integer<>0
  THEN RAISE EXCEPTION 'unverified company found in exact administrative lookup'; END IF;
  BEGIN
   PERFORM public.p6_admin_organization_designation(v_bad);
   RAISE EXCEPTION 'unverified company administrable';
  EXCEPTION WHEN no_data_found THEN NULL; END;
 END LOOP;
 PERFORM set_config('test.issuer','https://outside.supabase.co/auth/v1',false);
 IF (public.p6_admin_platform_organization_registry(0,'reference',v_marked::text)->>'total')::integer<>0
 OR (public.p6_admin_platform_organization_registry(0,'reference',v_legacy::text)->>'total')::integer<>0
 THEN RAISE EXCEPTION 'company recognized in another environment'; END IF;
 BEGIN
  PERFORM public.p6_admin_create_organization('40000000-0000-4000-8000-000000000005','Unapproved',
   'qa-outside','10000000-0000-4000-8000-000000000002','Local negative qualification');
  RAISE EXCEPTION 'foreign provisioning succeeded';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'FOUNDER_DEMO_REQUIRED' THEN RAISE; END IF; END;
 PERFORM set_config('test.issuer','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',false),
  set_config('test.aal','aal1',false);
 BEGIN
  PERFORM public.p6_admin_organization_designation(v_marked);
  RAISE EXCEPTION 'AAL1 administration succeeded';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF; END;
END
$$;
RESET ROLE;
REVOKE INSERT ON public.authorization_audit_logs FROM authenticated;
\ir admin-platform-organization-provenance-rollback.sql
DO $$
BEGIN
 IF EXISTS(SELECT FROM provenance_baseline b LEFT JOIN pg_proc p USING (oid)
   WHERE (b.body_hash,b.proacl,b.prosecdef,b.proowner) IS DISTINCT FROM (md5(p.prosrc),p.proacl,p.prosecdef,p.proowner))
 OR NOT EXISTS(SELECT FROM public.organizations WHERE id='40000000-0000-4000-8000-000000000001' AND name='Synthetic revised')
 OR NOT EXISTS(SELECT FROM public.authorization_audit_logs WHERE organization_id='40000000-0000-4000-8000-000000000001'
    AND metadata->>'provisioning_scope'='synthetic_demo')
 THEN RAISE EXCEPTION 'rollback changed an operational record, an ACL or a baseline function'; END IF;
END
$$;
\echo ADMIN_PLATFORM_ORGANIZATION_PROVENANCE_PASS
