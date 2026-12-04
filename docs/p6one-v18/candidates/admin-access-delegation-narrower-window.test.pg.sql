-- Run inside the Pilotage delegation fixture with all reviewed scopes installed.
RESET ROLE;
\set short_project '50000000-0000-4000-8000-000000000199'
\set short_user '20000000-0000-4000-8000-000000000199'
INSERT INTO public.project_projects(id,organization_id) VALUES (:'short_project',:'org');
INSERT INTO auth.users(id) VALUES (:'short_user');
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 VALUES (:'org',:'short_user','manager','active',statement_timestamp()-interval '1 day');
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at)
 VALUES (:'org',:'admin','projects','READ','project',:'short_project','allow',statement_timestamp()-interval '1 hour',statement_timestamp()+interval '40 minutes'),
 (:'org',:'admin','projects','SHARE','project',:'short_project','allow',statement_timestamp()-interval '1 hour',statement_timestamp()+interval '30 minutes');
\ir admin-access-delegation-narrower-window.sql

SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal='aal2';
SELECT public.assert_case(public.p6_admin_access_delegation_managed(:'org',:'short_user')->'can_shorten'='true'::jsonb,
 'existing managed scope advertises shortening support');
SELECT public.p6_admin_access_delegation(:'org','create',:'short_user','Synthetic finance delegation open ended',
 'finance','READ','project',:'short_project')->>'id' AS finance_rule \gset
SELECT public.p6_admin_access_delegation(:'org','create',:'short_user','Synthetic project approval dated',
 'projects','APPROVE','project',:'short_project',p_ends_at=>statement_timestamp()+interval '60 minutes')->>'id' AS approval_rule \gset
SELECT public.p6_admin_access_delegation(:'org','create',:'short_user','Synthetic project read dated',
 'projects','READ','project',:'short_project',p_ends_at=>statement_timestamp()+interval '60 minutes')->>'id' AS project_read_rule \gset
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Synthetic pilotage personal access',
 'pilotage','READ','pilotage.access_sharing',:'org',p_ends_at=>statement_timestamp()+interval '55 minutes')->>'id' AS pilotage_rule \gset
SELECT public.p6_admin_access_delegation(:'org','create',:'short_user','Synthetic planning grant scheduled',
 'projects','READ','projects.planning',:'short_project',statement_timestamp()+interval '1 hour',statement_timestamp()+interval '2 hours')->>'id' AS future_rule \gset
SELECT statement_timestamp()+interval '20 minutes' AS reduced_end \gset
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,p_ends_at=>%L)',
 :'org','shorten',:'future_rule','A scheduled rule cannot be shortened',:'reduced_end'),'22023');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,p_ends_at=>%L)',
 :'outside','shorten',:'finance_rule','Sibling tenant must be refused',:'reduced_end'),'42501');
SET fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,p_ends_at=>%L)',
 :'org','shorten',:'finance_rule','AAL2 is required for shortening',:'reduced_end'),'42501');
SET fixture.aal='aal2';
SET fixture.uid='20000000-0000-4000-8000-000000000003';
SET fixture.session='30000000-0000-4000-8000-000000000003';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,p_ends_at=>%L)',
 :'org','shorten',:'finance_rule','Administrator lacks independent delegable rights',:'reduced_end'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''35 minutes'')',
 :'org','shorten',:'project_read_rule','The requested expiry outlives the source SHARE grant'),'42501');
SELECT public.assert_case((public.p6_admin_access_delegation(:'org','shorten',:'project_read_rule','Narrow under independent Project READ and SHARE',
 p_ends_at=>:'reduced_end')->>'ends_at')::timestamptz=:'reduced_end'::timestamptz,'tenant admin can shorten within object authority');
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';

SELECT public.assert_case((public.p6_admin_access_delegation(:'org','shorten',:'finance_rule','Bound a previously permanent rule',
 p_ends_at=>:'reduced_end')->>'ends_at')::timestamptz=:'reduced_end'::timestamptz,'Finance permanent becomes bounded');
SELECT public.assert_case((public.p6_admin_access_delegation(:'org','shorten',:'approval_rule','Narrow the Project approval window',
 p_ends_at=>:'reduced_end')->>'ends_at')::timestamptz=:'reduced_end'::timestamptz,'Projects APPROVE window reduced');
SELECT public.assert_case((public.p6_admin_access_delegation(:'org','shorten',:'pilotage_rule','Narrow the personal registry window',
 p_ends_at=>:'reduced_end')->>'ends_at')::timestamptz=:'reduced_end'::timestamptz,'Pilotage personal READ window reduced');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,p_ends_at=>%L)',
 :'org','shorten',:'finance_rule','The same expiry is a conflict',:'reduced_end'),'22023');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''25 minutes'')',
 :'org','shorten',:'finance_rule','Shortening can never extend'),'22023');
SELECT public.assert_case((public.p6_admin_access_delegation_read(:'org',:'finance_rule')->>'ends_at')::timestamptz=:'reduced_end'::timestamptz,
 'the same Finance grant reads back with its new expiry');
RESET ROLE;
SELECT public.assert_case((SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.access_delegation.shorten'
 AND target_id IN (:'finance_rule',:'approval_rule',:'pilotage_rule'))=3,'audit records exactly the reductions');
\ir admin-access-delegation-narrower-window-rollback.sql
SET ROLE authenticated;
SELECT public.assert_case(NOT (public.p6_admin_access_delegation_managed(:'org',:'short_user')?'can_shorten')
 AND (public.p6_admin_access_delegation_read(:'org',:'finance_rule')->>'ends_at')::timestamptz=:'reduced_end'::timestamptz,
 'the rollback removes the new command and preserves the shorter authorized expiry');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,p_ends_at=>%L)',
 :'org','shorten',:'finance_rule','Old command remains active',:'reduced_end'),'22023');
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','revoke',:'pilotage_rule','Clean up the extra synthetic rule')->>'revoked_at' IS NOT NULL,
 'the preexisting revoke remains compatible');
SELECT public.p6_admin_access_delegation(:'org','revoke',:'approval_rule','Clean up the synthetic approval rule')->>'revoked_at' IS NOT NULL;
SELECT public.p6_admin_access_delegation(:'org','revoke',:'future_rule','Clean up the synthetic planning rule')->>'revoked_at' IS NOT NULL;
RESET ROLE;
SELECT public.assert_case(EXISTS(SELECT FROM public.canonical_audit_events WHERE organization_id=:'org'
 AND target_id=:'project_read_rule' AND actor_user_id=:'admin' AND action_key='admin.access_delegation.shorten'
 AND (metadata->'after'->>'ends_at')::timestamptz=:'reduced_end'::timestamptz),'changed window and administrator audited');
\echo ADMIN_ACCESS_DELEGATION_NARROWER_WINDOW_ISOLATED_PASS
