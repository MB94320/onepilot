\set ON_ERROR_STOP on
\ir baseline.sql
\ir founder-v51-canonical-authority.sql
\ir authority.sql

ALTER TABLE public.organizations ADD COLUMN owner_user_id uuid;
ALTER TABLE public.canonical_access_grants ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid();
ALTER TABLE public.canonical_access_grants ADD COLUMN created_by uuid;
ALTER TABLE public.canonical_access_grants ADD COLUMN reason text;
ALTER TABLE public.canonical_access_grants ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.canonical_scope_registry (scope_key text PRIMARY KEY,fr_label text,resource_bound boolean);
INSERT INTO public.canonical_scope_registry VALUES ('project','Projet',true);
CREATE TABLE public.canonical_audit_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_user_id uuid,organization_id uuid,action_key text,target_type text,target_id uuid,result text,metadata jsonb);
ALTER TABLE public.canonical_audit_events ENABLE ROW LEVEL SECURITY;
-- Match the existing ACL + RLS-without-policies boundary.
GRANT SELECT,INSERT,UPDATE,DELETE ON public.canonical_access_grants TO authenticated;
GRANT INSERT ON public.canonical_audit_events TO authenticated;

\set org 'd3600000-0000-4000-8002-000000000000'
\set outside 'd3600000-0000-4000-8004-000000000000'
\set founder '20000000-0000-4000-8000-000000000001'
\set member '20000000-0000-4000-8000-000000000002'
\set admin '20000000-0000-4000-8000-000000000003'
\set owner '20000000-0000-4000-8000-000000000004'
\set project '50000000-0000-4000-8000-000000000002'
\set another '50000000-0000-4000-8000-000000000009'
\set share_denied '50000000-0000-4000-8000-000000000019'
\set cross_project '50000000-0000-4000-8000-000000000004'
\set legacy '70000000-0000-4000-8000-000000000022'
UPDATE public.organizations SET owner_user_id=:'owner' WHERE id=:'org';
INSERT INTO auth.users(id) VALUES (:'admin'),(:'owner');
INSERT INTO auth.sessions VALUES ('30000000-0000-4000-8000-000000000003',:'admin','aal2',NULL);
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 VALUES (:'org',:'admin','admin','active',statement_timestamp()),(:'org',:'owner','owner','active',statement_timestamp());
INSERT INTO public.canonical_role_permissions VALUES
 ('tenant_admin','admin','ADMIN'),('tenant_admin','projects','READ'),('tenant_admin','projects','SHARE'),('member','projects','READ');
INSERT INTO public.canonical_plan_entitlements VALUES
 ('40000000-0000-4000-8000-000000000001','module.projects',true),
 ('40000000-0000-4000-8000-000000000001','module.admin',true);
INSERT INTO public.project_projects VALUES (:'project',:'org'),(:'another',:'org'),(:'share_denied',:'org');
INSERT INTO public.fixture_finance_event VALUES (31,:'org',:'project'),(32,:'org',:'another');
INSERT INTO public.canonical_access_grants(id,organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at)
 VALUES (:'legacy',:'org',:'admin','projects','READ','project',:'project','allow',statement_timestamp()-interval '1 day',now()+interval '7 days');

INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'member','finance','READ','project',:'another','deny',statement_timestamp());
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at)
 VALUES
 (:'org',:'admin','projects','SHARE','project',:'project','allow',statement_timestamp()-interval '1 day',now()+interval '5 days'),
 (:'org',:'admin','projects','READ','project',:'another','allow',statement_timestamp()-interval '1 day',now()+interval '7 days'),
 (:'org',:'admin','projects','READ','project',:'share_denied','allow',statement_timestamp()-interval '1 day',now()+interval '7 days'),
 (:'org',:'admin','projects','SHARE','project',:'share_denied','allow',statement_timestamp()-interval '1 day',now()+interval '5 days'),
 (:'org',:'admin','projects','SHARE','project',:'share_denied','deny',statement_timestamp()-interval '1 day',now()+interval '5 days');
GRANT TRUNCATE ON TABLE public.canonical_audit_events TO anon,authenticated,service_role;
CREATE TEMP TABLE preexisting_audit_acl AS
 SELECT a.grantee,a.grantor,a.privilege_type,a.is_grantable
 FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE c.oid='public.canonical_audit_events'::regclass;
