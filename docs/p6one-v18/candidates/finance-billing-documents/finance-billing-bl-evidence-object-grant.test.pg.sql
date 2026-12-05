-- PostgreSQL isolated fixture. The seven operator functions below keep the recorded DEMO bodies
-- so the candidate's fingerprint checks and real CREATE/REVOKE path are exercised offline.
-- All schemas, keys, subscriptions, identities and objects created by this file are synthetic.
\set ON_ERROR_STOP on
CREATE SCHEMA auth;
CREATE SCHEMA p6one_admin_access_delegation;
CREATE SCHEMA p6one_billing_drafts;
CREATE SCHEMA p6one_commercial;
CREATE SCHEMA p6one_admin_invite_claim;
CREATE SCHEMA p6one_demo_ged;
CREATE SCHEMA p6one_delivery;
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE ROLE service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT '30000000-0000-4000-8000-000000000001'::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql AS $$
 SELECT $1='20000000-0000-4000-8000-000000000001'::uuid AND coalesce(current_setting('fixture.share',true),'yes')='yes'
$$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql AS $$SELECT NULL::uuid$$;
CREATE FUNCTION p6one_admin_access_delegation.require_admin(uuid) RETURNS text LANGUAGE sql AS $$SELECT 'tenant_owner'::text$$;
CREATE FUNCTION p6one_admin_access_delegation.provenance(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.lot_parent_deny_start(uuid,uuid,uuid,text[]) RETURNS timestamptz LANGUAGE sql AS $$SELECT NULL::timestamptz$$;
CREATE FUNCTION p6one_commercial.feature_entitled(uuid,text) RETURNS boolean LANGUAGE sql AS $$SELECT coalesce(current_setting('fixture.licence',true),'yes')='yes'$$;
CREATE FUNCTION p6one_admin_invite_claim.module_excluded(uuid,uuid,text) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
CREATE FUNCTION p6one_demo_ged.managed_version_veto(uuid,uuid,uuid) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
CREATE FUNCTION p6one_demo_ged.managed_version_path(uuid,uuid,uuid) RETURNS text LANGUAGE sql AS $$
 SELECT CASE WHEN $1='20000000-0000-4000-8000-000000000001' AND $3=current_setting('fixture.ged',true)::uuid THEN 'private.pdf' END
$$;
CREATE FUNCTION p6one_billing_drafts.read_accepted_bl_source(uuid,text,boolean) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
 IF current_setting('fixture.bl',true)='denied' THEN RAISE insufficient_privilege; END IF;
 RETURN '{}'::jsonb;
END
$$;
CREATE TABLE public.canonical_scope_registry (scope_key text PRIMARY KEY,resource_bound boolean);
CREATE TABLE public.canonical_module_registry (module_key text PRIMARY KEY,active boolean);
CREATE TABLE public.canonical_permission_registry (permission_key text PRIMARY KEY);
CREATE TABLE public.organization_members (organization_id uuid,user_id uuid,ends_at timestamptz,starts_at timestamptz DEFAULT now()-interval '1 minute',suspended_at timestamptz,revoked_at timestamptz,status text DEFAULT 'active',role text);
CREATE TABLE public.organizations (id uuid,owner_user_id uuid);
CREATE TABLE public.platform_superadmins (user_id uuid);
CREATE TABLE public.canonical_role_permissions (role_key text,module_key text,permission_key text);
CREATE TABLE public.platform_subscriptions (organization_id uuid,plan_version_id uuid,is_current boolean,status text);
CREATE TABLE public.canonical_plan_entitlements (plan_version_id uuid,entitlement_key text,enabled boolean);
CREATE TABLE public.canonical_access_grants (
 id uuid DEFAULT gen_random_uuid(), organization_id uuid, user_id uuid, module_key text DEFAULT 'finance',
 permission_key text DEFAULT 'READ', scope_key text DEFAULT 'document', scope_id uuid,effect text DEFAULT 'allow',
 starts_at timestamptz DEFAULT now()-interval '1 minute',ends_at timestamptz,revoked_at timestamptz
);
CREATE TABLE public.canonical_audit_events (organization_id uuid,target_id uuid,action_key text,result text);
CREATE TABLE public.platform_access_grants (organization_id uuid,user_id uuid,employee_id uuid,module_key text,effect text,status text,suspended_at timestamptz,archived_at timestamptz,starts_at timestamptz,ends_at timestamptz,submodule_keys text[],action_keys text[],access_level text,permission_matrix jsonb);
CREATE TABLE public.hr_employees (organization_id uuid,id uuid,user_id uuid,is_active boolean,manager_employee_id uuid);
CREATE TABLE public.project_projects (organization_id uuid,id uuid,archived_at timestamptz);
CREATE TABLE public.project_portfolios (organization_id uuid,id uuid,status text);
CREATE TABLE public.project_work_packages (organization_id uuid,id uuid,project_id uuid,status text);
CREATE TABLE public.external_organizations (organization_id uuid,id uuid,status text,roles text[]);
CREATE TABLE public.commercial_documents (organization_id uuid,id uuid,document_type text,status text);
CREATE TABLE p6one_delivery.order_versions (organization_id uuid,order_id uuid,status text,published_at timestamptz,lines jsonb,version int);
CREATE TABLE public.document_versions (organization_id uuid,id uuid,document_id uuid);
CREATE TABLE public.platform_document_catalog (organization_id uuid,id uuid);
CREATE TABLE p6one_billing_drafts.issued_references (organization_id uuid,reference text,draft_id uuid,document_type text);
CREATE TABLE p6one_billing_drafts.issued_snapshots (organization_id uuid,reference text,snapshot jsonb);

-- Baseline operator functions are loaded verbatim from recorded exact definitions.
CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.business_object_contracts()
 RETURNS TABLE(scope_key text, module_key text, permission_key text, object_type text, lifetime interval, recipient_roles text[])
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT c.scope_key,c.module_key,c.permission_key,c.object_type,c.lifetime,c.recipient_roles
 FROM (VALUES ('contract','commerce','READ','published_sales_order',interval '2 hours',
       ARRAY['external','manager','member','user']),
       ('client','commerce','READ','active_client',interval '2 hours',ARRAY['external','manager','member','user']),
       ('supplier','commerce','READ','active_supplier',interval '2 hours',ARRAY['external','manager','member','user']),
       ('portfolio','projects','READ','active_portfolio',interval '2 hours',ARRAY['external','manager','member','user']),
       ('lot','projects','READ','active_work_package',interval '2 hours',ARRAY['external','manager','member','user']),
       ('document','documents','EXPORT','private_ged_version',interval '2 hours',ARRAY['manager','member','user'])) c(scope_key,module_key,permission_key,object_type,lifetime,recipient_roles)
 JOIN public.canonical_scope_registry s USING (scope_key)
 JOIN public.canonical_module_registry m USING (module_key)
 JOIN public.canonical_permission_registry p USING (permission_key)
 WHERE s.resource_bound AND m.active
$function$;
CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.business_object_exists(p_tenant uuid, p_type text, p_object uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT CASE
 WHEN p_type IN ('project','active_project') THEN EXISTS (
  SELECT FROM public.project_projects p
  WHERE p.organization_id=p_tenant AND p.id=p_object
    AND (p_type='project' OR p.archived_at IS NULL)
 )
 WHEN p_type IN ('active_client','active_supplier') THEN EXISTS (
  SELECT FROM public.external_organizations party
  WHERE party.organization_id=p_tenant AND party.id=p_object AND party.status='ACTIVE'
    AND CASE p_type WHEN 'active_client' THEN 'client' ELSE 'supplier' END=ANY(party.roles)
 )
 WHEN p_type='active_portfolio' THEN EXISTS (
  SELECT FROM public.project_portfolios p WHERE p.organization_id=p_tenant AND p.id=p_object AND p.status='active'
 )
 WHEN p_type='active_work_package' THEN EXISTS (
  SELECT FROM public.project_work_packages w JOIN public.project_projects p
    ON p.id=w.project_id AND p.organization_id=w.organization_id AND p.archived_at IS NULL
  WHERE w.organization_id=p_tenant AND w.id=p_object AND w.status IN ('planned','active','on_hold','completed')
 )
 WHEN p_type='private_ged_version' THEN p6one_demo_ged.managed_version_path(p_tenant,NULL,p_object) IS NOT NULL
 WHEN p_type='active_manager_team' THEN EXISTS (
  SELECT FROM public.hr_employees m
  WHERE m.organization_id=p_tenant AND m.id=p_object AND m.is_active
    AND EXISTS (
      SELECT FROM public.hr_employees e
      WHERE e.organization_id=m.organization_id AND e.manager_employee_id=m.id
        AND e.id<>m.id AND e.is_active
    )
 )
 WHEN p_type='published_sales_order' THEN EXISTS (
  SELECT FROM public.commercial_documents d
  CROSS JOIN LATERAL (
   SELECT v.published_at,v.lines FROM p6one_delivery.order_versions v
   WHERE v.organization_id=d.organization_id AND v.order_id=d.id AND v.status='PUBLISHED'
   ORDER BY v.version DESC LIMIT 1
  ) published
  WHERE d.organization_id=p_tenant AND d.id=p_object AND d.document_type='order'
    AND d.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED') AND published.published_at IS NOT NULL
    AND CASE WHEN jsonb_typeof(published.lines)='array' THEN jsonb_array_length(published.lines) BETWEEN 1 AND 200 ELSE false END
 ) ELSE false END
$function$;
CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.business_object_offer_cap(p_tenant uuid, p_recipient uuid, p_scope text, p_scope_id uuid, p_exclude uuid DEFAULT NULL::uuid)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_contract record;
 v_actor uuid:=auth.uid();
 v_authority text;
 v_actor_end timestamptz;
 v_recipient_end timestamptz;
 v_independent_end timestamptz;
 v_next_window timestamptz;
 v_now timestamptz:=statement_timestamp();
BEGIN
 v_authority:=p6one_admin_access_delegation.require_admin(p_tenant);
 SELECT * INTO v_contract FROM p6one_admin_access_delegation.business_object_contracts() c WHERE c.scope_key=p_scope;
 IF NOT FOUND OR p_recipient IS NULL OR p_recipient=v_actor
    OR p6one_admin_access_delegation.business_object_exists(p_tenant,v_contract.object_type,p_scope_id) IS NOT TRUE
    OR EXISTS(SELECT FROM (VALUES ('READ'),('SHARE')) required(permission_key)
      WHERE public.p6one_authorize(p_tenant,v_contract.module_key,required.permission_key,'tenant',NULL) IS NOT TRUE
       OR public.p6one_authorize(p_tenant,v_contract.module_key,required.permission_key,p_scope,p_scope_id) IS NOT TRUE)
    OR p6one_admin_access_delegation.business_object_veto(p_tenant,v_contract.object_type,v_actor)
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 SELECT m.ends_at INTO v_actor_end FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_actor AND m.status='active'
   AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
   AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND CASE m.role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE m.role END=v_authority;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT m.ends_at INTO v_recipient_end FROM public.organization_members m
 JOIN public.organizations o ON o.id=m.organization_id
 WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND m.role=ANY(v_contract.recipient_roles)
   AND m.user_id IS DISTINCT FROM o.owner_user_id AND m.status='active'
   AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
   AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND NOT EXISTS(SELECT FROM public.platform_superadmins a WHERE a.user_id=p_recipient);
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 IF p6one_commercial.feature_entitled(p_tenant,'module.'||v_contract.module_key) IS NOT TRUE
    OR p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,v_contract.module_key)
    OR p6one_admin_access_delegation.business_object_veto(p_tenant,v_contract.object_type,p_recipient)
 THEN RETURN NULL; END IF;
 IF v_contract.object_type='private_ged_version' AND (
   public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','SHARE','tenant',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','READ','document',p_scope_id) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','SHARE','document',p_scope_id) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','EXPORT','document',p_scope_id) IS NOT TRUE
   OR NOT EXISTS (SELECT FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements pe
     ON pe.plan_version_id=s.plan_version_id AND pe.entitlement_key='module.documents' AND pe.enabled
     WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('active','trialing'))
   OR p6one_demo_ged.managed_version_veto(p_tenant,p_scope_id,v_actor)
   OR p6one_demo_ged.managed_version_veto(p_tenant,p_scope_id,p_recipient)
   OR NOT EXISTS (SELECT FROM public.organization_members m JOIN public.canonical_role_permissions rp
     ON rp.role_key=CASE WHEN m.role='user' THEN 'member' ELSE m.role END
     WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND rp.module_key='documents' AND rp.permission_key='READ')
 ) THEN RETURN NULL; END IF;
 IF public.is_platform_superadmin() IS NOT TRUE THEN
  SELECT min(proof.ends_at) INTO v_independent_end
  FROM (SELECT unnest(CASE WHEN v_contract.object_type='private_ged_version' THEN ARRAY['READ','SHARE','EXPORT']
                          ELSE ARRAY['READ','SHARE'] END)) required(permission_key)
  CROSS JOIN LATERAL (
   SELECT max(coalesce(g.ends_at,'infinity'::timestamptz)) ends_at
   FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=v_contract.module_key
    AND g.permission_key=required.permission_key AND g.scope_key=p_scope
    AND g.scope_id=p_scope_id AND g.effect='allow' AND g.revoked_at IS NULL
    AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
    AND NOT p6one_admin_access_delegation.provenance(p_tenant,g.id)
  ) proof HAVING count(proof.ends_at)=CASE WHEN v_contract.object_type='private_ged_version' THEN 3 ELSE 2 END;
  IF NOT FOUND THEN RETURN NULL; END IF;
 END IF;
 IF EXISTS (SELECT FROM public.canonical_access_grants g
  WHERE g.organization_id=p_tenant AND g.user_id IN (v_actor,p_recipient) AND g.module_key=v_contract.module_key
   AND g.effect='deny' AND g.revoked_at IS NULL AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
   AND (g.permission_key='READ' OR g.user_id=v_actor AND g.permission_key='SHARE')
   AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
      OR (g.scope_key=p_scope AND (g.scope_id IS NULL OR g.scope_id=p_scope_id))))
 THEN RETURN NULL; END IF;
 SELECT min(g.starts_at) INTO v_next_window FROM public.canonical_access_grants g
 WHERE g.organization_id=p_tenant AND g.module_key=v_contract.module_key AND g.revoked_at IS NULL
 AND g.id IS DISTINCT FROM p_exclude AND g.starts_at>v_now
 AND ((g.user_id=p_recipient AND g.effect='allow' AND g.permission_key=v_contract.permission_key
       AND g.scope_key=p_scope AND (g.scope_id IS NULL OR g.scope_id=p_scope_id))
  OR (g.user_id IN (v_actor,p_recipient) AND g.effect='deny'
      AND (g.permission_key='READ' OR g.user_id=v_actor AND g.permission_key='SHARE')
      AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
        OR (g.scope_key=p_scope AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)))));
 IF EXISTS(SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_tenant AND g.user_id=p_recipient
    AND g.module_key=v_contract.module_key AND g.permission_key=v_contract.permission_key
    AND g.scope_key=p_scope AND (g.scope_id IS NULL OR g.scope_id=p_scope_id) AND g.effect='allow'
    AND g.revoked_at IS NULL AND g.id IS DISTINCT FROM p_exclude AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now))
 THEN RETURN NULL; END IF;
 RETURN least(v_now+v_contract.lifetime,v_actor_end,v_recipient_end,v_independent_end,v_next_window,
   CASE WHEN v_contract.object_type='active_work_package' THEN least(
     p6one_admin_access_delegation.lot_parent_deny_start(p_tenant,p_scope_id,v_actor,ARRAY['READ','SHARE']),
     p6one_admin_access_delegation.lot_parent_deny_start(p_tenant,p_scope_id,p_recipient,ARRAY['READ'])
   ) END);
