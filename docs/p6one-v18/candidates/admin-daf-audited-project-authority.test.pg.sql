-- Runs after the Finance Overview fixture has proven the grant/revocation lifecycle,
-- while its migration remains active. All new data is discarded by this fixture.
RESET ROLE;
\ir admin-daf-audited-project-authority.sql
BEGIN;
ALTER TABLE public.canonical_access_grants ADD COLUMN IF NOT EXISTS created_at timestamptz;
ALTER TABLE public.canonical_audit_events ADD COLUMN IF NOT EXISTS occurred_at timestamptz;

\set daf_project '50000000-0000-4000-8000-000000000893'
\set unaudited_project '50000000-0000-4000-8000-000000000894'
\set forged_project '50000000-0000-4000-8000-000000000895'
INSERT INTO public.project_projects(id,organization_id,code,status)
 VALUES (:'daf_project',:'org','QA-DAF-CONVERTED','active'),
        (:'unaudited_project',:'org','QA-DAF-NO-AUDIT','active'),
        (:'forged_project',:'org','QA-DAF-STALE-AUDIT','active');
WITH grant_created AS (
 INSERT INTO public.canonical_access_grants(
  organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,reason,created_by,starts_at,created_at)
 SELECT :'org',:'director','projects','READ','project',project.id,'allow',
  'Conversion opportunity: initial project creator access',:'director',statement_timestamp(),statement_timestamp()
 FROM (VALUES (:'daf_project'::uuid),(:'unaudited_project'::uuid),(:'forged_project'::uuid)) project(id)
 RETURNING *
)
INSERT INTO public.canonical_audit_events(organization_id,actor_user_id,action_key,target_type,target_id,result,metadata,occurred_at)
 SELECT organization_id,user_id,'ASSIGN_CONVERTED_PROJECT_CREATOR_SCOPE','project',scope_id,'success',
  '{"permissions":["READ","WRITE"]}'::jsonb,
  CASE WHEN scope_id=:'forged_project' THEN created_at-interval '1 second' ELSE created_at END
 FROM grant_created WHERE scope_id<>:'unaudited_project';
-- The early project-object fixture does not yet include this DEMO predicate.
CREATE OR REPLACE FUNCTION public.is_organization_member(target_organization_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
AS $function$
  SELECT target_organization_id IS NOT NULL
    AND public.current_organization_role(target_organization_id) IS NOT NULL
$function$;
-- Same predicates as the finance-period SELECT policy in DEMO, on isolated synthetic rows.
CREATE TABLE public.fixture_daf_finance(id integer,organization_id uuid,project_id uuid,archived_at timestamptz);
ALTER TABLE public.fixture_daf_finance ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.fixture_daf_finance TO authenticated;
CREATE POLICY finance_project_view ON public.fixture_daf_finance FOR SELECT TO authenticated USING (
 archived_at IS NULL AND public.is_organization_member(organization_id)
 AND public.p6one_authorize(organization_id,'finance','READ')
 AND public.p6one_authorize(organization_id,'projects','READ','project',project_id)
 AND EXISTS (SELECT FROM public.project_projects p
   WHERE p.organization_id=fixture_daf_finance.organization_id AND p.id=fixture_daf_finance.project_id AND p.archived_at IS NULL));
INSERT INTO public.fixture_daf_finance VALUES
 (1,:'org',:'daf_project',NULL),(2,:'org',:'unaudited_project',NULL),(3,:'org',:'forged_project',NULL),
 (4,:'org',:'daf_project',statement_timestamp()),(5,:'outside',:'daf_project',NULL);

SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid=:'director';
SET LOCAL fixture.session=:'director_session';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','READ','project',:'daf_project'),
 'audited creator grant requires current Finance Overview permission during DAF membership');
SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','create',:'director','Temporary view for DAF audited creator fixture',
 'finance','READ','finance.overview',:'org',p_ends_at=>statement_timestamp()+interval '20 minutes')->>'id' AS daf_active_overview \gset
SET LOCAL fixture.uid=:'director';
SET LOCAL fixture.session=:'director_session';
SELECT public.assert_case(public.p6one_authorization_decision(:'org','projects','READ','project',:'daf_project')->>'source'='audited_project_creator'
 AND NOT public.p6one_authorize(:'org','projects','READ')
 AND NOT public.p6one_authorize(:'org','projects','READ','project',:'unaudited_project')
 AND NOT public.p6one_authorize(:'org','projects','READ','project',:'forged_project')
 AND NOT public.p6one_authorize(:'outside','projects','READ','project',:'daf_project')
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'daf_project')
 AND NOT public.p6one_authorize(:'org','projects','EXPORT','project',:'daf_project'),
 'real audited creator per-project read only, in its exact tenant');
SELECT public.assert_case((SELECT array_agg(id) FROM public.fixture_daf_finance)=ARRAY[1],
 'the unchanged Finance predicates expose only the audited project row');
SET LOCAL fixture.aal='aal1';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','READ','project',:'daf_project'),'AAL1 denied');
SET LOCAL fixture.aal='aal2';

SAVEPOINT project_scope_deny;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'director','projects','READ','project',:'daf_project','deny',statement_timestamp());
SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.p6one_authorization_decision(:'org','projects','READ','project',:'daf_project')->>'source'='explicit_deny',
 'project deny prevails');
ROLLBACK TO project_scope_deny;

SAVEPOINT project_tenant_deny;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'director','projects','READ','tenant',NULL,'deny',statement_timestamp());
SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.p6one_authorization_decision(:'org','projects','READ','project',:'daf_project')->>'source'='explicit_deny',
 'tenant deny prevails');
ROLLBACK TO project_tenant_deny;

SAVEPOINT changed_membership;
RESET ROLE;
UPDATE public.organization_members SET created_at=statement_timestamp() WHERE organization_id=:'org' AND user_id=:'director';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','READ','project',:'daf_project'),'new membership cannot restore an older right');
ROLLBACK TO changed_membership;

SAVEPOINT archived_project;
RESET ROLE;
UPDATE public.project_projects SET archived_at=statement_timestamp() WHERE organization_id=:'org' AND id=:'daf_project';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','READ','project',:'daf_project'),'archived project denied');
ROLLBACK TO archived_project;

SAVEPOINT expired_project;
RESET ROLE;
UPDATE public.canonical_access_grants SET ends_at=statement_timestamp()-interval '1 second'
 WHERE organization_id=:'org' AND scope_id=:'daf_project' AND user_id=:'director';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','READ','project',:'daf_project'),'expired Project source denied');
ROLLBACK TO expired_project;

SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'daf_active_overview','Revoke only temporary DAF overview')->>'revoked_at';
SET LOCAL fixture.uid=:'director';
SET LOCAL fixture.session=:'director_session';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','READ','project',:'daf_project'),'Overview revocation also ends DAF Project composition');
RESET ROLE;
ROLLBACK;

\ir admin-daf-audited-project-authority-rollback.sql
\echo ADM_DAF_AUDITED_PROJECT_AUTHORITY_PASS
