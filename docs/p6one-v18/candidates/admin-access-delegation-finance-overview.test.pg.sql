-- Run after the project-object fixture and before its rollback (isolated PostgreSQL).
RESET ROLE;
CREATE TABLE IF NOT EXISTS public.canonical_role_registry(
 role_key text PRIMARY KEY,fr_label text,platform_role boolean,rank integer);
INSERT INTO public.canonical_role_registry(role_key,platform_role) VALUES ('finance_director',false)
 ON CONFLICT(role_key) DO NOTHING;
INSERT INTO public.canonical_role_permissions VALUES ('finance_director','finance','READ');
CREATE TEMP TABLE daf_previous_resolver AS SELECT pg_get_functiondef(p.oid) definition FROM pg_proc p
 WHERE p.oid IN ('public.current_organization_role(uuid)'::regprocedure,'public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure);
CREATE OR REPLACE FUNCTION public.current_organization_role(target_organization_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
AS $function$
 SELECT CASE
   WHEN target_organization_id IS NULL AND public.is_platform_superadmin()
     THEN 'platform_founder'
   WHEN p6one_verified_tenant_admin.active_platform_principal()
     THEN p6one_verified_tenant_admin.demo_business_role(target_organization_id)
   ELSE (
     SELECT CASE lower(btrim(m.role))
       WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin'
       WHEN 'manager' THEN 'manager' WHEN 'member' THEN 'member'
       WHEN 'user' THEN 'member' WHEN 'external' THEN 'external'
       WHEN 'executive_director' THEN CASE WHEN auth.jwt()->>'aal'='aal2'
         THEN CASE WHEN p6one_session_read.require_active(true) IS NOT NULL THEN 'executive_director' END END
       WHEN 'finance_director' THEN CASE WHEN auth.jwt()->>'aal'='aal2'
         THEN CASE WHEN p6one_session_read.require_active(true) IS NOT NULL THEN 'finance_director' END END END
     FROM public.organization_members m
     WHERE m.organization_id=target_organization_id AND m.user_id=auth.uid()
       AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
       AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
     LIMIT 1
   )
 END
$function$;
-- Project governance is outside this exact Finance scope. The previous fixture
-- predates that unrelated consumer, so it remains closed during this scenario.
DO $other_scope$
BEGIN
 IF to_regprocedure('p6one_admin_project_roles.governance_link_active(uuid,uuid,uuid)') IS NULL THEN
  EXECUTE 'CREATE FUNCTION p6one_admin_project_roles.governance_link_active(uuid,uuid,uuid)
   RETURNS boolean LANGUAGE sql STABLE AS ''SELECT false''';
 END IF;
END $other_scope$;
-- Exact hosted decision before this migration. The parent fixture carries an earlier version.
CREATE OR REPLACE FUNCTION public.p6one_authorization_decision(p_organization_id uuid, p_module_key text, p_permission_key text, p_scope_key text DEFAULT 'tenant'::text, p_scope_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
AS $function$
DECLARE
  v_user uuid:=auth.uid(); v_role text; v_plan_version uuid; v_has_grant boolean; v_has_deny boolean; v_has_primary boolean; v_has_additional boolean:=false;
BEGIN
  IF v_user IS NULL THEN RETURN jsonb_build_object('allowed',false,'code','FORBIDDEN','source','identity'); END IF;

  IF p6one_admin_invite_claim.module_excluded(p_organization_id,v_user,p_module_key) THEN
    RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','invitation_module_ceiling');
  END IF;

  IF p6one_verified_tenant_admin.active_platform_principal() THEN
    RETURN p6one_verified_tenant_admin.demo_business_decision(
      p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id);
  END IF;

  IF p_module_key = 'commerce' AND upper(p_permission_key) = 'EXPORT' THEN
    IF p_scope_key IS DISTINCT FROM 'reporting' OR p_scope_id IS DISTINCT FROM p_organization_id
       OR NOT coalesce(public.current_organization_role(p_organization_id) IN ('tenant_owner','tenant_admin','manager','member'),false)
       OR NOT public.p6one_authorize(p_organization_id, 'commerce', 'READ')
    THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','commerce_export_scope'); END IF;
    SELECT coalesce(bool_or(g.effect = 'allow' AND g.scope_key = 'reporting' AND g.scope_id = p_organization_id),false),
           coalesce(bool_or(g.effect = 'deny'),false)
      INTO v_has_grant,v_has_deny
      FROM public.canonical_access_grants AS g
      WHERE g.organization_id = p_organization_id AND g.user_id = v_user
        AND g.module_key = 'commerce' AND g.permission_key = 'EXPORT'
        AND ((g.scope_key = 'tenant' AND g.scope_id IS NULL)
          OR (g.scope_key = 'reporting' AND (g.scope_id IS NULL OR g.scope_id = p_organization_id)))
        AND g.revoked_at IS NULL AND g.starts_at <= statement_timestamp()
        AND (g.ends_at IS NULL OR g.ends_at > statement_timestamp());
    RETURN jsonb_build_object('allowed',v_has_grant AND NOT v_has_deny,
      'code',CASE WHEN v_has_grant AND NOT v_has_deny THEN 'ALLOW' ELSE 'GRANT_DENIED' END,
      'source',CASE WHEN v_has_deny THEN 'explicit_deny' WHEN v_has_grant THEN 'grant' ELSE 'scope' END);
  END IF;
  v_role:=public.current_organization_role(p_organization_id);
  IF v_role IS NULL THEN RETURN jsonb_build_object('allowed',false,'code','TENANT_DENIED','source','tenant_boundary'); END IF;
  SELECT s.plan_version_id INTO v_plan_version FROM public.platform_subscriptions s
    WHERE s.organization_id=p_organization_id AND s.is_current AND s.status IN ('trialing','active') AND s.starts_at <= statement_timestamp() AND (s.ends_at IS NULL OR s.ends_at > statement_timestamp()) LIMIT 1;
  IF v_plan_version IS NULL OR NOT EXISTS(
    SELECT 1 FROM public.canonical_plan_entitlements e
    WHERE e.plan_version_id=v_plan_version AND e.entitlement_key='module.'||p_module_key AND e.enabled) THEN
    RETURN jsonb_build_object('allowed',false,'code','ENTITLEMENT_DENIED','source','plan');
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.canonical_role_permissions rp
    WHERE rp.role_key=v_role AND rp.module_key=p_module_key AND rp.permission_key=upper(p_permission_key)) INTO v_has_primary;
  IF NOT v_has_primary AND p_scope_key='project' AND p_scope_id IS NOT NULL
     AND upper(p_permission_key)='READ' AND p_module_key IN ('projects','finance') THEN
    v_has_additional := p6one_admin_project_roles.effective(
      p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id);
  END IF;
  IF NOT v_has_primary AND NOT v_has_additional THEN
    CASE p6one_admin_access_delegation.exact_authority(p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id)
    WHEN 'exact_delegation' THEN RETURN jsonb_build_object('allowed',true,'code','ALLOW','source','exact_delegation');
    WHEN 'explicit_deny' THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','explicit_deny');
    WHEN 'consumer_guard' THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','consumer_guard');
    ELSE RETURN jsonb_build_object('allowed',false,'code','ROLE_DENIED','source','role');
    END CASE;
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.canonical_access_grants g WHERE g.organization_id=p_organization_id
      AND g.user_id=v_user AND g.module_key=p_module_key AND g.permission_key=upper(p_permission_key)
      AND g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)
      AND g.effect='deny' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())),
    EXISTS(SELECT 1 FROM public.canonical_access_grants g WHERE g.organization_id=p_organization_id
      AND g.user_id=v_user AND g.module_key=p_module_key AND g.permission_key=upper(p_permission_key)
      AND g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)
      AND (p_scope_key<>'projects.governance' OR p6one_admin_project_roles.governance_link_active(p_organization_id,g.id,v_user))
      AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
      AND (g.module_key<>'projects' OR g.permission_key<>'APPROVE' OR g.scope_key<>'project'
        OR NOT p6one_admin_access_delegation.provenance(g.organization_id,g.id)
        OR p6one_admin_access_delegation.effective_approval(g.organization_id,g.id,g.user_id,g.scope_id))) INTO v_has_deny,v_has_grant;
  IF v_has_deny THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','explicit_deny'); END IF;
  IF v_has_additional OR (NOT v_has_grant AND p_scope_key='project' AND p_scope_id IS NOT NULL
     AND upper(p_permission_key)='READ' AND p_module_key IN ('projects','finance')
     AND p6one_admin_project_roles.effective(p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id)) THEN
    RETURN jsonb_build_object('allowed',true,'code','ALLOW','source','additional_project_role');
  END IF;
  IF p_scope_key<>'tenant' AND p_scope_id IS NOT NULL AND NOT v_has_grant THEN
    RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','scope');
  END IF;
  RETURN jsonb_build_object('allowed',true,'code','ALLOW','source',CASE WHEN v_has_grant THEN 'grant' ELSE 'role' END);
END $function$;
\ir admin-access-delegation-finance-overview.sql

BEGIN;
UPDATE public.organization_members SET role='finance_director' WHERE organization_id=:'org' AND user_id=:'director';
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'director';
SET LOCAL fixture.session = :'director_session';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(public.current_organization_role(:'org')='finance_director'
 AND NOT public.p6one_authorize(:'org','finance','READ','finance.overview',:'org'),
 'canonical DAF starts without Vue financière delegation');

SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'director','finance.overview',:'org')->'options'
 @> '[{"module_key":"finance","permission_key":"READ","scope_key":"finance.overview"}]'::jsonb,
 'the existing delegation operator offers the exact scope');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'director','Foreign tenant fixture','finance','READ','finance.overview',:'outside'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'director','Unsupported EXPORT fixture','finance','EXPORT','finance.overview',:'org'),'22023');
SELECT public.p6_admin_access_delegation(:'org','create',:'director','Fixture Vue financière seule',
 'finance','READ','finance.overview',:'org',p_ends_at=>statement_timestamp()+interval '20 minutes')->>'id' AS daf_grant \gset
SELECT public.assert_case(public.p6_admin_access_delegation_read(:'org',:'daf_grant')->>'id'=:'daf_grant'
 AND public.p6_admin_access_delegation_managed(:'org',:'director')->'grant_ids' @> jsonb_build_array(:'daf_grant'::uuid),
 'managed, dated decision is readable through the existing admin API');
SET LOCAL fixture.uid=:'director';
SET LOCAL fixture.session=:'director_session';
SELECT public.assert_case(public.p6one_authorization_decision(:'org','finance','READ','finance.overview',:'org')->>'source'='exact_delegation'
 AND NOT public.p6one_authorize(:'org','finance','READ','finance.overview',:'outside')
 AND NOT public.p6one_authorize(:'outside','finance','READ','finance.overview',:'org')
 AND NOT public.p6one_authorize(:'org','finance','READ','finance.billing',:'org')
 AND NOT public.p6one_authorize(:'org','finance','WRITE','finance.overview',:'org')
 AND NOT public.p6one_authorize(:'org','finance','EXPORT','finance.overview',:'org'),
 'reading the exact tenant view authorizes neither a different tenant, scope or action');
SET LOCAL fixture.aal='aal1';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','finance','READ','finance.overview',:'org'),'AAL1 denied');
SET LOCAL fixture.aal='aal2';
SAVEPOINT daf_deny;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'director','finance','READ','tenant',NULL,'deny',statement_timestamp());
SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.p6one_authorization_decision(:'org','finance','READ','finance.overview',:'org')->>'source'='explicit_deny',
 'tenant-level READ veto precedes the exact proof');
ROLLBACK TO daf_deny;
SAVEPOINT daf_expiry;
RESET ROLE;
UPDATE public.canonical_access_grants SET starts_at=statement_timestamp()-interval '2 minutes',
 ends_at=statement_timestamp()-interval '1 minute' WHERE id=:'daf_grant';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(NOT public.p6one_authorize(:'org','finance','READ','finance.overview',:'org'),'expired grant is unavailable');
ROLLBACK TO daf_expiry;
SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'daf_grant','Revoke only Vue financière')->>'revoked_at';
SET LOCAL fixture.uid=:'director';
SET LOCAL fixture.session=:'director_session';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','finance','READ','finance.overview',:'org'),'revocation closes exact scope');
RESET ROLE;
COMMIT;

\ir admin-access-delegation-finance-overview-rollback.sql
SELECT public.assert_case((SELECT count(*) FROM public.canonical_audit_events WHERE target_id=:'daf_grant' AND result='success')=2
 AND EXISTS(SELECT FROM public.canonical_access_grants WHERE id=:'daf_grant' AND revoked_at IS NOT NULL),
 'rollback preserves assignment and revocation evidence');
DO $restore$ DECLARE saved text; BEGIN FOR saved IN SELECT definition FROM daf_previous_resolver LOOP EXECUTE saved; END LOOP; END $restore$;
UPDATE public.organization_members SET role='manager' WHERE organization_id=:'org' AND user_id=:'director';
\echo ADMIN_ACCESS_DELEGATION_FINANCE_OVERVIEW_PASS
