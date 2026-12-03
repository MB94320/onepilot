-- Run while the external actor holds the qualified exact WBS delegation.
RESET ROLE;
\ir admin-scoped-navigation.sql
SELECT public.assert_case(NOT has_function_privilege('anon','public.p6_scoped_navigation(uuid)','EXECUTE')
 AND NOT has_function_privilege('service_role','public.p6_scoped_navigation(uuid)','EXECUTE')
 AND has_function_privilege('authenticated','public.p6_scoped_navigation(uuid)','EXECUTE'),'scoped navigation public ACL');
SET ROLE authenticated;
SELECT public.assert_case(public.p6_scoped_navigation(:'org')=jsonb_build_object(
 'organization_id',:'org'::uuid,'destinations',jsonb_build_array(jsonb_build_object(
 'scope','projects.planning','project_id',:'planning'::uuid,'code','T-001','name','Empty WBS')),
 'complete',true,'project_scope_only',true),'external navigation only discloses the authorized WBS project');
SELECT public.assert_case(public.p6_scoped_navigation(:'outside') IS NULL,'scoped navigation cannot disclose another tenant');
SET fixture.aal='aal1';
SELECT public.assert_case(public.p6_scoped_navigation(:'org') IS NULL,'AAL1 navigation does not disclose project names');
SET fixture.aal='aal2';

RESET ROLE;
BEGIN;
UPDATE public.canonical_access_grants SET ends_at=statement_timestamp()-interval '1 second' WHERE id=:'external_grant';
SET ROLE authenticated;
SELECT public.assert_case(public.p6_scoped_navigation(:'org')->'destinations'='[]'::jsonb
 AND (public.p6_scoped_navigation(:'org')->>'project_scope_only')::boolean,'expiry removes destination without restoring portfolio navigation');
ROLLBACK;

BEGIN;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'external','projects','READ','project',:'other_planning','allow',statement_timestamp()-interval '1 minute');
SET ROLE authenticated;
SELECT public.assert_case(NOT (public.p6_scoped_navigation(:'org')->>'project_scope_only')::boolean
 AND jsonb_array_length(public.p6_scoped_navigation(:'org')->'destinations')=1,'independent portfolio grant preserves normal navigation without broadening WBS');
ROLLBACK;

BEGIN;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'external','projects','READ','project',:'planning','deny',statement_timestamp()-interval '1 minute');
SET ROLE authenticated;
SELECT public.assert_case(public.p6_scoped_navigation(:'org')->'destinations'='[]'::jsonb,'grant veto removes WBS discovery');
ROLLBACK;

RESET ROLE;
BEGIN;
CREATE TEMP TABLE extra_planning AS
 SELECT gen_random_uuid() AS id,'T-'||lpad(i::text,3,'0') AS code FROM generate_series(100,150) i;
GRANT SELECT ON extra_planning TO authenticated;
INSERT INTO public.project_projects(id,organization_id,code,name)
 SELECT id,:'org',code,'Synthetic bounded navigation' FROM extra_planning;
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT count(public.p6_admin_access_delegation(:'org','create',:'external','Bounded navigation fixture','projects','READ','projects.planning',id))
 FROM extra_planning;
SET fixture.uid = :'external';
SET fixture.session = '30000000-0000-4000-8000-000000000086';
SELECT public.assert_case(jsonb_array_length(public.p6_scoped_navigation(:'org')->'destinations')=50
 AND (public.p6_scoped_navigation(:'org')->>'complete')::boolean IS FALSE,'bounded discovery reports incomplete coverage');
ROLLBACK;

RESET ROLE;
\ir admin-scoped-navigation-rollback.sql
SET ROLE authenticated;
SELECT public.assert_case(public.p6_planning_read_context(:'org',:'planning') IS NOT NULL AND
 to_regprocedure('public.p6_scoped_navigation(uuid)') IS NULL,'rollback preserves WBS permissions and direct authorized URL');
\echo ADMIN_SCOPED_NAVIGATION_ISOLATED_PASS
