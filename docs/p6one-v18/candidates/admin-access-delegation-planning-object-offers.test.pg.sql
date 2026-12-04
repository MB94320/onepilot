-- Run inside the existing approval fixture before its rollback.
RESET ROLE;
SELECT count(*) AS offer_rules_before FROM public.canonical_access_grants \gset
SELECT count(*) AS offer_audit_before FROM public.canonical_audit_events \gset
\ir admin-access-delegation-planning-object-offers.sql
SELECT public.assert_case((SELECT count(*) FROM public.canonical_access_grants)=:'offer_rules_before'::bigint
 AND (SELECT count(*) FROM public.canonical_audit_events)=:'offer_audit_before'::bigint,
 'installing the offer projection makes no grant or audit mutation');

SET ROLE authenticated;
SET fixture.uid='20000000-0000-4000-8000-000000000001';
SET fixture.session='30000000-0000-4000-8000-000000000001';
SET fixture.aal='aal2';
SELECT public.assert_case(
 public.p6_admin_access_delegation_options_for_object(:'org',:'external','projects.planning',:'planning')->'options'
 = '[{"module_key":"projects","permission_key":"READ","scope_key":"projects.planning","max_ends_at":null}]'::jsonb,
 'the external recipient has one offered exact-submodule action');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','project',:'planning'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','projects.planning',:'cross_project'),'42501');
SET fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','projects.planning',:'planning'),'42501');
SET fixture.aal='aal2';

RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'external','projects','READ','project',:'planning','deny',statement_timestamp()+interval '10 minutes')
 RETURNING id AS offer_future_block,starts_at AS offer_future_start \gset
SET ROLE authenticated;
SELECT public.assert_case((public.p6_admin_access_delegation_options_for_object(:'org',:'external','projects.planning',:'planning')
 #>>'{options,0,max_ends_at}')::timestamptz=:'offer_future_start'::timestamptz,
 'the future parent-project deny caps the same Planning grant');
RESET ROLE;
UPDATE public.canonical_access_grants SET scope_key='projects.planning',starts_at=statement_timestamp()
 WHERE id=:'offer_future_block';
SET ROLE authenticated;
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'external','projects.planning',:'planning')->'options'='[]'::jsonb,
 'an active exact-submodule deny yields no offer');

RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp() WHERE id=:'offer_future_block';
SET ROLE authenticated;
SET fixture.uid='20000000-0000-4000-8000-000000000004';
SET fixture.session='30000000-0000-4000-8000-000000000004';
SELECT public.assert_case((public.p6_admin_access_delegation_options_for_object(:'org',:'external','projects.planning',:'other_planning')
 #>>'{options,0,max_ends_at}')::timestamptz>statement_timestamp(),
 'an owner needs independent READ and SHARE at the project scope for a bounded Planning offer');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','projects.planning',:'planning'),'42501');

RESET ROLE;
UPDATE public.project_projects SET archived_at=statement_timestamp() WHERE id=:'planning';
SET ROLE authenticated;
SET fixture.uid='20000000-0000-4000-8000-000000000001';
SET fixture.session='30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(NOT (public.p6_admin_access_delegation_options_for_object(:'org',:'approver','project',:'planning')->'options')
 @> '[{"permission_key":"APPROVE"}]'::jsonb,
 'the same ordinary project offers exclude approval when the command rejects the archived object');
RESET ROLE;
UPDATE public.project_projects SET archived_at=NULL WHERE id=:'planning';

\ir admin-access-delegation-planning-object-offers-rollback.sql
SET ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','projects.planning',:'planning'),'42501');
RESET ROLE;
\echo ADMIN_ACCESS_DELEGATION_PLANNING_OBJECT_OFFERS_PASS
