\set ON_ERROR_STOP on
\ir admin-demo-support-mandate.test.pg.sql
\ir admin-demo-support-mandate.sql
\if :{?p6one_candidates_path}
\else
 \set p6one_candidates_path '/cases'
\endif
SELECT set_config('fixture.candidates_path',:'p6one_candidates_path',false);
-- Reuse the exact current provenance function without installing unrelated registry/creation changes.
DO $source$
DECLARE
 v_candidate text:=pg_read_file(current_setting('fixture.candidates_path')||'/admin-platform-organization-provenance.sql');
 v_guard text:=substring(v_candidate FROM '(?s)CREATE OR REPLACE FUNCTION p6one_admin_organization_designation\.governed_company\(p_organization uuid\).*?\$fn\$;');
BEGIN
 IF v_guard IS NULL THEN RAISE EXCEPTION 'missing active fixture provenance'; END IF;
 EXECUTE v_guard;
END
$source$;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true),'iss',current_setting('fixture.issuer',true),
  'role',current_setting('fixture.jwt_role',true))
$$;

INSERT INTO public.organizations(id,name,slug,type,owner_user_id) VALUES
 ('40000000-0000-4000-8000-000000000001','Marked synthetic company','synthetic-without-prefix','company','20000000-0000-4000-8000-000000000001'),
 ('40000000-0000-4000-8000-000000000002','Unproven company','qa-unproven-support','company','20000000-0000-4000-8000-000000000001'),
 ('40000000-0000-4000-8000-000000000003','Ambiguous company','qa-ambiguous-support','company','20000000-0000-4000-8000-000000000001');
INSERT INTO public.organization_members(organization_id,user_id,role,status)
 SELECT o.id,o.owner_user_id,'owner','active' FROM public.organizations o WHERE o.id::text LIKE '40000000-%';
INSERT INTO public.authorization_audit_logs(user_id,target_user_id,organization_id,module_key,action_key,resource_type,
 resource_id,decision,decision_source,reason,session_id,metadata)
SELECT a.creator,o.owner_user_id,o.id,'administration','organization_created','organization',o.id,
 'allow','platform_superadmin','Local support authority fixture','20000000-0000-4000-8000-000000000006',
 jsonb_build_object('slug',o.slug,'first_role','owner','type','company') ||
 CASE WHEN o.slug='synthetic-without-prefix' THEN '{"provisioning_scope":"synthetic_demo","project_ref":"rstazhtzkfftspusooqc"}'::jsonb ELSE '{}'::jsonb END
 FROM public.organizations o CROSS JOIN (VALUES('20000000-0000-4000-8000-000000000006'::uuid),('20000000-0000-4000-8000-000000000003'::uuid)) a(creator)
 WHERE o.slug='qa-ambiguous-support' OR (o.slug='synthetic-without-prefix' AND a.creator='20000000-0000-4000-8000-000000000006');

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000006';
SET fixture.aal='aal2';
SET fixture.session='active';
SET fixture.blocked='no';
SET fixture.issuer='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.jwt_role='authenticated';
SELECT public.p6_admin_support_mandate_command('10000000-0000-4000-8000-000000000001',
 'platform','request','40000000-0000-4000-8000-000000000011','Prepare historical support mandate');
SET fixture.actor='20000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_support_mandate_command('10000000-0000-4000-8000-000000000001',
 'owner','approve','40000000-0000-4000-8000-000000000011','Approve historical support mandate');
RESET ROLE;

CREATE TEMP TABLE support_company_provenance_baseline AS SELECT oid,oid::regprocedure::text AS signature,md5(prosrc) AS body_hash,proacl,prosecdef,proowner
 FROM pg_proc WHERE oid IN (
  'p6one_admin_organization_designation.governed_company(uuid)'::regprocedure,
  'p6one_admin_support_mandate.require_party(uuid,text)'::regprocedure,
  'public.p6_admin_support_mandate(uuid,text)'::regprocedure,
  'public.p6_admin_support_mandate_command(uuid,text,text,uuid,text)'::regprocedure);
CREATE TEMP TABLE support_company_memberships_before AS SELECT to_jsonb(m) AS snapshot FROM public.organization_members m;
\ir admin-platform-company-support-provenance.sql
SELECT b.signature,b.body_hash AS before_md5,md5(p.prosrc) AS after_md5
 FROM support_company_provenance_baseline b JOIN pg_proc p USING (oid) ORDER BY 1;
