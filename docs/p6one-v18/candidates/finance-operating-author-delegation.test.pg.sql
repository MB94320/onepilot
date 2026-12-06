\set ON_ERROR_STOP on
\ir finance-source-margins-authority.test.pg.sql
ALTER TABLE public.canonical_scope_registry ADD COLUMN fr_label text;
CREATE SCHEMA p6one_admin_access_delegation;
CREATE SCHEMA p6one_admin_invite_claim;
CREATE SCHEMA p6one_pilotage_access_registry;
CREATE TABLE public.canonical_module_registry(module_key text PRIMARY KEY,active boolean NOT NULL);
CREATE TABLE public.canonical_permission_registry(permission_key text PRIMARY KEY);
CREATE TABLE public.platform_superadmins(user_id uuid PRIMARY KEY);
ALTER TABLE public.organizations ADD COLUMN owner_user_id uuid;
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text,status text DEFAULT 'active',
 created_at timestamptz DEFAULT now(), starts_at timestamptz DEFAULT now(),ends_at timestamptz,suspended_at timestamptz,revoked_at timestamptz);
CREATE TABLE public.canonical_role_permissions(role_key text,module_key text,permission_key text);
CREATE TABLE public.platform_subscriptions(organization_id uuid,plan_version_id uuid,is_current boolean,status text);
CREATE TABLE public.canonical_plan_entitlements(plan_version_id uuid,entitlement_key text,enabled boolean);
CREATE TABLE public.canonical_access_grants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid,user_id uuid,created_by uuid,
 module_key text,permission_key text,scope_key text,scope_id uuid,effect text,
 starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz,reason text
);
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT auth.uid()='00000000-0000-0000-0000-000000000012'::uuid $$;
CREATE FUNCTION p6one_admin_invite_claim.module_excluded(uuid,uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.require_admin(uuid) RETURNS text LANGUAGE plpgsql STABLE AS $$
BEGIN
 IF $1 IS DISTINCT FROM '00000000-0000-0000-0000-000000000001'::uuid OR NOT public.is_platform_superadmin()
  OR p6one_session_read.require_active(true) IS NULL THEN RAISE EXCEPTION 'FIXTURE_ADMIN_DENIED' USING ERRCODE='42501'; END IF;
 RETURN 'tenant_owner';
END $$;
CREATE FUNCTION p6one_admin_access_delegation.business_object_contracts()
 RETURNS TABLE(scope_key text,module_key text,permission_key text,object_type text,lifetime interval,recipient_roles text[])
 LANGUAGE sql STABLE AS $$SELECT NULL::text,NULL::text,NULL::text,NULL::text,NULL::interval,NULL::text[] WHERE false$$;
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_contracts()
 RETURNS TABLE(scope_key text,module_key text,permission_key text,organization_id uuid,project_id uuid,lifetime interval,founder_authority_scope text)
 LANGUAGE sql STABLE AS $$SELECT NULL::text,NULL::text,NULL::text,NULL::uuid,NULL::uuid,NULL::interval,NULL::text WHERE false$$;
CREATE FUNCTION p6one_admin_access_delegation.project_consumer_scopes()
 RETURNS TABLE(scope_key text,require_live_project boolean,requires_project_read boolean)
 LANGUAGE sql STABLE AS $$SELECT NULL::text,false,false WHERE false$$;
CREATE FUNCTION p6one_admin_access_delegation.business_object_exists(uuid,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.business_object_veto(uuid,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT true$$;
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_veto(uuid,uuid,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT true$$;
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_membership(uuid,uuid,uuid,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.governance_membership(uuid,uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.effective_approval(uuid,uuid,uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.lot_parent_deny_start(uuid,uuid,uuid,text[]) RETURNS timestamptz LANGUAGE sql STABLE AS $$SELECT NULL::timestamptz$$;
CREATE FUNCTION p6one_pilotage_access_registry.delegated_view(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_billing_drafts.bl_evidence_review_version(uuid,uuid) RETURNS TABLE(pending boolean) LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.provenance(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS (SELECT FROM public.canonical_audit_events WHERE organization_id=$1 AND target_id=$2
  AND action_key='admin.access_delegation.create' AND result='success')
$$;
CREATE FUNCTION p6one_admin_access_delegation.invitation_project_submodule(uuid,uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.lock_business_object(uuid,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.staffing_project_read_expiry(uuid,uuid,uuid) RETURNS timestamptz LANGUAGE sql STABLE AS $$SELECT NULL::timestamptz$$;
CREATE FUNCTION p6one_admin_access_delegation.project_read_expiry(uuid,uuid,uuid) RETURNS timestamptz LANGUAGE sql STABLE AS $$SELECT NULL::timestamptz$$;
CREATE SCHEMA p6one_project_capacity_private;
CREATE FUNCTION p6one_project_capacity_private.project_absence_is_published(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.external_planning_source(uuid,uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.approval_membership(uuid,uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.suspension(uuid,uuid,timestamptz) RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT NULL::jsonb$$;
SET check_function_bodies=off;
\ir finance-operating-author-delegation.fixture.sql
SET check_function_bodies=on;
CREATE FUNCTION p6one_admin_access_delegation.supported(p_module text,p_permission text,p_scope text) RETURNS boolean
LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM p6one_admin_access_delegation.tenant_submodule_contracts() c
  WHERE (c.module_key,c.permission_key,c.scope_key)=(p_module,p_permission,p_scope))
$$;
\set tenant '00000000-0000-0000-0000-000000000001'
\set actor '00000000-0000-0000-0000-000000000012'
\set author '00000000-0000-0000-0000-000000000011'
\set actor_session '00000000-0000-0000-0000-000000000024'
\set author_session '00000000-0000-0000-0000-000000000022'
\set plan '00000000-0000-0000-0000-000000000028'
UPDATE public.organizations SET owner_user_id=:'actor' WHERE id=:'tenant';
INSERT INTO public.organization_members(organization_id,user_id,role,starts_at) VALUES
 (:'tenant',:'actor','owner',now()-interval '1 hour'),(:'tenant',:'author','member',now()-interval '1 hour');
INSERT INTO public.platform_superadmins VALUES (:'actor');
INSERT INTO public.canonical_module_registry VALUES ('finance',true);
INSERT INTO public.canonical_permission_registry VALUES ('READ'),('WRITE'),('APPROVE'),('SHARE');
INSERT INTO public.platform_subscriptions VALUES (:'tenant',:'plan',true,'active');
INSERT INTO public.canonical_plan_entitlements VALUES (:'plan','module.finance',true);
INSERT INTO public.canonical_scope_registry(scope_key,fr_label,resource_bound)
 VALUES ('finance.overview','Vue financière',true),('finance.expenses','Notes de frais',true);
\ir finance-operating-author-delegation.sql
SELECT proname,md5(pg_get_functiondef(p.oid)) installed_digest
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='p6one_admin_access_delegation' AND p.proname IN ('tenant_submodule_contracts','exact_authority')
ORDER BY proname;
\ir finance-operating-source-authority.sql
SELECT set_config('fixture.actor',:'actor',false),set_config('fixture.session',:'actor_session',false),
 set_config('fixture.action','all',false),set_config('fixture.aal','aal2',false),set_config('fixture.finance_legacy','none',false);
DO $operateur$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; u uuid:='00000000-0000-0000-0000-000000000011';
BEGIN
 IF jsonb_array_length(p6one_admin_access_delegation.tenant_submodule_offer(t,u,'finance.operating_statement',t)->'options')<>2
 OR p6one_admin_access_delegation.supported('finance','APPROVE','finance.operating_statement') THEN
  RAISE EXCEPTION 'The operator did not offer exactly READ and WRITE'; END IF;
 BEGIN
  PERFORM p6one_admin_access_delegation.operate(t,'create',u,'Recette hors périmètre', 'finance','WRITE','finance.operating_statement',
   '00000000-0000-0000-0000-000000000101',NULL,now()+interval '10 minutes');
  RAISE EXCEPTION 'Tenant grant was issued with a project ID';
 EXCEPTION WHEN insufficient_privilege OR invalid_parameter_value THEN NULL; END;
 PERFORM p6one_admin_access_delegation.operate(t,'create',u,'Recette source EBITDA lecture', 'finance','READ','finance.operating_statement',t,NULL,now()+interval '10 minutes');
 PERFORM p6one_admin_access_delegation.operate(t,'create',u,'Recette source EBITDA rédaction', 'finance','WRITE','finance.operating_statement',t,NULL,now()+interval '10 minutes');
 IF (SELECT count(*) FROM public.canonical_access_grants WHERE organization_id=t AND scope_id=t AND user_id=u
     AND scope_key='finance.operating_statement' AND permission_key IN ('READ','WRITE'))<>2
 OR (SELECT count(*) FROM public.canonical_audit_events WHERE organization_id=t AND action_key='admin.access_delegation.create'
   AND metadata#>>'{after,scope_key}'='finance.operating_statement')<>2
 THEN RAISE EXCEPTION 'Operator grant or canonical audit missing'; END IF;
END
$operateur$;
SELECT set_config('fixture.actor',:'author',false),set_config('fixture.session',:'author_session',false);
DO $auteur$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; m date:='2026-04-01';
BEGIN
 IF public.p6one_finance_source_evidence(t,'list','operating_statement',m)->>'canReserve' IS DISTINCT FROM 'true'
 OR public.p6one_finance_operating_statement(t,m,'get')->>'canPrepare' IS DISTINCT FROM 'true'
 OR p6one_finance_closure.operating_author_allowed(t,'APPROVE')
 THEN RAISE EXCEPTION 'Exact source author path failed or leaked approval'; END IF;
 BEGIN
  PERFORM public.p6one_finance_source_evidence(t,'list','purchase_extract',m);
  RAISE EXCEPTION 'Operating-statement authority opened purchases';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal1',false);
 IF p6one_finance_closure.operating_author_allowed(t,'READ') THEN RAISE EXCEPTION 'AAL1 source authority'; END IF;
 PERFORM set_config('fixture.aal','aal2',false);
 INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES(t,auth.uid(),'finance','READ','finance.margins',t,'deny',now()-interval '1 minute');
 IF p6one_finance_closure.operating_author_allowed(t,'WRITE') THEN RAISE EXCEPTION 'Exact action bypassed inherited refusal'; END IF;
 DELETE FROM public.canonical_access_grants WHERE effect='deny';
 UPDATE public.canonical_access_grants SET revoked_at=now() WHERE scope_key='finance.operating_statement' AND permission_key='WRITE';
 IF p6one_finance_closure.operating_author_allowed(t,'WRITE') OR NOT p6one_finance_closure.operating_author_allowed(t,'READ')
 THEN RAISE EXCEPTION 'Revoking WRITE did not preserve READ'; END IF;
END
$auteur$;
SELECT set_config('fixture.actor',:'actor',false),set_config('fixture.session',:'actor_session',false);
SELECT p6one_admin_access_delegation.operate(:'tenant','revoke',id,'Recette retrait de l’autorisation EBITDA',NULL,NULL,NULL,NULL,NULL,NULL)
 FROM public.canonical_access_grants WHERE scope_key='finance.operating_statement' AND permission_key='READ';
\ir finance-operating-author-delegation-disable.sql
DO $fermeture$
BEGIN
 IF p6one_finance_closure.operating_author_allowed('00000000-0000-0000-0000-000000000001','READ')
 OR p6one_admin_access_delegation.supported('finance','READ','finance.operating_statement')
 THEN RAISE EXCEPTION 'Rollback did not close author scope'; END IF;
 IF (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.access_delegation.create')<>2
 THEN RAISE EXCEPTION 'Rollback lost grant history'; END IF;
END
$fermeture$;
SELECT 'FINANCE_OPERATING_AUTHOR_CANONICAL_OPERATOR_AND_EXACT_CONSUMER_OK';
