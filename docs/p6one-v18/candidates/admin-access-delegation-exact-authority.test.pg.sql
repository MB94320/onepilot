-- Runs inside the existing disposable staffing suite before its rollback.
RESET ROLE;
ALTER TABLE p6one_admin_invite_claim.membership_module_ceilings ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_admin_invite_claim.membership_module_ceilings FORCE ROW LEVEL SECURITY;
\ir admin-tenant-invitation-module-veto.sql
CREATE TEMP TABLE exact_resolver_baseline AS SELECT md5(prosrc) body,proacl::text acl,proowner owner
 FROM pg_proc WHERE oid='public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure;
\ir admin-access-delegation-exact-authority.sql

BEGIN;
\set exact_project '50000000-0000-4000-8000-000000000293'
INSERT INTO public.project_projects(id,organization_id,code,status)
 VALUES (:'exact_project',:'org','PRJ-FIXTURE-EXACT','active');
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SELECT public.p6_admin_access_delegation(:'org','create',:'director','Scoped consultation without the parent role',
 'pilotage','READ','pilotage.access_sharing',:'org',p_ends_at=>statement_timestamp()+interval '20 minutes')->>'id' AS exact_pilotage \gset
SELECT public.p6_admin_access_delegation(:'org','create',:'director','Grant a project through the existing operator',
 'projects','READ','project',:'exact_project',p_ends_at=>statement_timestamp()+interval '20 minutes')->>'id' AS exact_project_grant \gset
SET LOCAL fixture.uid = :'director';
SET LOCAL fixture.session = :'director_session';
SELECT public.assert_case(
 public.p6one_authorization_decision(:'org','pilotage','READ','pilotage.access_sharing',:'org')->>'source'='exact_delegation'
 AND NOT public.p6one_authorize(:'org','pilotage','READ','tenant',NULL)
 AND NOT public.p6one_authorize(:'org','pilotage','READ','pilotage.access_sharing',NULL)
 AND NOT public.p6one_authorize(:'org','pilotage','READ','pilotage.access_sharing',:'outside')
 AND NOT public.p6one_authorize(:'outside','pilotage','READ','pilotage.access_sharing',:'org')
 AND NOT public.p6one_authorize(:'org','pilotage','WRITE','pilotage.access_sharing',:'org')
 AND NOT public.p6one_authorize(:'org','pilotage','SHARE','pilotage.access_sharing',:'org')
 AND public.p6_pilotage_access_registry_self_service(:'org')#>>'{rules,0,id}'=:'exact_pilotage',
 'an issued grant supplies only its exact tenant, scope, object and action without a module role');
SET LOCAL fixture.aal='aal1';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','pilotage','READ','pilotage.access_sharing',:'org'),'AAL1 remains denied');
SET LOCAL fixture.aal='aal2';

RESET ROLE;
INSERT INTO public.platform_access_grants(organization_id,user_id,module_key,action_keys,submodule_keys,effect,status,access_level)
 VALUES (:'org',:'director','pilotage',ARRAY[' SHARE '],ARRAY[' ACCÈS & PARTAGE '],'deny','active','view')
 RETURNING id AS legacy_deny \gset
SET LOCAL ROLE authenticated;
SELECT public.assert_case(
 public.p6one_authorize(:'org','pilotage','READ','pilotage.access_sharing',:'org')
 AND public.p6_pilotage_access_registry_self_service(:'org')#>>'{rules,0,id}'=:'exact_pilotage',
 'a historical denial confined to sharing does not block reading the personal register');
RESET ROLE;
UPDATE public.platform_access_grants SET action_keys=ARRAY[' VIEW '] WHERE id=:'legacy_deny';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(
 public.p6one_authorization_decision(:'org','pilotage','READ','pilotage.access_sharing',:'org')->>'source'='consumer_guard',
 'a historical READ action beats the exact grant through the same personal guard');
SELECT public.assert_throws(format('SELECT public.p6_pilotage_access_registry_self_service(%L)',:'org'),'42501');
RESET ROLE;
UPDATE public.platform_access_grants SET action_keys='{}',access_level='none',
 permission_matrix='{" ACCÈS & PARTAGE ":{"level":"VIEW"}}' WHERE id=:'legacy_deny';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(
 NOT public.p6one_authorize(:'org','pilotage','READ','pilotage.access_sharing',:'org'),
 'a historical denial from the permission matrix also beats the exact grant');
SELECT public.assert_throws(format('SELECT public.p6_pilotage_access_registry_self_service(%L)',:'org'),'42501');
RESET ROLE;
DELETE FROM public.platform_access_grants WHERE id=:'legacy_deny';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(
 public.p6one_authorize(:'org','pilotage','READ','pilotage.access_sharing',:'org')
 AND public.p6_pilotage_access_registry_self_service(:'org')#>>'{rules,0,id}'=:'exact_pilotage',
 'removing the legacy denial restores the same narrow exact grant on both paths');
