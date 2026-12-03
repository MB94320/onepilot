-- Run inside the existing ADM-07 plus licence-window qualification.
-- Four synthetic missions reuse the canonical manager/member/external roles.
BEGIN;
RESET ROLE;

\set director '20000000-0000-4000-8000-000000000075'
\set lead '20000000-0000-4000-8000-000000000076'
\set contributor '20000000-0000-4000-8000-000000000077'
\set director_other '50000000-0000-4000-8000-000000000075'
\set shared_project '50000000-0000-4000-8000-000000000076'

UPDATE public.platform_subscriptions
 SET status='trialing', starts_at=statement_timestamp()-interval '1 day',
     ends_at=statement_timestamp()+interval '1 day'
 WHERE organization_id=:'org' AND is_current;

INSERT INTO auth.users(id) VALUES (:'director'),(:'lead'),(:'contributor');
INSERT INTO auth.sessions VALUES
 ('30000000-0000-4000-8000-000000000075',:'director','aal2',NULL),
 ('30000000-0000-4000-8000-000000000076',:'lead','aal2',NULL),
 ('30000000-0000-4000-8000-000000000077',:'contributor','aal2',NULL);
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at) VALUES
 (:'org',:'director','manager','active',statement_timestamp()-interval '1 day'),
 (:'org',:'lead','manager','active',statement_timestamp()-interval '1 day'),
 (:'org',:'contributor','member','active',statement_timestamp()-interval '1 day');
INSERT INTO public.project_projects VALUES (:'director_other',:'org'),(:'shared_project',:'org');
INSERT INTO public.fixture_project_visible VALUES
 (75,:'org',:'director_other'),(76,:'org',:'shared_project'),(77,:'outside',:'cross_project');

-- These are fixture inputs, not admin commands.
INSERT INTO public.canonical_access_grants
 (organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES
 (:'org',:'director','projects','READ','project',:'director_other','allow',statement_timestamp()),
 (:'org',:'director','projects','READ','project',:'shared_project','allow',statement_timestamp()),
 (:'org',:'director','projects','APPROVE','project',:'director_other','allow',statement_timestamp()),
 (:'org',:'lead','projects','READ','project',:'shared_project','allow',statement_timestamp()),
 (:'org',:'lead','projects','WRITE','project',:'shared_project','allow',statement_timestamp()),
 (:'org',:'lead','projects','APPROVE','project',:'shared_project','allow',statement_timestamp()),
 (:'org',:'lead','projects','APPROVE','project',:'shared_project','deny',statement_timestamp()),
 (:'org',:'contributor','projects','READ','project',:'shared_project','allow',statement_timestamp()),
 (:'org',:'contributor','projects','APPROVE','project',:'shared_project','allow',statement_timestamp());

SET ROLE authenticated;
SELECT set_config('fixture.uid',:'director',true);
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000075';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case((SELECT array_agg(id ORDER BY id) FROM public.fixture_project_visible)=ARRAY[75,76]
 AND public.p6one_authorize(:'org','projects','APPROVE','project',:'director_other')
 AND NOT public.p6one_authorize(:'org','projects','APPROVE','project',:'shared_project')
 AND NOT public.p6one_authorize(:'outside','projects','READ','project',:'cross_project'),
 'ADM20 director mission reads two projects and can approve only the assigned project');

SELECT set_config('fixture.uid',:'lead',true);
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000076';
SELECT public.assert_case((SELECT array_agg(id ORDER BY id) FROM public.fixture_project_visible)=ARRAY[76]
 AND public.p6one_authorize(:'org','projects','WRITE','project',:'shared_project')
 AND NOT public.p6one_authorize(:'org','projects','READ','project',:'director_other')
 AND public.p6one_authorization_decision(:'org','projects','APPROVE','project',:'shared_project')->>'source'='explicit_deny',
 'ADM20 project lead reads and can edit one project, explicit approval exclusion wins');

SELECT set_config('fixture.uid',:'contributor',true);
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000077';
SELECT public.assert_case((SELECT array_agg(id ORDER BY id) FROM public.fixture_project_visible)=ARRAY[76]
 AND public.p6one_authorization_decision(:'org','projects','APPROVE','project',:'shared_project')->>'code'='ROLE_DENIED'
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'shared_project'),
 'ADM20 contributor reads one project and cannot approve even with an out-of-role grant');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'contributor','Fixture self-elevation denied',:'shared_project','manager'),'42501');

SELECT set_config('fixture.uid',:'recipient',true);
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000057';
SELECT public.assert_case(public.current_organization_role(:'org')='external'
 AND (SELECT array_agg(id ORDER BY id) FROM public.fixture_project_visible)=ARRAY[51]
 AND (SELECT array_agg(id ORDER BY id) FROM public.fixture_finance_event WHERE id IN (51,52))=ARRAY[51]
 AND NOT public.p6one_authorize(:'org','projects','READ','project',:'shared_project')
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'role_project'),
 'ADM20 external additional role reads two real RLS consumers in only one project');

RESET ROLE;
UPDATE public.platform_subscriptions SET ends_at=statement_timestamp()-interval '1 second'
 WHERE organization_id=:'org' AND is_current;
SET ROLE authenticated;
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible)
 AND NOT EXISTS(SELECT FROM public.fixture_finance_event WHERE id=51),
 'ADM20 external loses project and finance reads at licence expiry');
SELECT set_config('fixture.uid',:'lead',true);
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000076';
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible)
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'shared_project'),
 'ADM20 project lead loses read and edit at licence expiry');

ROLLBACK;
\echo ADM20_SYNTHETIC_MULTIROLE_POLICY_PASS