END
$function$;
CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.business_object_offer(p_tenant uuid, p_recipient uuid, p_scope text, p_scope_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE v_cap timestamptz; v_options jsonb:='[]'::jsonb;
BEGIN
 v_cap:=p6one_admin_access_delegation.business_object_offer_cap(p_tenant,p_recipient,p_scope,p_scope_id);
 IF v_cap>statement_timestamp() THEN
  SELECT jsonb_build_array(jsonb_build_object('module_key',c.module_key,'permission_key',c.permission_key,
    'scope_key',c.scope_key,'max_ends_at',v_cap)) INTO v_options
  FROM p6one_admin_access_delegation.business_object_contracts() c WHERE c.scope_key=p_scope;
 END IF;
 RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_recipient,'scope_key',p_scope,'scope_id',p_scope_id,
   'checked_at',statement_timestamp(),'options',v_options);
END
$function$;
CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.business_object_veto(p_tenant uuid, p_type text, p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT CASE WHEN p_type='private_ged_version' THEN p6one_demo_ged.managed_version_veto(p_tenant,NULL,p_user)
 WHEN p_type IN ('published_sales_order','active_client','active_supplier','active_portfolio','active_work_package') THEN EXISTS (
  SELECT FROM public.platform_access_grants g
  CROSS JOIN LATERAL (
   SELECT bool_or(lower(btrim(level)) IN ('view','edit','admin')) AS denies_view
   FROM jsonb_each(CASE WHEN jsonb_typeof(g.permission_matrix)='object'
     THEN g.permission_matrix ELSE '{}'::jsonb END) AS entry(key,value)
   CROSS JOIN LATERAL (VALUES (CASE WHEN jsonb_typeof(entry.value)='string' THEN entry.value #>> '{}'
     WHEN jsonb_typeof(entry.value->'level')='string' THEN entry.value->>'level' END)) AS matrix(level)
   WHERE lower(btrim(entry.key))=ANY(CASE p_type WHEN 'published_sales_order' THEN ARRAY['commandes']
     WHEN 'active_portfolio' THEN ARRAY['portefeuille projets']
     WHEN 'active_work_package' THEN ARRAY['planification','portefeuille projets']
     ELSE ARRAY['tiers','organisations & contacts','organizations & contacts'] END)
  ) matrix_veto
  WHERE g.organization_id=p_tenant
   AND (g.user_id=p_user OR CASE WHEN p_user=auth.uid() THEN g.employee_id=public.current_hr_employee_id(p_tenant)
     ELSE EXISTS(SELECT FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.user_id=p_user AND e.id=g.employee_id) END)
   AND lower(btrim(g.module_key))=CASE WHEN p_type IN ('active_portfolio','active_work_package') THEN 'projects' ELSE 'commerce' END AND lower(btrim(g.effect))='deny'
   AND lower(btrim(coalesce(nullif(g.status,''),'active'))) IN ('active','actif','enabled')
   AND g.suspended_at IS NULL AND g.archived_at IS NULL
   AND (g.starts_at IS NULL OR g.starts_at<=statement_timestamp()) AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
   AND (coalesce(cardinality(g.submodule_keys),0)=0 OR EXISTS (
     SELECT FROM unnest(g.submodule_keys) k WHERE lower(btrim(k))=ANY(CASE p_type WHEN 'published_sales_order' THEN ARRAY['commandes']
     WHEN 'active_portfolio' THEN ARRAY['portefeuille projets']
     WHEN 'active_work_package' THEN ARRAY['planification','portefeuille projets']
     ELSE ARRAY['tiers','organisations & contacts','organizations & contacts'] END)))
   AND (EXISTS (SELECT FROM unnest(g.action_keys) k WHERE lower(btrim(k)) IN ('view','read'))
     OR (coalesce(cardinality(g.action_keys),0)=0 AND coalesce(matrix_veto.denies_view,
       lower(btrim(g.access_level)) IN ('view','edit','admin'),false)))
 ) ELSE true END
$function$;
CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.lock_business_object(p_tenant uuid, p_type text, p_object uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
 CASE p_type
 WHEN 'active_portfolio' THEN
  PERFORM FROM public.project_portfolios p WHERE p.organization_id=p_tenant AND p.id=p_object AND p.status='active' FOR SHARE;
 WHEN 'active_work_package' THEN
  PERFORM FROM public.project_work_packages w JOIN public.project_projects p
    ON p.id=w.project_id AND p.organization_id=w.organization_id AND p.archived_at IS NULL
  WHERE w.organization_id=p_tenant AND w.id=p_object AND w.status IN ('planned','active','on_hold','completed')
  FOR SHARE OF w,p;
 WHEN 'private_ged_version' THEN
  PERFORM FROM public.document_versions v JOIN public.platform_document_catalog d
    ON d.id=v.document_id AND d.organization_id=v.organization_id
  WHERE v.organization_id=p_tenant AND v.id=p_object
    AND p6one_demo_ged.managed_version_path(p_tenant,d.id,v.id) IS NOT NULL
  FOR SHARE OF v,d;
 WHEN 'published_sales_order' THEN
  PERFORM FROM public.commercial_documents d WHERE d.id=p_object AND d.organization_id=p_tenant
    AND d.document_type='order' FOR SHARE;
 WHEN 'active_client','active_supplier' THEN
  PERFORM FROM public.external_organizations party WHERE party.id=p_object AND party.organization_id=p_tenant
    AND party.status='ACTIVE' AND CASE p_type WHEN 'active_client' THEN 'client' ELSE 'supplier' END=ANY(party.roles)
  FOR SHARE;
 ELSE
  RETURN false;
 END CASE;
 RETURN FOUND;
END
$function$;

ALTER TABLE public.organization_members ADD COLUMN created_at timestamptz NOT NULL DEFAULT statement_timestamp();
ALTER TABLE public.canonical_access_grants ADD COLUMN created_by uuid, ADD COLUMN reason text;
ALTER TABLE public.canonical_audit_events ADD COLUMN actor_user_id uuid, ADD COLUMN target_type text, ADD COLUMN metadata jsonb;
CREATE SCHEMA p6one_project_capacity_private;
CREATE FUNCTION p6one_project_capacity_private.project_absence_is_published(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.supported(text,text,text) RETURNS boolean LANGUAGE sql AS $$
 SELECT EXISTS (SELECT FROM p6one_admin_access_delegation.business_object_contracts() c
   WHERE (c.module_key,c.permission_key,c.scope_key)=($1,$2,$3))
$$;
CREATE FUNCTION p6one_admin_access_delegation.tenant_submodule_contracts()
RETURNS TABLE(scope_key text,founder_authority_scope text,lifetime interval,recipient_roles text[]) LANGUAGE sql AS
 $$ SELECT NULL::text,NULL::text,NULL::interval,NULL::text[] WHERE false $$;
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_contracts()
RETURNS TABLE(module_key text,permission_key text,scope_key text,organization_id uuid,project_id uuid,lifetime interval,legacy_submodule text)
LANGUAGE sql AS $$ SELECT NULL::text,NULL::text,NULL::text,NULL::uuid,NULL::uuid,NULL::interval,NULL::text WHERE false $$;
CREATE FUNCTION p6one_admin_access_delegation.project_consumer_scopes()
RETURNS TABLE(scope_key text,require_live_project boolean,requires_project_read boolean)
LANGUAGE sql AS $$ SELECT NULL::text,false,false WHERE false $$;
CREATE FUNCTION p6one_admin_access_delegation.suspension(uuid,uuid,timestamptz) RETURNS jsonb LANGUAGE sql AS $$ SELECT NULL::jsonb $$;
CREATE FUNCTION p6one_admin_access_delegation.invitation_project_submodule(uuid,uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_veto(uuid,uuid,text,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_membership(uuid,uuid,uuid,text,text,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION p6one_admin_access_delegation.governance_membership(uuid,uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION p6one_admin_access_delegation.tenant_submodule_membership(uuid,uuid,uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION p6one_admin_access_delegation.external_planning_source(uuid,uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION p6one_admin_access_delegation.approval_membership(uuid,uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION p6one_admin_access_delegation.staffing_project_read_expiry(uuid,uuid,uuid) RETURNS timestamptz LANGUAGE sql AS $$ SELECT NULL::timestamptz $$;
CREATE FUNCTION p6one_admin_access_delegation.staffing_independent_marker(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION p6one_admin_access_delegation.staffing_independent_source(uuid,uuid,uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION p6one_admin_access_delegation.staffing_independent_cap(uuid,uuid,uuid) RETURNS timestamptz LANGUAGE sql AS $$ SELECT NULL::timestamptz $$;
CREATE FUNCTION p6one_admin_access_delegation.project_read_expiry(uuid,uuid,uuid) RETURNS timestamptz LANGUAGE sql AS $$ SELECT NULL::timestamptz $$;
CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.provenance(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$
 SELECT EXISTS(SELECT FROM public.canonical_audit_events a WHERE a.organization_id=$1 AND a.target_id=$2 AND a.action_key='admin.access_delegation.create' AND a.result='success')
$$;
CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.operate(p_tenant uuid, p_action text, p_target uuid, p_reason text, p_module text, p_permission text, p_scope text, p_scope_id uuid, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_authority text;
 v_owner uuid;
 v_actor_member public.organization_members%ROWTYPE;
 v_recipient public.organization_members%ROWTYPE;
 v_user uuid;
 v_module text;
 v_permission text;
 v_scope text;
 v_authority_scope text;
 v_authority_id uuid;
 v_scope_id uuid;
 v_starts_at timestamptz;
 v_before jsonb;
 v_grant public.canonical_access_grants%ROWTYPE;
 v_after jsonb;
 v_required_read_end timestamptz;
 v_tenant_scope boolean;
 v_project_contract record;
 v_project_submodule boolean;
 v_tenant_contract record;
 v_business_contract record;
 v_business_scope boolean;
 v_business_end timestamptz;
 v_suspension jsonb;
 v_independent_staffing boolean:=false;
BEGIN
 IF p_tenant IS NULL OR p_target IS NULL OR p_action IS NULL OR p_action NOT IN ('create','extend','shorten','suspend','reactivate','revoke')
   OR char_length(btrim(p_reason)) NOT BETWEEN 8 AND 2000 OR p_reason IS NULL
   OR (p_starts_at IS NOT NULL AND NOT isfinite(p_starts_at))
   OR (p_ends_at IS NOT NULL AND NOT isfinite(p_ends_at))
   OR (p_action='create' AND (p_scope_id IS NULL
        OR p6one_admin_access_delegation.supported(p_module,p_permission,p_scope) IS NOT TRUE
        OR (p_starts_at IS NOT NULL AND p_starts_at<v_now)
        OR (p_ends_at IS NOT NULL AND p_ends_at<=coalesce(p_starts_at,v_now))))
   OR (p_action<>'create' AND (p_module IS NOT NULL OR p_permission IS NOT NULL OR p_scope IS NOT NULL
        OR p_scope_id IS NOT NULL OR p_starts_at IS NOT NULL))
   OR (p_action IN ('extend','shorten') AND (p_ends_at IS NULL OR p_ends_at<=v_now))
   OR (p_action IN ('suspend','reactivate','revoke') AND p_ends_at IS NOT NULL)
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;

 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 -- Share the tenant lock with membership lifecycle operations.
 SELECT owner_user_id INTO v_owner FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 v_authority := p6one_admin_access_delegation.require_admin(p_tenant);
 SELECT * INTO v_actor_member
 FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_actor
   AND CASE m.role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE m.role END=v_authority
   AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='create' THEN
   v_user := p_target;
   v_module := p_module;
   v_permission := p_permission;
   v_scope := p_scope;
   v_scope_id := p_scope_id;
   v_starts_at := coalesce(p_starts_at,v_now);
 ELSE
   SELECT * INTO v_grant FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.id=p_target AND g.revoked_at IS NULL
     AND g.effect='allow' AND p6one_admin_access_delegation.supported(g.module_key,g.permission_key,g.scope_key)
     AND g.scope_id IS NOT NULL
     AND p6one_admin_access_delegation.provenance(p_tenant,g.id)
   FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
   v_user := v_grant.user_id;
   v_module := v_grant.module_key;
   v_permission := v_grant.permission_key;
   v_scope := v_grant.scope_key;
   v_scope_id := v_grant.scope_id;
   v_starts_at := v_grant.starts_at;
   v_before := jsonb_build_object('starts_at',v_grant.starts_at,'ends_at',v_grant.ends_at,'revoked_at',v_grant.revoked_at);
 END IF;

 SELECT * INTO v_tenant_contract FROM p6one_admin_access_delegation.tenant_submodule_contracts() c WHERE c.scope_key=v_scope;
 v_tenant_scope:=FOUND;
 SELECT * INTO v_project_contract FROM p6one_admin_access_delegation.project_submodule_contracts() c
  WHERE c.module_key=v_module AND c.permission_key=v_permission AND c.scope_key=v_scope;
 v_project_submodule:=FOUND;
 SELECT * INTO v_business_contract FROM p6one_admin_access_delegation.business_object_contracts() c
  WHERE c.scope_key=v_scope AND c.module_key=v_module AND c.permission_key=v_permission;
 v_business_scope:=FOUND;
 v_authority_scope := CASE WHEN v_tenant_scope OR v_business_scope THEN v_scope ELSE 'project' END;
 v_authority_id := v_scope_id;
 IF v_tenant_scope AND public.is_platform_superadmin() IS TRUE THEN
   v_authority_scope := v_tenant_contract.founder_authority_scope;
   v_authority_id := NULL;
 END IF;
 IF v_tenant_scope AND v_scope_id IS DISTINCT FROM p_tenant THEN
   RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 IF v_user=v_actor OR v_user=v_owner OR EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=v_user)
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_recipient FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_user AND (
    m.role IN ('manager','member','user')
    OR (v_tenant_scope AND m.role='finance_director' AND v_scope='finance.overview')
    OR (m.role='external' AND ((v_module='projects' AND v_scope='projects.planning')
      OR v_tenant_scope OR (v_project_submodule AND v_scope='resources.staffing')))
    OR (v_business_scope AND (m.role=ANY(v_business_contract.recipient_roles) OR p_action IN ('suspend','revoke')))
   )
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action<>'create' THEN
   v_suspension:=p6one_admin_access_delegation.suspension(p_tenant,v_grant.id,v_grant.ends_at);
 END IF;
 IF (v_suspension IS NOT NULL AND p_action IN ('suspend','extend','shorten'))
   OR (p_action='suspend' AND (v_grant.starts_at>=v_now OR v_grant.ends_at<=v_now))
 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 IF p_action='reactivate' THEN
   IF v_suspension IS NULL OR (p6one_admin_invite_claim.module_excluded(p_tenant,v_user,v_module)
     AND NOT p6one_admin_access_delegation.invitation_project_submodule(p_tenant,v_user,v_module,v_permission,v_scope,v_scope_id))
     OR (NOT v_tenant_scope AND NOT v_business_scope AND NOT EXISTS (
       SELECT FROM public.project_projects p
       WHERE p.organization_id=p_tenant AND p.id=v_scope_id AND p.archived_at IS NULL
     )) OR NOT EXISTS (
     SELECT FROM public.canonical_audit_events a
     WHERE a.organization_id=p_tenant AND a.target_id=v_grant.id AND a.target_type='grant'
       AND a.action_key='admin.access_delegation.create' AND a.result='success'
       AND a.actor_user_id=v_grant.created_by AND a.metadata#>>'{after,user_id}'=v_user::text
       AND a.metadata->>'recipient_role_at_action'=v_recipient.role
       AND a.metadata->'recipient_membership_created_epoch'=to_jsonb(extract(epoch from v_recipient.created_at))
       AND a.metadata->'recipient_membership_started_epoch'=to_jsonb(extract(epoch from v_recipient.starts_at))
   ) THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
   p_ends_at:=(v_suspension->>'original_ends_at')::timestamptz;
   IF p_ends_at<=v_now THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 END IF;

 IF p_action='suspend' THEN
   UPDATE public.canonical_access_grants SET ends_at=v_now WHERE id=v_grant.id RETURNING * INTO STRICT v_grant;
 ELSIF p_action='revoke' THEN
   -- Managed provenance already binds the original grant and object to this tenant.
   -- Removal stays possible after a project, subscription or membership is suspended.
   UPDATE public.canonical_access_grants SET revoked_at=v_now WHERE id=v_grant.id RETURNING * INTO STRICT v_grant;
 ELSE
   IF v_business_scope THEN
     PERFORM FROM p6one_admin_access_delegation.lock_business_object(p_tenant,v_business_contract.object_type,v_scope_id) locked(result)
       WHERE locked.result IS TRUE;
     IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
     IF p_action IN ('extend','shorten','reactivate') AND NOT EXISTS (
       SELECT FROM public.canonical_audit_events a WHERE a.organization_id=p_tenant AND a.target_id=v_grant.id
        AND a.target_type='grant' AND a.action_key='admin.access_delegation.create' AND a.result='success'
        AND a.actor_user_id=v_grant.created_by AND a.metadata->>'recipient_role_at_action'=v_recipient.role
        AND a.metadata->'recipient_membership_created_epoch'=to_jsonb(extract(epoch from v_recipient.created_at))
        AND a.metadata->'recipient_membership_started_epoch'=to_jsonb(extract(epoch from v_recipient.starts_at))
        AND a.metadata#>>'{after,organization_id}'=p_tenant::text
        AND a.metadata#>>'{after,scope_id}'=v_scope_id::text AND a.metadata#>>'{after,user_id}'=v_user::text
     ) THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
     v_business_end:=p6one_admin_access_delegation.business_object_offer_cap(p_tenant,v_user,v_scope,v_scope_id,v_grant.id);
     IF p_ends_at IS NULL OR v_business_end IS NULL OR p_ends_at>v_business_end
     THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
   END IF;
   IF (v_project_submodule AND (
         (v_project_contract.organization_id IS NOT NULL AND p_tenant<>v_project_contract.organization_id)
         OR (v_project_contract.project_id IS NOT NULL AND v_scope_id<>v_project_contract.project_id)
         OR p_ends_at IS NULL OR p_ends_at>v_now+v_project_contract.lifetime
         OR (p6one_admin_invite_claim.module_excluded(p_tenant,v_user,v_module)
           AND NOT p6one_admin_access_delegation.invitation_project_submodule(p_tenant,v_user,v_module,v_permission,v_scope,v_scope_id))
         OR p6one_admin_access_delegation.project_submodule_veto(p_tenant,v_scope_id,v_scope,v_user)
         OR (v_scope='resources.absences' AND NOT p6one_project_capacity_private.project_absence_is_published(p_tenant,v_scope_id))
         OR (p_action IN ('extend','shorten','reactivate') AND NOT
           p6one_admin_access_delegation.project_submodule_membership(p_tenant,v_grant.id,v_user,v_module,v_scope,v_scope_id))))
     OR (p_action IN ('extend','shorten','reactivate') AND v_scope='projects.governance'
         AND NOT p6one_admin_access_delegation.governance_membership(p_tenant,v_grant.id,v_user))
     OR (p_action IN ('extend','shorten','reactivate') AND v_tenant_scope
         AND NOT p6one_admin_access_delegation.tenant_submodule_membership(p_tenant,v_grant.id,v_user,v_scope))
     OR (p_action IN ('extend','shorten','reactivate') AND NOT v_tenant_scope AND NOT v_business_scope
         AND NOT v_project_submodule AND v_recipient.role='external'
         AND NOT p6one_admin_access_delegation.external_planning_source(p_tenant,v_grant.id,v_user))
     OR (p_action IN ('extend','shorten','reactivate') AND v_permission='APPROVE'
         AND NOT p6one_admin_access_delegation.approval_membership(p_tenant,v_grant.id,v_user))
     OR p6one_admin_access_delegation.supported(v_module,v_permission,v_scope) IS NOT TRUE
     OR (NOT v_tenant_scope AND NOT v_business_scope AND p6one_admin_access_delegation.business_object_exists(
          p_tenant,
          CASE WHEN v_permission<>'APPROVE' AND NOT EXISTS (
            SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.require_live_project
          ) THEN 'project' ELSE 'active_project' END,
          v_scope_id) IS NOT TRUE)
     OR (v_tenant_scope AND (p_ends_at IS NULL OR p_ends_at>v_now+v_tenant_contract.lifetime OR NOT (v_recipient.role=ANY(v_tenant_contract.recipient_roles))
       OR p6one_admin_invite_claim.module_excluded(p_tenant,v_user,v_module)))
     OR v_recipient.status IS DISTINCT FROM 'active' OR v_recipient.suspended_at IS NOT NULL OR v_recipient.revoked_at IS NOT NULL
     OR v_recipient.starts_at IS NULL OR v_recipient.starts_at>v_now
     OR (v_recipient.ends_at IS NOT NULL AND (p_ends_at IS NULL OR p_ends_at>v_recipient.ends_at))
     OR (v_actor_member.ends_at IS NOT NULL AND (p_ends_at IS NULL OR p_ends_at>v_actor_member.ends_at))
   THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
   IF public.p6one_authorize(p_tenant,v_module,'READ','tenant',NULL) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,'SHARE','tenant',NULL) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,'READ',v_authority_scope,v_authority_id) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,'SHARE',v_authority_scope,v_authority_id) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,v_permission,v_authority_scope,v_authority_id) IS NOT TRUE
     OR (NOT v_tenant_scope AND NOT v_project_submodule AND NOT v_business_scope AND NOT EXISTS (SELECT FROM public.canonical_role_permissions rp
       WHERE rp.role_key=CASE WHEN v_recipient.role='user' THEN 'member' ELSE v_recipient.role END
         AND rp.module_key=v_module AND rp.permission_key=v_permission))
     OR NOT EXISTS (
       SELECT FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements pe
         ON pe.plan_version_id=s.plan_version_id AND pe.entitlement_key='module.'||v_module AND pe.enabled
       WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('active','trialing')
     )
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF v_scope='resources.staffing' AND v_module='resources' AND v_permission='READ' AND v_recipient.role='external' THEN
     v_independent_staffing:=CASE WHEN p_action='create' THEN
       p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,v_user,v_scope_id) IS NULL
     ELSE p6one_admin_access_delegation.staffing_independent_marker(p_tenant,v_grant.id) END;
     IF v_independent_staffing AND p_action<>'create'
       AND (v_grant.created_by<>v_actor OR NOT p6one_admin_access_delegation.staffing_independent_source(p_tenant,v_grant.id,v_user,v_scope_id))
     THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
   END IF;
   IF EXISTS (SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.requires_project_read) THEN
     v_required_read_end:=CASE WHEN v_independent_staffing
       THEN p6one_admin_access_delegation.staffing_independent_cap(p_tenant,v_user,v_scope_id)
       WHEN v_scope='resources.staffing' THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,v_user,v_scope_id)
       ELSE p6one_admin_access_delegation.project_read_expiry(p_tenant,v_user,v_scope_id) END;
     IF v_required_read_end IS NULL OR (isfinite(v_required_read_end) AND (p_ends_at IS NULL OR p_ends_at>v_required_read_end))
     THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   END IF;
   -- An ordinary admin must hold each permission independently for the whole window.
   -- This prevents a delegation chain and extension beyond a time-limited source.
   IF public.is_platform_superadmin() IS NOT TRUE AND EXISTS (
     SELECT FROM (SELECT DISTINCT unnest(ARRAY['READ','SHARE',v_permission]) AS permission_key) required
     WHERE NOT EXISTS (
       SELECT FROM public.canonical_access_grants g
       WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=v_module
         AND g.permission_key=required.permission_key AND g.scope_key=v_authority_scope
         AND (g.scope_id IS NULL OR g.scope_id=v_scope_id) AND g.effect='allow'
         AND g.revoked_at IS NULL AND g.starts_at<=v_now
         AND (g.ends_at IS NULL OR (p_ends_at IS NOT NULL AND g.ends_at>=p_ends_at))
         AND NOT p6one_admin_access_delegation.provenance(p_tenant,g.id)
     )
   ) THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF (p_action='extend' AND (v_grant.ends_at IS NULL OR v_grant.ends_at<=v_now OR p_ends_at<=v_grant.ends_at))
     OR (p_action='shorten' AND (v_grant.starts_at>v_now OR (v_grant.ends_at IS NOT NULL AND p_ends_at>=v_grant.ends_at)))
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   IF EXISTS (
     SELECT FROM public.canonical_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id IN (v_user,v_actor) AND g.module_key=v_module
       AND ((g.effect='deny' AND (g.permission_key IN ('READ',v_permission)
              OR (g.user_id=v_actor AND g.permission_key='SHARE')))
            OR (g.effect='allow' AND g.permission_key=v_permission))
       AND g.revoked_at IS NULL AND g.id IS DISTINCT FROM v_grant.id
       AND (g.ends_at IS NULL OR g.ends_at>greatest(v_starts_at,v_now))
       AND (p_ends_at IS NULL OR g.starts_at<p_ends_at)
       AND (
         (g.effect='deny' AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
           OR ((g.scope_key IN ('project',v_scope) OR (v_tenant_scope AND g.scope_key=v_tenant_contract.founder_authority_scope))
               AND (g.scope_id IS NULL OR g.scope_id=v_scope_id))))
         OR (g.effect='allow' AND g.user_id=v_user AND g.scope_key=v_scope AND (g.scope_id IS NULL OR g.scope_id=v_scope_id))
       )
   ) THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;

   IF p_action='create' THEN
     INSERT INTO public.canonical_access_grants
       (organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at,created_by,reason)
     VALUES (p_tenant,v_user,v_module,v_permission,v_scope,v_scope_id,'allow',v_starts_at,p_ends_at,v_actor,btrim(p_reason))
     RETURNING * INTO STRICT v_grant;
   ELSE
     UPDATE public.canonical_access_grants SET ends_at=p_ends_at WHERE id=v_grant.id RETURNING * INTO STRICT v_grant;
   END IF;
 END IF;

 v_after := jsonb_build_object('id',v_grant.id,'organization_id',p_tenant,'user_id',v_grant.user_id,
   'module_key',v_grant.module_key,'permission_key',v_grant.permission_key,'scope_key',v_grant.scope_key,
   'scope_id',v_grant.scope_id,'starts_at',v_grant.starts_at,'ends_at',v_grant.ends_at,'revoked_at',v_grant.revoked_at);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES (v_actor,p_tenant,'admin.access_delegation.'||p_action,'grant',v_grant.id,'success',
   jsonb_build_object('authority_source',v_authority,'reason',btrim(p_reason),'before',v_before,'after',v_after,
     'recipient_role_at_action',v_recipient.role,'recipient_membership_created_epoch',extract(epoch from v_recipient.created_at),
     'recipient_membership_started_epoch',extract(epoch from v_recipient.starts_at))
   || CASE WHEN v_independent_staffing AND p_action='create' THEN jsonb_build_object(
     'independent_external_staffing',true,'staffing_issuer_role',v_actor_member.role,
     'staffing_issuer_created_epoch',extract(epoch from v_actor_member.created_at),
     'staffing_issuer_started_epoch',extract(epoch from v_actor_member.starts_at),
     'staffing_issuer_platform',public.is_platform_superadmin()) ELSE '{}'::jsonb END);
 RETURN v_after||jsonb_build_object('suspension',CASE WHEN p_action='suspend'
   THEN jsonb_build_object('suspended_at',v_now,'original_ends_at',v_before->'ends_at') END);
END
$function$;

\ir finance-billing-bl-evidence-object-grant.sql

CREATE FUNCTION pg_temp.assert_eq(checked boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF checked IS NOT TRUE THEN RAISE EXCEPTION '%',label; END IF; END
$$;
\set tenant '20000000-0000-4000-8000-000000000001'
\set outside '20000000-0000-4000-8000-000000000002'
\set actor '30000000-0000-4000-8000-000000000001'
\set recipient '30000000-0000-4000-8000-000000000002'
\set bl '40000000-0000-4000-8000-000000000001'
\set bdf '40000000-0000-4000-8000-000000000002'
\set ged '40000000-0000-4000-8000-000000000003'
\set autonomous '40000000-0000-4000-8000-000000000004'
\set plan '40000000-0000-4000-8000-000000000005'
INSERT INTO public.canonical_scope_registry VALUES ('document',true);
INSERT INTO public.canonical_module_registry VALUES ('finance',true),('documents',true);
INSERT INTO public.canonical_permission_registry VALUES ('READ'),('EXPORT');
INSERT INTO public.organizations VALUES (:'tenant',:'actor');
INSERT INTO public.organization_members(organization_id,user_id,role,ends_at) VALUES
 (:'tenant',:'actor','owner',NULL),(:'tenant',:'recipient','manager',statement_timestamp()+interval '20 minutes');
INSERT INTO public.canonical_role_permissions VALUES ('manager','documents','APPROVE'),('manager','documents','READ');
INSERT INTO public.platform_subscriptions VALUES (:'tenant',:'plan',true,'active');
INSERT INTO public.canonical_plan_entitlements VALUES (:'plan','module.documents',true),(:'plan','module.finance',true);
INSERT INTO p6one_billing_drafts.issued_references VALUES
 (:'tenant','BL-2026-001',:'bl','bl'),(:'tenant','BFA-2026-001',:'bdf','bdf'),(:'tenant','BL-2026-002',:'autonomous','bl');
INSERT INTO p6one_billing_drafts.issued_snapshots VALUES
 (:'tenant','BL-2026-001','{"lines":[{"projectId":"40000000-0000-4000-8000-000000000006"}]}'),
 (:'tenant','BFA-2026-001','{"lines":[{"projectId":"40000000-0000-4000-8000-000000000006"}]}'),
 (:'tenant','BL-2026-002','{"lines":[{}]}');
SELECT set_config('fixture.ged',:'ged',false);
SET fixture.aal='aal2';
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.business_object_offer(:'tenant',:'recipient','document',:'bl')->'options'
 @> '[{"scope_key":"document","permission_key":"READ","module_key":"finance"}]','exact BL Finance offer');
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.business_object_offer(:'tenant',:'recipient','document',:'ged')->'options'
 @> '[{"scope_key":"document","permission_key":"EXPORT","module_key":"documents"}]','existing GED offer still intact');
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.business_object_offer_cap(:'tenant',:'recipient','document',:'bl')
 < statement_timestamp()+interval '21 minutes','active recipient membership caps the expiry');
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.lock_business_object(:'tenant','issued_billing_bl',:'bl'),'exact lock');
SELECT pg_temp.assert_eq(NOT p6one_admin_access_delegation.business_object_exists(:'tenant','issued_billing_bl',:'bdf'),'BdF outside contract');
SELECT pg_temp.assert_eq(NOT p6one_admin_access_delegation.business_object_exists(:'tenant','issued_billing_bl',:'autonomous'),'BL without assigned project outside review grant');
SELECT pg_temp.assert_eq(NOT p6one_admin_access_delegation.lock_business_object(:'outside','issued_billing_bl',:'bl'),'foreign lock refused');
SET fixture.aal='aal1';
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.business_object_offer(:'tenant',:'recipient','document',:'bl')->'options'='[]','AAL1 denied');
SET fixture.aal='aal2';
SET fixture.licence='no';
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.business_object_offer(:'tenant',:'recipient','document',:'bl')->'options'='[]','unlicensed recipient denied');
SET fixture.licence='yes';
SET fixture.bl='denied';
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.business_object_offer(:'tenant',:'recipient','document',:'bl')->'options'='[]','operator lacking exact BL or predecessor rights denied');
SET fixture.bl='allowed';
DELETE FROM public.canonical_role_permissions WHERE permission_key='APPROVE';
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.business_object_offer(:'tenant',:'recipient','document',:'bl')->'options'='[]','recipient without GED APPROVE denied');
INSERT INTO public.canonical_role_permissions VALUES ('manager','documents','APPROVE');

