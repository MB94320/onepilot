\set ON_ERROR_STOP on
-- Reuse the tenant and platform membership command contracts on disposable PostgreSQL.
\ir admin-platform-company-administrator.test.pg.sql
\ir admin-platform-company-administrator.sql

CREATE TABLE public.canonical_role_registry(
 role_key text PRIMARY KEY,fr_label text NOT NULL,platform_role boolean NOT NULL,rank integer NOT NULL,
 CONSTRAINT canonical_role_registry_role_key_check CHECK (role_key IN (
 'platform_founder','tenant_owner','tenant_admin','manager','member','external','project_director','project_manager'))
);
CREATE TABLE public.canonical_role_permissions(
 role_key text REFERENCES public.canonical_role_registry(role_key) ON DELETE CASCADE,
 module_key text,permission_key text,PRIMARY KEY(role_key,module_key,permission_key)
);
ALTER TABLE public.canonical_role_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_role_permissions ENABLE ROW LEVEL SECURITY;
GRANT SELECT,UPDATE ON public.organization_members,public.canonical_role_registry TO authenticated;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT SELECT ON public.organizations TO authenticated;
CREATE POLICY fixture_organization_owner_read ON public.organizations
 FOR SELECT TO authenticated USING (owner_user_id=auth.uid());
INSERT INTO public.canonical_role_registry VALUES
 ('platform_founder','Founder',true,100),('tenant_owner','Owner',false,90),
 ('tenant_admin','Admin',false,80),('manager','Manager',false,60),('member','Member',false,40),
 ('external','External',false,20),('project_director','Project Director',false,0),('project_manager','Project Manager',false,0);
INSERT INTO public.canonical_role_permissions VALUES
 ('tenant_owner','admin','ADMIN'),('tenant_admin','admin','ADMIN'),('member','pilotage','READ'),('member','finance','READ');
CREATE TABLE public.platform_subscriptions(
 organization_id uuid,plan_version_id uuid,is_current boolean,status text,starts_at timestamptz,ends_at timestamptz
);
CREATE TABLE public.canonical_plan_entitlements(plan_version_id uuid,entitlement_key text,enabled boolean);
CREATE TABLE public.canonical_access_grants(
 organization_id uuid,user_id uuid,module_key text,permission_key text,scope_key text,scope_id uuid,
 effect text,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz,id uuid DEFAULT gen_random_uuid()
);
INSERT INTO public.platform_subscriptions VALUES
 ('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',true,'active',now(),NULL);
INSERT INTO public.canonical_plan_entitlements
 SELECT '30000000-0000-4000-8000-000000000001',k,true FROM unnest(ARRAY['module.admin','module.profile','module.pilotage','module.finance']) k;

