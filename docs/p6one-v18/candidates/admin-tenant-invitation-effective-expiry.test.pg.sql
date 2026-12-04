-- Run in the isolated ProjectApproval chain before the canonical module veto rollback.
\set ON_ERROR_STOP on
RESET ROLE;
DO $baseline$
BEGIN
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE
     oid=to_regprocedure('public.current_organization_role(uuid)')) IS DISTINCT FROM 'ac73f4a84fcfaf67289c1f5a5b6135b7'
 THEN RAISE EXCEPTION 'ADM_INVITE_TERM_RESOLVER_DRIFT'; END IF;
END
$baseline$;

\set term_member '20000000-0000-4000-8000-000000000067'
BEGIN;
INSERT INTO auth.users(id) VALUES (:'term_member');
INSERT INTO public.platform_subscriptions(organization_id,plan_version_id,is_current,status)
 VALUES (:'outside',:'plan',true,'active');
CREATE TEMP TABLE term_deadline AS SELECT clock_timestamp()+interval '4 seconds' AS ends_at;
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at,ends_at)
 VALUES (:'org',:'term_member','member','active',statement_timestamp()-interval '1 minute',(SELECT ends_at FROM term_deadline)),
  (:'outside',:'term_member','member','active',statement_timestamp()-interval '1 minute',NULL);
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'term_member','projects','READ','project',:'project','allow',statement_timestamp()),
        (:'outside',:'term_member','projects','READ','project',:'cross_project','allow',statement_timestamp());
INSERT INTO public.fixture_invitation_projects VALUES (1,:'org',:'project'),(2,:'outside',:'cross_project');

SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid=:'term_member';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(public.current_organization_role(:'org')='member'
 AND public.current_organization_role(:'outside')='member'
 AND public.p6one_authorize(:'org','projects','READ','project',:'project')
 AND (SELECT array_agg(id ORDER BY id) FROM public.fixture_invitation_projects)=ARRAY[1,2],
 'both legitimate memberships can consult their scoped rows before expiry');
RESET ROLE;

SELECT pg_sleep(greatest(0,extract(epoch FROM ((SELECT ends_at FROM term_deadline)
  +interval '100 milliseconds'-clock_timestamp()))));
SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.current_organization_role(:'org') IS NULL
 AND public.current_organization_role(:'outside')='member'
 AND NOT public.p6one_authorize(:'org','projects','READ','project',:'project')
 AND (SELECT array_agg(id ORDER BY id) FROM public.fixture_invitation_projects)=ARRAY[2],
 'real elapsed time ends the current tenant role and its rows but leaves the independent membership intact');
RESET ROLE;
SELECT public.assert_case(EXISTS(SELECT FROM public.organization_members WHERE organization_id=:'org'
 AND user_id=:'term_member' AND status='active' AND ends_at<=statement_timestamp()),
 'expiry requires no cleanup write and preserves the membership record');
ROLLBACK;
\echo ADM04_MEMBERSHIP_TERM_EFFECTIVE_EXPIRY_QUALIFIED
