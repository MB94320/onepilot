-- Run immediately before the project-approval rollback in the isolated chain.
-- The runner extracts the exact ceiling table and veto helper from the storage candidate.
\set ON_ERROR_STOP on
RESET ROLE;
ALTER TABLE public.organization_members ADD PRIMARY KEY(organization_id,user_id);
CREATE SCHEMA p6one_admin_invite_claim;
CREATE TABLE p6one_admin_invite_claim.proofs(invitation_id uuid PRIMARY KEY);
\ir invitation-module-ceiling-storage.fixture.sql

CREATE TABLE public.fixture_invitation_projects(id int,organization_id uuid,project_id uuid);
ALTER TABLE public.fixture_invitation_projects ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.fixture_invitation_projects TO authenticated;
CREATE POLICY invitation_projects_read ON public.fixture_invitation_projects FOR SELECT TO authenticated
 USING (public.p6one_authorize(organization_id,'projects','READ','project',project_id));

\set scoped_user '20000000-0000-4000-8000-000000000035'
\set scoped_invite '60000000-0000-4000-8000-000000000035'
\set plan '40000000-0000-4000-8000-000000000001'
CREATE TEMP TABLE fixture_veto_original AS
SELECT oid,pg_get_functiondef(oid) AS definition,proacl::text acl
FROM pg_proc WHERE oid IN ('public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure,
 'public.p6one_authorize(uuid,text,text,text,uuid)'::regprocedure);

\ir admin-tenant-invitation-module-veto.sql

BEGIN;
INSERT INTO auth.users(id) VALUES (:'scoped_user');
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 VALUES (:'org',:'scoped_user','member','active',statement_timestamp()-interval '1 minute');
INSERT INTO public.platform_subscriptions(organization_id,plan_version_id,is_current,status)
 VALUES (:'outside',:'plan',true,'active');
INSERT INTO public.fixture_invitation_projects VALUES (1,:'org',:'project'),(2,:'outside',:'cross_project');
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'scoped_user','projects','READ','project',:'project','allow',statement_timestamp()),
        (:'org',:'scoped_user','finance','READ','project',:'project','allow',statement_timestamp());

SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid=:'scoped_user';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(public.p6one_authorize(:'org','finance','READ','tenant',NULL)
 AND EXISTS(SELECT FROM public.fixture_finance_event WHERE id=31)
 AND EXISTS(SELECT FROM public.fixture_invitation_projects WHERE id=1),
 'an ordinary member without a ceiling keeps the existing project and finance rights');
RESET ROLE;
INSERT INTO p6one_admin_invite_claim.proofs VALUES (:'scoped_invite');
INSERT INTO p6one_admin_invite_claim.membership_module_ceilings(organization_id,user_id,invitation_id,module_keys)
 VALUES (:'org',:'scoped_user',:'scoped_invite',ARRAY['projects']);

SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.p6one_authorize(:'org','projects','READ','tenant',NULL)
 AND public.p6one_authorize(:'org','projects','READ','project',:'project')
 AND (SELECT array_agg(id) FROM public.fixture_invitation_projects)=ARRAY[1]
 AND (public.p6one_authorization_decision(:'org','finance','READ','tenant',NULL)->>'source')='invitation_module_ceiling'
 AND (public.p6one_authorization_decision(:'org','finance','READ','project',:'project')->>'source')='invitation_module_ceiling'
 AND NOT EXISTS(SELECT FROM public.fixture_finance_event)
 AND NOT public.p6one_authorize(:'outside','projects','READ','tenant',NULL)
 AND NOT public.p6one_authorize(:'outside','finance','READ','project',:'cross_project'),
 'the ceiling veto precedes role and Finance object allow, without granting another tenant');
RESET ROLE;

INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'scoped_user','projects','READ','project',:'project','deny',statement_timestamp());
SET LOCAL ROLE authenticated;
SELECT public.assert_case((public.p6one_authorization_decision(:'org','projects','READ','project',:'project')->>'source')='explicit_deny'
 AND NOT EXISTS(SELECT FROM public.fixture_invitation_projects),'ordinary explicit denial still wins in an included module');
RESET ROLE;

UPDATE public.platform_subscriptions SET ends_at=statement_timestamp()-interval '1 second' WHERE organization_id=:'org' AND is_current;
SET LOCAL ROLE authenticated;
SELECT public.assert_case((public.p6one_authorization_decision(:'org','projects','READ','tenant',NULL)->>'source')='plan'
 AND NOT EXISTS(SELECT FROM public.fixture_invitation_projects),'no access through an expired licence');
RESET ROLE;
ROLLBACK;

SELECT md5(prosrc) AS patched_resolver FROM pg_proc WHERE oid='public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure;
\ir admin-tenant-invitation-module-veto-rollback.sql
SELECT public.assert_case(NOT EXISTS(SELECT FROM fixture_veto_original old JOIN pg_proc restored USING(oid)
 WHERE pg_get_functiondef(restored.oid) IS DISTINCT FROM old.definition OR restored.proacl::text IS DISTINCT FROM old.acl)
 AND NOT EXISTS(SELECT FROM p6one_admin_invite_claim.membership_module_ceilings),
 'rollback restores the exact resolver contract and preserves the empty storage');
\echo ADM04_MODULE_CEILING_CANONICAL_RLS_QUALIFIED