CREATE SCHEMA p6one_admin_invite_claim;
CREATE FUNCTION p6one_admin_invite_claim.module_excluded(uuid,uuid,text) RETURNS boolean
LANGUAGE sql STABLE AS $$SELECT coalesce(current_setting('fixture.module_ceiling',true)=$3,false)$$;
CREATE SCHEMA p6one_admin_access_delegation;
CREATE FUNCTION p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)
RETURNS text LANGUAGE sql STABLE AS $$SELECT NULL::text$$;
CREATE FUNCTION p6one_admin_access_delegation.provenance(uuid,uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.effective_approval(uuid,uuid,uuid,uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE SCHEMA p6one_admin_project_roles;
CREATE FUNCTION p6one_admin_project_roles.effective(uuid,text,text,text,uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_project_roles.governance_link_active(uuid,uuid,uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_verified_tenant_admin.active_platform_principal()
RETURNS boolean LANGUAGE sql STABLE AS $$SELECT public.is_platform_superadmin()$$;
CREATE FUNCTION p6one_verified_tenant_admin.demo_business_role(uuid)
RETURNS text LANGUAGE sql STABLE AS $$SELECT NULL::text$$;

-- Exact decision and current role definitions captured in read-only DEMO qualification.
DROP FUNCTION public.current_organization_role(uuid);
CREATE FUNCTION public.current_organization_role(target_organization_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $actual$
 SELECT CASE
   WHEN target_organization_id IS NULL AND public.is_platform_superadmin()
     THEN 'platform_founder'
   WHEN p6one_verified_tenant_admin.active_platform_principal()
     THEN p6one_verified_tenant_admin.demo_business_role(target_organization_id)
   ELSE (
     SELECT CASE lower(btrim(m.role))
       WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin'
       WHEN 'manager' THEN 'manager' WHEN 'member' THEN 'member'
       WHEN 'user' THEN 'member' WHEN 'external' THEN 'external' END
     FROM public.organization_members m
     WHERE m.organization_id=target_organization_id AND m.user_id=auth.uid()
       AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
       AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
     LIMIT 1
   )
 END
$actual$;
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
CREATE OR REPLACE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT 'tenant',uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT COALESCE((public.p6one_authorization_decision($1,$2,$3,$4,$5)->>'allowed')::boolean,false)
$$;
CREATE FUNCTION public.fixture_executive_assert(predicate boolean,message text) RETURNS void
LANGUAGE plpgsql AS $$BEGIN IF predicate IS NOT TRUE THEN RAISE EXCEPTION '%',message; END IF; END$$;
CREATE FUNCTION public.fixture_executive_assign(target int,new_role text) RETURNS jsonb
LANGUAGE sql AS $$
 SELECT public.p6_admin_command('tenant','10000000-0000-4000-8000-000000000001','set_membership_role',
 ('20000000-0000-4000-8000-'||lpad(target::text,12,'0'))::uuid,'Select a synthetic business role',jsonb_build_object('role',new_role))
$$;
CREATE FUNCTION public.fixture_executive_refuse(target int,new_role text,code text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
 PERFORM public.fixture_executive_assign(target,new_role);
 RAISE EXCEPTION 'expected failure %',code;
EXCEPTION WHEN OTHERS THEN IF SQLERRM<>code THEN RAISE; END IF;
END
$$;
CREATE TEMP TABLE fixture_executive_baseline AS SELECT oid,prosrc,proacl::text acl
FROM pg_proc WHERE oid IN ('public.current_organization_role(uuid)'::regprocedure,
'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'::regprocedure,
'public.p6_admin_membership_capabilities(uuid)'::regprocedure,'public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure);

\ir admin-executive-tenant-profiles.sql

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal2';
SET fixture.session='active';
SELECT public.fixture_executive_refuse(16,'executive_director','ROLE_DENIED');
SELECT public.fixture_executive_assert(public.p6_admin_membership_capabilities('10000000-0000-4000-8000-000000000001')
 ->'executive_role_transition'='false'::jsonb,'Administrator cannot see executive controls');
DO $$DECLARE written int;
BEGIN
 UPDATE public.organization_members SET role='executive_director';
 GET DIAGNOSTICS written=ROW_COUNT;
 IF written<>0 THEN RAISE EXCEPTION 'Direct membership writes must remain blocked'; END IF;
 UPDATE public.canonical_role_registry SET platform_role=true WHERE role_key='executive_director';
 GET DIAGNOSTICS written=ROW_COUNT;
 IF written<>0 THEN RAISE EXCEPTION 'Direct role catalogue writes must remain blocked'; END IF;
END$$;
SET fixture.actor='20000000-0000-4000-8000-000000000001';
SET fixture.aal='aal1';
SELECT public.fixture_executive_refuse(16,'executive_director','MFA_REQUIRED');
SET fixture.aal='aal2';
SELECT public.fixture_executive_refuse(1,'executive_director','ROLE_DENIED');
SELECT public.fixture_executive_refuse(3,'executive_director','ROLE_DENIED');
SELECT public.fixture_executive_refuse(8,'finance_director','ROLE_DENIED');
SELECT public.fixture_executive_assert(public.p6_admin_membership_capabilities('10000000-0000-4000-8000-000000000001')
 ->'executive_role_transition'='true'::jsonb,'Verified owner can see executive controls');
SELECT public.fixture_executive_assert(
 public.fixture_executive_assign(16,'executive_director')#>>'{result,role}'='executive_director','DG assigned by owner');
SELECT public.fixture_executive_assert(
 public.fixture_executive_assign(17,'finance_director')#>>'{result,role}'='finance_director','DAF assigned by owner');
SET fixture.actor='20000000-0000-4000-8000-000000000016';
SELECT public.fixture_executive_assert(
 public.current_organization_role('10000000-0000-4000-8000-000000000001')='executive_director'
 AND public.current_organization_role('10000000-0000-4000-8000-000000000002')='member'
 AND public.p6one_authorize('10000000-0000-4000-8000-000000000001','pilotage','READ')
 AND NOT public.p6one_authorize('10000000-0000-4000-8000-000000000001','pilotage','WRITE')
 AND NOT public.p6one_authorize('10000000-0000-4000-8000-000000000001','finance','READ')
 AND NOT public.p6one_authorize('10000000-0000-4000-8000-000000000001','admin','ADMIN')
 AND NOT public.p6one_authorize('10000000-0000-4000-8000-000000000003','pilotage','READ'),'DG true tenant Pilotage profile');
SET fixture.aal='aal1';
SELECT public.fixture_executive_assert(
 NOT public.p6one_authorize('10000000-0000-4000-8000-000000000001','pilotage','READ'),'AAL1 denied');
SET fixture.aal='aal2';
SET fixture.session='missing';
SELECT public.fixture_executive_assert(
 NOT public.p6one_authorize('10000000-0000-4000-8000-000000000001','pilotage','READ'),'Expired session denied');
SET fixture.session='active';
SET fixture.module_ceiling='pilotage';
SELECT public.fixture_executive_assert(
 NOT public.p6one_authorize('10000000-0000-4000-8000-000000000001','pilotage','READ'),'Invitation ceiling always respected');
SET fixture.module_ceiling='';
SET fixture.actor='20000000-0000-4000-8000-000000000017';
SELECT public.fixture_executive_assert(
 public.current_organization_role('10000000-0000-4000-8000-000000000001')='finance_director'
 AND public.p6one_authorize('10000000-0000-4000-8000-000000000001','finance','READ')
 AND NOT public.p6one_authorize('10000000-0000-4000-8000-000000000001','finance','EXPORT')
 AND NOT public.p6one_authorize('10000000-0000-4000-8000-000000000001','finance','APPROVE')
 AND NOT public.p6one_authorize('10000000-0000-4000-8000-000000000001','pilotage','READ'),'DAF Finance READ only');

RESET ROLE;
INSERT INTO public.canonical_access_grants (organization_id,user_id,module_key,permission_key,scope_key,effect,starts_at)
 VALUES('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000017','finance','READ','tenant','deny',now());
SET ROLE authenticated;
SELECT public.fixture_executive_assert(
 public.p6one_authorization_decision('10000000-0000-4000-8000-000000000001','finance','READ')->>'source'='explicit_deny',
 'Canonical deny wins over DAF read');
RESET ROLE;
UPDATE public.canonical_plan_entitlements SET enabled=false WHERE entitlement_key='module.pilotage';
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000016';
SELECT public.fixture_executive_assert(
 public.p6one_authorization_decision('10000000-0000-4000-8000-000000000001','pilotage','READ')->>'code'='ENTITLEMENT_DENIED',
 'Executive role never includes a licence');
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SELECT public.fixture_executive_refuse(16,'member','ROLE_DENIED');
SET fixture.actor='20000000-0000-4000-8000-000000000001';
SELECT public.fixture_executive_assert(public.fixture_executive_assign(16,'member')#>>'{result,role}'='member','Owner restores DG fixture');
SELECT public.fixture_executive_assert(public.fixture_executive_assign(17,'member')#>>'{result,role}'='member','Owner restores DAF fixture');
RESET ROLE;

\ir admin-executive-tenant-profiles-rollback.sql
SELECT public.fixture_executive_assert(
 NOT EXISTS(SELECT FROM fixture_executive_baseline old JOIN pg_proc active USING (oid)
  WHERE active.prosrc IS DISTINCT FROM old.prosrc OR active.proacl::text IS DISTINCT FROM old.acl)
 AND (SELECT count(*) FROM public.canonical_audit_events
  WHERE action_key='admin.set_membership_role' AND EXISTS (SELECT FROM unnest(ARRAY['executive_director','finance_director']) r
   WHERE r IN (metadata#>>'{previous_state,role}',metadata#>>'{resulting_state,role}')))=4
 AND NOT EXISTS(SELECT FROM public.canonical_role_registry WHERE role_key IN ('executive_director','finance_director')),
 'Rollback restores functions and ACL and keeps role audit');
\echo ADM19_EXECUTIVE_TENANT_PROFILES_PASS