RESET ROLE;

INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'director','pilotage','READ','tenant',:'org','deny',statement_timestamp()) RETURNING id AS exact_deny \gset
SET LOCAL ROLE authenticated;
SELECT public.assert_case(
 public.p6one_authorization_decision(:'org','pilotage','READ','pilotage.access_sharing',:'org')->>'source'='explicit_deny',
 'a canonical parent denial wins over the exact approved grant');
RESET ROLE;
DELETE FROM public.canonical_access_grants WHERE id=:'exact_deny';
INSERT INTO p6one_admin_invite_claim.membership_module_ceilings VALUES (:'org',:'director',ARRAY['projects']);
SET LOCAL ROLE authenticated;
SELECT public.assert_case(
 public.p6one_authorization_decision(:'org','pilotage','READ','pilotage.access_sharing',:'org')->>'source'='invitation_module_ceiling',
 'an invitation module ceiling takes precedence over a valid exact grant');
RESET ROLE;
DELETE FROM p6one_admin_invite_claim.membership_module_ceilings WHERE organization_id=:'org' AND user_id=:'director';
SAVEPOINT exact_licence;
UPDATE public.platform_subscriptions SET status='expired' WHERE organization_id=:'org' AND is_current;
SET LOCAL ROLE authenticated;
SELECT public.assert_case(
 public.p6one_authorization_decision(:'org','pilotage','READ','pilotage.access_sharing',:'org')->>'code'='ENTITLEMENT_DENIED',
 'no exact grant outlives the entitlement');
RESET ROLE;
ROLLBACK TO exact_licence;
UPDATE public.canonical_access_grants SET ends_at=statement_timestamp()-interval '1 second',
 starts_at=statement_timestamp()-interval '1 minute' WHERE id=:'exact_pilotage';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(NOT public.p6one_authorize(:'org','pilotage','READ','pilotage.access_sharing',:'org'),
 'the elapsed grant no longer grants access');
RESET ROLE;

-- A deliberately mismatched fixture row has an otherwise complete audit
-- envelope. The object relation must independently disprove tenant ownership.
DELETE FROM public.canonical_role_permissions WHERE role_key='manager' AND module_key='projects' AND permission_key='READ';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(
 public.p6one_authorization_decision(:'org','projects','READ','project',:'exact_project')->>'source'='exact_delegation'
 AND NOT public.p6one_authorize(:'org','projects','READ','project',:'cross_project'),
 'a real granted project survives removal of the primary module permission for that project alone');
RESET ROLE;
UPDATE public.project_projects SET archived_at=statement_timestamp() WHERE id=:'exact_project' AND organization_id=:'org';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','READ','project',:'exact_project'),
 'a retained grant cannot disclose an archived project');
RESET ROLE;
WITH g AS (
 INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,
   effect,starts_at,ends_at,created_by,reason)
 VALUES (:'org',:'director','projects','READ','project',:'cross_project','allow',statement_timestamp()-interval '1 second',
   statement_timestamp()+interval '10 minutes',:'founder','Test fixture with mismatched ownership')
 RETURNING *
)
INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 SELECT g.created_by,g.organization_id,'admin.access_delegation.create','grant',g.id,'success',
 jsonb_build_object('authority_source','platform_superadmin','recipient_role_at_action',m.role,
   'recipient_membership_created_epoch',extract(epoch from m.created_at),
   'recipient_membership_started_epoch',extract(epoch from m.starts_at),'after',to_jsonb(g))
 FROM g JOIN public.organization_members m ON m.organization_id=g.organization_id AND m.user_id=g.user_id;
SET LOCAL ROLE authenticated;
SELECT public.assert_case(
 NOT public.p6one_authorize(:'org','projects','READ','project',:'cross_project')
 AND NOT public.p6one_authorize(:'outside','projects','READ','project',:'cross_project'),
 'shape-valid grant and provenance cannot launder a cross-tenant project');
RESET ROLE;
ROLLBACK;

\ir admin-access-delegation-exact-authority-rollback.sql
SELECT public.assert_case(
 NOT EXISTS(SELECT FROM exact_resolver_baseline old JOIN pg_proc active
   ON active.oid='public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure
   WHERE md5(active.prosrc)<>old.body OR active.proacl::text IS DISTINCT FROM old.acl OR active.proowner IS DISTINCT FROM old.owner)
 AND to_regprocedure('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)') IS NULL,
 'rollback restores resolver body, ownership and ACL before retiring the exact helper');
\ir admin-tenant-invitation-module-veto-rollback.sql
\echo ADMIN_ACCESS_DELEGATION_EXACT_AUTHORITY_PASS