\ir admin-canonical-audit-truncate-acl.sql
DO $audit_acl$
BEGIN
 IF EXISTS (
   (SELECT * FROM preexisting_audit_acl WHERE privilege_type<>'TRUNCATE'
    EXCEPT SELECT a.grantee,a.grantor,a.privilege_type,a.is_grantable
      FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE c.oid='public.canonical_audit_events'::regclass)
   UNION ALL
   (SELECT a.grantee,a.grantor,a.privilege_type,a.is_grantable
    FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a
    WHERE c.oid='public.canonical_audit_events'::regclass AND a.privilege_type<>'TRUNCATE'
    EXCEPT SELECT * FROM preexisting_audit_acl)
 ) THEN RAISE EXCEPTION 'Non-TRUNCATE ACL changed'; END IF;
END
$audit_acl$;
\ir admin-access-delegation.sql

CREATE FUNCTION public.assert_case(p_case boolean,p_tag text) RETURNS void LANGUAGE plpgsql
 SET search_path=pg_catalog AS $assert$ BEGIN
 IF p_case IS DISTINCT FROM true THEN RAISE EXCEPTION 'Failed: %',p_tag; END IF;
END $assert$;
CREATE FUNCTION public.assert_throws(p_query text,p_state text) RETURNS void LANGUAGE plpgsql
 SET search_path=pg_catalog AS $assert$ BEGIN
 EXECUTE p_query;
 RAISE EXCEPTION 'Expected % for %',p_state,p_query;
EXCEPTION WHEN OTHERS THEN IF SQLSTATE<>p_state THEN RAISE; END IF;
END $assert$;
SELECT public.assert_case(NOT has_function_privilege('anon','public.p6_admin_access_delegation_options(uuid)','EXECUTE')
 AND NOT has_function_privilege('service_role','public.p6_admin_access_delegation_read(uuid,uuid)','EXECUTE'), 'ACL');

SET ROLE authenticated;
SET fixture.iss = 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal = 'aal2';

SELECT public.assert_case(jsonb_array_length(public.p6_admin_access_delegation_options(:'org')->'options')=2,'Founder discovery');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options(%L)',:'outside'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'founder','Fixture valid reason','finance','READ','project',:'project'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'owner','Fixture valid reason','finance','READ','project',:'project'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture valid reason','finance','READ','project',:'cross_project'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture valid reason','finance','APPROVE','project',:'project'),'22023');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture explicit deny','finance','READ','project',:'another'),'22023');
SELECT public.p6_admin_access_delegation(:'org','create',:'member','Fixture permanent role','finance','READ','project',:'project')->>'id' AS grant_id \gset
SELECT public.assert_case(public.p6_admin_access_delegation_managed(:'org',:'member')->'grant_ids'=jsonb_build_array(:'grant_id'::uuid),'managed provenance');
SELECT public.assert_case(public.p6_admin_access_delegation_managed(:'org',:'member')->'rows'->0->>'id'=:'grant_id','managed row under closed RLS');
SELECT public.assert_case(public.p6_admin_access_delegation_read(:'org',:'grant_id')->>'id'=:'grant_id','exact readback');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_read(%L,%L)',:'org',:'legacy'),'P0002');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture duplicate','finance','READ','project',:'project'),'22023');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',
 :'org','revoke',:'legacy','Fixture existing grant'),'P0002');