SELECT set_config('fixture.ged',:'bl',false);
DO $collision$
BEGIN
 BEGIN
  PERFORM p6one_admin_access_delegation.business_object_offer('20000000-0000-4000-8000-000000000001',
   '30000000-0000-4000-8000-000000000002','document','40000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'Ambiguous UUID offered authorization';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$collision$;
SELECT set_config('fixture.ged',:'ged',false);
INSERT INTO public.platform_access_grants(organization_id,user_id,module_key,effect,status,submodule_keys,action_keys)
 VALUES (:'tenant',:'recipient','finance','deny','active',ARRAY[E'\tFinance.Billing '],ARRAY['view']);
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.business_object_offer(:'tenant',:'recipient','document',:'bl')->'options'='[]','explicit billing veto');
DELETE FROM public.platform_access_grants;

SELECT p6one_admin_access_delegation.operate(:'tenant','create',:'recipient','Temporary exact BL review','finance','READ','document',:'bl',
 NULL,statement_timestamp()+interval '10 minutes')->>'id' AS grant_id \gset
SELECT pg_temp.assert_eq(EXISTS(SELECT FROM public.canonical_access_grants g WHERE g.id=:'grant_id'
 AND g.organization_id=:'tenant' AND g.user_id=:'recipient' AND g.scope_id=:'bl' AND g.scope_key='document'
 AND g.module_key='finance' AND g.permission_key='READ' AND g.ends_at IS NOT NULL),'operator persisted only exact Finance READ');
