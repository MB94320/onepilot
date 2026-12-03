\set ON_ERROR_STOP on
-- Reuse the canonical command, ACL and rollback proof first.
\ir admin-access-delegation.test.pg.sql
\ir admin-canonical-audit-truncate-acl.sql
\ir admin-access-delegation.sql

UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp() WHERE id=:'temporary_id';
CREATE TEMP TABLE preexisting_delegation_definitions AS
 SELECT p.oid,md5(pg_get_functiondef(p.oid)) AS signature
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='p6one_admin_access_delegation';
\ir admin-access-delegation-object-options.sql
SELECT public.assert_case(NOT EXISTS (
 SELECT FROM preexisting_delegation_definitions
 WHERE md5(pg_get_functiondef(oid)) IS DISTINCT FROM signature
),'installed command definitions preserved');

SELECT public.assert_case(
 NOT has_function_privilege('anon','public.p6_admin_access_delegation_options_for_object(uuid,uuid,text,uuid)','EXECUTE')
 AND NOT has_function_privilege('service_role','public.p6_admin_access_delegation_options_for_object(uuid,uuid,text,uuid)','EXECUTE'),
 'projection ACL');

SET ROLE authenticated;
SET fixture.iss = 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.uid = '20000000-0000-4000-8000-000000000003';
SET fixture.session = '30000000-0000-4000-8000-000000000003';
SET fixture.aal='aal2';
SELECT public.assert_case((public.p6_admin_access_delegation_options_for_object(:'org',:'member','project',:'project')->>'scope_id')=:'project',
 'projection binds exact requested object');
SELECT public.assert_case(jsonb_array_length(public.p6_admin_access_delegation_options_for_object(:'org',:'member','project',:'project')->'options')=1
 AND public.p6_admin_access_delegation_options_for_object(:'org',:'member','project',:'project')->'options'->0->>'permission_key'='READ'
 AND (public.p6_admin_access_delegation_options_for_object(:'org',:'member','project',:'project')->'options'->0->>'max_ends_at')::timestamptz
      BETWEEN statement_timestamp()+interval '4 days' AND statement_timestamp()+interval '5 days',
 'qualified row only and source ceiling');
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'member','project',:'another')->'options'='[]'::jsonb,
 'SHARE module and READ project do not offer authority');
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'member','project',:'share_denied')->'options'='[]'::jsonb,
 'explicit SHARE deny');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',:'org',:'member','project',:'cross_project'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',:'org',:'member','tenant',:'org'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',:'org',:'owner','project',:'project'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',:'org',:'admin','project',:'project'),'42501');

SET fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',:'org',:'member','project',:'project'),'42501');
SET fixture.aal='aal2';
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(jsonb_array_length(public.p6_admin_access_delegation_options_for_object(:'org',:'member','project',:'project')->'options')=2,
 'Founder scope only with active plans and recipient role');

RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'member','projects','READ','project',:'project','deny',statement_timestamp()+interval '2 days');
SET ROLE authenticated;
SELECT public.assert_case((public.p6_admin_access_delegation_options_for_object(:'org',:'member','project',:'project')->'options'->1->>'max_ends_at')::timestamptz
 BETWEEN statement_timestamp()+interval '1 day' AND statement_timestamp()+interval '2 days',
 'scheduled recipient veto bounds window');
RESET ROLE;

\ir admin-access-delegation-object-options-rollback.sql
SELECT public.assert_case(to_regprocedure('public.p6_admin_access_delegation_options_for_object(uuid,uuid,text,uuid)') IS NULL
 AND NOT EXISTS (SELECT FROM preexisting_delegation_definitions WHERE md5(pg_get_functiondef(oid)) IS DISTINCT FROM signature)
 AND (SELECT count(*) FROM public.canonical_audit_events)=4,'rollback keeps baseline command and audit');
\echo ADMIN_DELEGATION_OBJECT_OPTIONS_ISOLATED_PASS