SELECT public.assert_throws(format('INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect)
 VALUES (%L,%L,%L,%L,%L,%L,%L)', :'org',:'founder','finance','READ','project',:'project','allow'),'42501');
SELECT public.assert_throws(format('INSERT INTO public.canonical_audit_events(organization_id,action_key,target_type,target_id,result)
 VALUES (%L,%L,%L,%L,%L)',:'org','admin.access_delegation.create','grant',:'legacy','success'),'42501');
WITH changed AS (UPDATE public.canonical_access_grants SET revoked_at=now() WHERE id=:'grant_id' RETURNING id)
SELECT public.assert_case((SELECT count(*) FROM changed)=0,'direct revocation denied');

SET fixture.uid = '20000000-0000-4000-8000-000000000002';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
SELECT public.assert_case((SELECT array_agg(id) FROM public.fixture_finance_event WHERE id IN (31,32))=ARRAY[31],'actual object RLS');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options(%L)',:'org'),'42501');
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal = 'aal1';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',:'org','revoke',:'grant_id','Fixture MFA denied'),'42501');
SET fixture.aal = 'aal2';
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','revoke',:'grant_id','Fixture revocation')->>'revoked_at' IS NOT NULL,'Founder revoke');
SELECT public.assert_case(public.p6_admin_access_delegation_read(:'org',:'grant_id')->>'revoked_at' IS NOT NULL,'revocation readback');

SET fixture.uid = '20000000-0000-4000-8000-000000000003';
SET fixture.session = '30000000-0000-4000-8000-000000000003';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture authority duration','projects','READ','project',:'project'),'42501');
SELECT public.assert_case(public.p6one_authorize(:'org','projects','SHARE','tenant',NULL)
 AND public.p6one_authorize(:'org','projects','READ','project',:'another')
 AND NOT public.p6one_authorize(:'org','projects','SHARE','project',:'another'),'READ object and SHARE module alone cannot delegate');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>now()+interval ''4 days'')',
 :'org','create',:'member','Fixture missing project SHARE','projects','READ','project',:'another'),'42501');
SELECT public.assert_case(public.p6one_authorize(:'org','projects','READ','project',:'share_denied')
 AND NOT public.p6one_authorize(:'org','projects','SHARE','project',:'share_denied'),'explicit SHARE veto');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>now()+interval ''4 days'')',
 :'org','create',:'member','Fixture explicit project SHARE veto','projects','READ','project',:'share_denied'),'42501');
SELECT public.p6_admin_access_delegation(:'org','create',:'member','Fixture temporary access','projects','READ','project',:'project',
 p_ends_at=>now()+interval '2 days')->>'id' AS temporary_id \gset
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','extend',:'temporary_id','Fixture prolongation',
 p_ends_at=>now()+interval '4 days')->>'ends_at' IS NOT NULL,'extend temporary');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,p_ends_at=>now()+interval ''6 days'')',
 :'org','extend',:'temporary_id','Fixture exceeds SHARE window'),'42501');

SET fixture.uid = '20000000-0000-4000-8000-000000000002';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_finance_event WHERE id=31),'effective revocation');
SELECT public.assert_case(public.p6one_authorize(:'org','projects','READ','project',:'project'),'effective temporary grant');
RESET ROLE;
SELECT public.assert_case((SELECT count(*) FROM public.canonical_audit_events)=4,'audit records');
SELECT public.assert_case(EXISTS(SELECT FROM public.canonical_audit_events
 WHERE target_id=:'temporary_id' AND actor_user_id=:'admin' AND organization_id=:'org'
   AND action_key='admin.access_delegation.create' AND result='success'
   AND metadata->>'authority_source'='tenant_admin'),
 'the tenant administrator signs the bounded delegation under their own identity');

\ir admin-access-delegation-rollback.sql
SELECT public.assert_case(to_regprocedure('public.p6_admin_access_delegation_options(uuid)') IS NULL
  AND (SELECT count(*) FROM public.canonical_audit_events)=4
  AND (SELECT count(*) FROM public.canonical_access_grants WHERE id IN (:'temporary_id',:'grant_id'))=2
  AND NOT EXISTS (SELECT FROM pg_policies WHERE tablename IN ('canonical_access_grants','canonical_audit_events')),'rollback preserves ledger and RLS');

\ir admin-canonical-audit-truncate-acl-rollback.sql
DO $rollback_acl$
BEGIN
 IF EXISTS (
   (SELECT * FROM preexisting_audit_acl
    EXCEPT SELECT a.grantee,a.grantor,a.privilege_type,a.is_grantable
      FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE c.oid='public.canonical_audit_events'::regclass)
   UNION ALL
   (SELECT a.grantee,a.grantor,a.privilege_type,a.is_grantable
    FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a
    WHERE c.oid='public.canonical_audit_events'::regclass
    EXCEPT SELECT * FROM preexisting_audit_acl)
 ) OR (SELECT count(*) FROM public.canonical_audit_events)<>4
 THEN RAISE EXCEPTION 'Audit ACL rollback mismatch'; END IF;
END
$rollback_acl$;
\echo ADMIN_ACCESS_DELEGATION_ISOLATED_PASS