SELECT pg_temp.assert_eq(EXISTS(SELECT FROM public.canonical_audit_events a WHERE a.target_id=:'grant_id'
 AND a.action_key='admin.access_delegation.create' AND a.metadata#>>'{after,scope_id}'=:'bl'),'create uses existing scoped audit');
\set ON_ERROR_STOP off
\ir finance-billing-bl-evidence-object-grant-rollback.sql
\set ON_ERROR_STOP on
SELECT pg_temp.assert_eq(EXISTS(SELECT FROM p6one_admin_access_delegation.business_object_contracts() WHERE object_type='issued_billing_bl'),
 'unsafe rollback refused while a managed grant remains active');
SELECT p6one_admin_access_delegation.operate(:'tenant','revoke',:'grant_id','Revoke only the verified BL review',NULL,NULL,NULL,NULL,NULL,NULL);
SELECT pg_temp.assert_eq(EXISTS(SELECT FROM public.canonical_access_grants g WHERE g.id=:'grant_id' AND g.revoked_at IS NOT NULL)
 AND EXISTS(SELECT FROM public.canonical_audit_events a WHERE a.target_id=:'grant_id'
  AND a.action_key='admin.access_delegation.revoke'),'exact grant revoked and audited');

\ir finance-billing-bl-evidence-object-grant-rollback.sql
SELECT pg_temp.assert_eq(NOT EXISTS(SELECT FROM p6one_admin_access_delegation.business_object_contracts() WHERE object_type='issued_billing_bl'),'rollback removes only BL contract');
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.business_object_offer(:'tenant',:'recipient','document',:'ged')->'options'
 @> '[{"scope_key":"document","permission_key":"EXPORT","module_key":"documents"}]','GED offer after rollback');
SELECT 'BL_EVIDENCE_CANONICAL_OPERATOR_PASS';