SELECT md5(prosrc) AS support_helper_md5 FROM pg_proc WHERE oid='p6one_admin_organization_designation.synthetic_company_creator(uuid)'::regprocedure;
DO $$
BEGIN
 IF has_function_privilege('authenticated','p6one_admin_organization_designation.synthetic_company_creator(uuid)','execute')
 OR has_function_privilege('anon','p6one_admin_organization_designation.synthetic_company_creator(uuid)','execute')
 OR has_function_privilege('service_role','p6one_admin_organization_designation.synthetic_company_creator(uuid)','execute')
 OR EXISTS(SELECT FROM support_company_provenance_baseline b JOIN pg_proc p USING (oid)
  WHERE (b.proacl,b.prosecdef,b.proowner) IS DISTINCT FROM (p.proacl,p.prosecdef,p.proowner))
 THEN RAISE EXCEPTION 'commercial support ACL drift'; END IF;
END
$$;
SET ROLE authenticated;
DO $$
DECLARE
 v_legacy uuid:='10000000-0000-4000-8000-000000000001';
 v_marked uuid:='40000000-0000-4000-8000-000000000001';
 v_historical_mandate uuid:='40000000-0000-4000-8000-000000000011';
 v_new_mandate uuid:='40000000-0000-4000-8000-000000000012';
 v_bad uuid;
BEGIN
 IF public.p6_admin_support_mandate(v_legacy,'owner')#>>'{mandate,state}' IS DISTINCT FROM 'approved'
 OR public.p6_admin_support_mandate_command(v_legacy,'owner','revoke',v_historical_mandate,
  'Revoke preexisting support mandate')#>>'{mandate,state}' IS DISTINCT FROM 'revoked'
 THEN RAISE EXCEPTION 'historical owner can no longer read or revoke the existing mandate'; END IF;
 FOREACH v_bad IN ARRAY ARRAY['40000000-0000-4000-8000-000000000002'::uuid,'40000000-0000-4000-8000-000000000003'::uuid] LOOP
  BEGIN
   PERFORM public.p6_admin_support_mandate(v_bad,'owner');
   RAISE EXCEPTION 'unproven or conflicting provenance accepted';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'TENANT_DENIED' THEN RAISE; END IF; END;
 END LOOP;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000006',false);
 IF public.p6_admin_support_mandate_command(v_marked,'platform','request',v_new_mandate,
  'Request support for a marked company')#>>'{mandate,state}' IS DISTINCT FROM 'pending'
 THEN RAISE EXCEPTION 'marked synthetic company rejected without a QA prefix'; END IF;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000003',false);
 BEGIN
  PERFORM public.p6_admin_support_mandate_command(v_marked,'owner','approve',v_new_mandate,'Refuse a non owner actor');
  RAISE EXCEPTION 'other owner or manager approved';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000001',false);
 IF public.p6_admin_support_mandate_command(v_marked,'owner','approve',v_new_mandate,
  'Owner approves bounded support')#>>'{mandate,state}' IS DISTINCT FROM 'approved'
 THEN RAISE EXCEPTION 'eligible owner cannot approve'; END IF;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000006',false);
 IF public.p6one_authorize(v_marked,'projects','READ','tenant',NULL) IS TRUE
 OR public.p6_admin_support_mandate(v_marked,'platform')#>>'{mandate,state}' IS DISTINCT FROM 'approved'
 THEN RAISE EXCEPTION 'support is not separated from business data permissions'; END IF;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000001',false),set_config('fixture.aal','aal1',false);
 BEGIN
  PERFORM public.p6_admin_support_mandate(v_marked,'owner');
  RAISE EXCEPTION 'AAL1 owner read the mandate';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',false),set_config('fixture.issuer','https://foreign.supabase.co/auth/v1',false);
 BEGIN
  PERFORM public.p6_admin_support_mandate(v_marked,'owner');
  RAISE EXCEPTION 'foreign environment owner read the mandate';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'SUPPORT_DEMO_REQUIRED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.issuer','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',false);
 IF public.p6_admin_support_mandate_command(v_marked,'owner','revoke',v_new_mandate,
  'Revoke bounded support as owner')#>>'{mandate,state}' IS DISTINCT FROM 'revoked'
 THEN RAISE EXCEPTION 'marked owner cannot revoke'; END IF;
END
$$;
RESET ROLE;

\ir admin-platform-company-support-provenance-rollback.sql
DO $$
BEGIN
 IF EXISTS(SELECT FROM support_company_provenance_baseline b LEFT JOIN pg_proc p USING (oid)
  WHERE (b.body_hash,b.proacl,b.prosecdef,b.proowner) IS DISTINCT FROM (md5(p.prosrc),p.proacl,p.prosecdef,p.proowner))
 OR EXISTS (SELECT snapshot FROM support_company_memberships_before EXCEPT SELECT to_jsonb(m) FROM public.organization_members m)
 OR NOT EXISTS(SELECT FROM public.canonical_audit_events WHERE target_id='40000000-0000-4000-8000-000000000012'
  AND action_key='admin.support_mandate.revoked')
 THEN RAISE EXCEPTION 'guard rollback, membership or audit mismatch'; END IF;
END
$$;
\echo ADMIN_PLATFORM_COMPANY_SUPPORT_PROVENANCE_PASS
