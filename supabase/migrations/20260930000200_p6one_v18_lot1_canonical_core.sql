BEGIN;

-- P6ONE SaaS V18 / LOT 1: canonical core, IAM, entitlements and tenant seed.
-- This migration deliberately builds on the verified LOT 0 reset and never
-- replays the excluded 20260920/20260925 migration candidates.

DO $lot1_preflight$
DECLARE
  v_founders integer;
  v_orgs integer;
BEGIN
  IF current_setting('server_version_num')::integer < 170000
     OR current_setting('server_version_num')::integer >= 180000 THEN
    RAISE EXCEPTION 'P6ONE_V18_LOT1_REQUIRES_POSTGRESQL_17';
  END IF;
  SELECT count(*) INTO v_founders FROM public.platform_superadmins WHERE status='active';
  SELECT count(*) INTO v_orgs FROM public.organizations;
  IF v_founders <> 1 OR v_orgs <> 0 THEN
    RAISE EXCEPTION 'P6ONE_V18_LOT1_BASELINE_MISMATCH founders=% organizations=%', v_founders, v_orgs;
  END IF;
END
$lot1_preflight$;

CREATE TABLE public.canonical_status_registry (
  status_key text PRIMARY KEY CHECK (status_key = upper(status_key)),
  fr_label text NOT NULL,
  en_label text NOT NULL,
  color_token text NOT NULL,
  semantic_group text NOT NULL,
  terminal boolean NOT NULL DEFAULT false
);

CREATE TABLE public.canonical_permission_registry (
  permission_key text PRIMARY KEY CHECK (permission_key IN ('READ','WRITE','VALIDATE','APPROVE','SHARE','ADMIN')),
  fr_label text NOT NULL,
  description text NOT NULL
);

CREATE TABLE public.canonical_scope_registry (
  scope_key text PRIMARY KEY,
  fr_label text NOT NULL,
  resource_bound boolean NOT NULL DEFAULT true
);

CREATE TABLE public.canonical_module_registry (
  module_key text PRIMARY KEY,
  fr_label text NOT NULL,
  navigation_order integer NOT NULL,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE public.canonical_role_registry (
  role_key text PRIMARY KEY,
  fr_label text NOT NULL,
  platform_role boolean NOT NULL DEFAULT false,
  rank integer NOT NULL,
  CHECK (role_key IN ('platform_founder','tenant_owner','tenant_admin','manager','member','external'))
);

CREATE TABLE public.canonical_role_permissions (
  role_key text NOT NULL REFERENCES public.canonical_role_registry(role_key) ON DELETE CASCADE,
  module_key text NOT NULL REFERENCES public.canonical_module_registry(module_key) ON DELETE CASCADE,
  permission_key text NOT NULL REFERENCES public.canonical_permission_registry(permission_key) ON DELETE CASCADE,
  PRIMARY KEY (role_key,module_key,permission_key)
);

CREATE TABLE public.canonical_entitlement_registry (
  entitlement_key text PRIMARY KEY,
  fr_label text NOT NULL,
  module_key text REFERENCES public.canonical_module_registry(module_key),
  description text NOT NULL
);

CREATE TABLE public.canonical_plan_entitlements (
  plan_version_id uuid NOT NULL REFERENCES public.platform_plan_versions(id) ON DELETE CASCADE,
  entitlement_key text NOT NULL REFERENCES public.canonical_entitlement_registry(entitlement_key) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  quota jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(quota)='object'),
  PRIMARY KEY (plan_version_id,entitlement_key)
);

CREATE TABLE public.canonical_access_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  module_key text NOT NULL REFERENCES public.canonical_module_registry(module_key),
  permission_key text NOT NULL REFERENCES public.canonical_permission_registry(permission_key),
  scope_key text NOT NULL REFERENCES public.canonical_scope_registry(scope_key),
  scope_id uuid,
  effect text NOT NULL CHECK (effect IN ('allow','deny')),
  starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  ends_at timestamptz,
  reason text NOT NULL CHECK (length(btrim(reason)) >= 8),
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  revoked_at timestamptz,
  CHECK (ends_at IS NULL OR ends_at > starts_at)
);

CREATE TABLE public.canonical_audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  action_key text NOT NULL,
  target_type text NOT NULL,
  target_id uuid,
  result text NOT NULL CHECK (result IN ('allow','deny','success','failure')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata)='object'),
  occurred_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

CREATE OR REPLACE FUNCTION public.prevent_canonical_audit_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
  RAISE EXCEPTION 'P6ONE_AUDIT_IMMUTABLE' USING ERRCODE='42501';
END $$;
CREATE TRIGGER canonical_audit_immutable
  BEFORE UPDATE OR DELETE ON public.canonical_audit_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_canonical_audit_mutation();

-- Canonical Commerce sources missing from the legacy schema.
CREATE TABLE public.external_organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  legal_name text NOT NULL,
  trade_name text,
  roles text[] NOT NULL DEFAULT '{}'::text[],
  registration_identifier text,
  vat_number text,
  email text,
  phone text,
  address jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'ACTIVE' REFERENCES public.canonical_status_registry(status_key),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (organization_id,legal_name),
  CHECK (roles <@ ARRAY['prospect','client','supplier','partner','subcontractor','provider']::text[])
);

CREATE TABLE public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  external_organization_id uuid NOT NULL REFERENCES public.external_organizations(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  job_title text,
  email text,
  phone text,
  status text NOT NULL DEFAULT 'ACTIVE' REFERENCES public.canonical_status_registry(status_key),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

CREATE TABLE public.commercial_opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  third_party_id uuid NOT NULL REFERENCES public.external_organizations(id) ON DELETE RESTRICT,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  code text NOT NULL,
  title text NOT NULL,
  stage text NOT NULL,
  probability_percent integer NOT NULL CHECK (probability_percent BETWEEN 0 AND 100),
  estimated_revenue numeric(14,2) NOT NULL DEFAULT 0,
  target_date date,
  status text NOT NULL DEFAULT 'ACTIVE' REFERENCES public.canonical_status_registry(status_key),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (organization_id,code)
);

CREATE TABLE public.commercial_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  third_party_id uuid NOT NULL REFERENCES public.external_organizations(id) ON DELETE RESTRICT,
  opportunity_id uuid REFERENCES public.commercial_opportunities(id) ON DELETE SET NULL,
  document_type text NOT NULL CHECK (document_type IN ('quote','order','contract')),
  reference text NOT NULL,
  title text NOT NULL,
  amount numeric(14,2) NOT NULL DEFAULT 0,
  issued_on date NOT NULL,
  valid_until date,
  status text NOT NULL DEFAULT 'ACTIVE' REFERENCES public.canonical_status_registry(status_key),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (organization_id,document_type,reference)
);

CREATE TABLE public.document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.platform_document_catalog(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number >= 1),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  classification text NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE' REFERENCES public.canonical_status_registry(status_key),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (document_id,version_number)
);

CREATE INDEX canonical_access_grants_active_lookup_idx
  ON public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id)
  WHERE revoked_at IS NULL;
CREATE INDEX canonical_audit_events_tenant_time_idx ON public.canonical_audit_events(organization_id,occurred_at DESC);
CREATE INDEX external_organizations_tenant_idx ON public.external_organizations(organization_id);
CREATE INDEX contacts_tenant_third_party_idx ON public.contacts(organization_id,external_organization_id);
CREATE INDEX commercial_opportunities_tenant_third_party_idx ON public.commercial_opportunities(organization_id,third_party_id);
CREATE INDEX commercial_documents_tenant_opportunity_idx ON public.commercial_documents(organization_id,opportunity_id);
CREATE INDEX document_versions_tenant_document_idx ON public.document_versions(organization_id,document_id);

INSERT INTO public.canonical_status_registry(status_key,fr_label,en_label,color_token,semantic_group,terminal) VALUES
 ('ACTIVE','Actif','Active','success','positive',false),
 ('PENDING','En attente','Pending','warning','pending',false),
 ('SUSPENDED','Suspendu','Suspended','danger','blocked',false),
 ('REVOKED','Révoqué','Revoked','neutral','terminal',true),
 ('ARCHIVED','Archivé','Archived','neutral','terminal',true),
 ('CONFLICT','Conflit','Conflict','danger','blocked',false),
 ('INVITED','Invité','Invited','info','pending',false);

INSERT INTO public.canonical_permission_registry VALUES
 ('READ','Lire','Consulter une ressource autorisée.'),
 ('WRITE','Modifier','Créer ou modifier une ressource autorisée.'),
 ('VALIDATE','Valider','Valider une étape métier.'),
 ('APPROVE','Approuver','Engager une décision formelle.'),
 ('SHARE','Partager','Partager une ressource autorisée.'),
 ('ADMIN','Administrer','Administrer le périmètre explicitement autorisé.');

INSERT INTO public.canonical_scope_registry VALUES
 ('tenant','Organisation',false),('project','Projet',true),('lot','Lot',true),
 ('client','Client',true),('supplier','Fournisseur',true),('contract','Contrat',true),
 ('opportunity','Opportunité',true),('risk','Risque',true),('audit','Audit',true),
 ('action','Action',true),('deliverable','Livrable',true),('document','Document',true),
 ('planning','Planning',true),('budget','Budget',true),('cost','Coût',true),('reporting','Reporting',true);

INSERT INTO public.canonical_module_registry VALUES
 ('admin','Administration',10,true),('profile','Profil',20,true),('commerce','Commerce',30,true),
 ('projects','Projets',40,true),('resources','Ressources',50,true),('quality','Qualité',60,true),
 ('finance','Finance',70,true),('documents','Documents',80,true),('pilotage','Pilotage',90,true),
 ('subscriptions','Abonnements',100,true),('security','Sécurité',110,true),
 ('audit','Audit',120,true),('privacy','Vie privée',130,true);

INSERT INTO public.canonical_role_registry VALUES
 ('platform_founder','Platform Founder / Superadmin',true,100),
 ('tenant_owner','Propriétaire organisation',false,90),
 ('tenant_admin','Administrateur organisation',false,80),
 ('manager','Manager',false,60),('member','Membre',false,40),('external','Externe',false,20);

INSERT INTO public.canonical_entitlement_registry(entitlement_key,fr_label,module_key,description)
SELECT 'module.'||module_key,fr_label,module_key,'Accès au module '||fr_label||'.'
FROM public.canonical_module_registry;
INSERT INTO public.canonical_entitlement_registry VALUES
 ('feature.collaboration','Collaboration',NULL,'Collaboration multi-utilisateurs.'),
 ('feature.multi_project','Multi-projets',NULL,'Pilotage de plusieurs projets.'),
 ('feature.advanced_reporting','Reporting avancé',NULL,'Indicateurs et rapports avancés.'),
 ('feature.team_management','Gestion des équipes',NULL,'Administration des équipes.'),
 ('feature.advanced_permissions','Permissions avancées',NULL,'Rôles, scopes et grants avancés.'),
 ('feature.cross_workflows','Workflows transversaux',NULL,'Workflows partagés entre modules.'),
 ('feature.governance','Gouvernance',NULL,'Gouvernance renforcée.'),
 ('feature.executive_pilotage','Pilotage exécutif',NULL,'Pilotage consolidé de direction.'),
 ('feature.integrations','Intégrations',NULL,'Intégrations spécifiques Enterprise.');

-- Canonical role permissions. Entitlements are evaluated separately.
INSERT INTO public.canonical_role_permissions
SELECT r.role_key,m.module_key,p.permission_key
FROM public.canonical_role_registry r
CROSS JOIN public.canonical_module_registry m
CROSS JOIN public.canonical_permission_registry p
WHERE r.role_key IN ('platform_founder','tenant_owner');
INSERT INTO public.canonical_role_permissions
SELECT 'tenant_admin',m.module_key,p.permission_key
FROM public.canonical_module_registry m CROSS JOIN public.canonical_permission_registry p
WHERE p.permission_key IN ('READ','WRITE','VALIDATE','SHARE','ADMIN');
INSERT INTO public.canonical_role_permissions
SELECT 'manager',m.module_key,p.permission_key
FROM public.canonical_module_registry m CROSS JOIN public.canonical_permission_registry p
WHERE m.module_key NOT IN ('admin','security','privacy','subscriptions')
  AND p.permission_key IN ('READ','WRITE','VALIDATE','APPROVE','SHARE');
INSERT INTO public.canonical_role_permissions
SELECT 'member',m.module_key,p.permission_key
FROM public.canonical_module_registry m CROSS JOIN public.canonical_permission_registry p
WHERE m.module_key IN ('profile','commerce','projects','resources','quality','finance','documents','pilotage')
  AND p.permission_key IN ('READ','WRITE');
INSERT INTO public.canonical_role_permissions
SELECT 'external',m.module_key,'READ'
FROM public.canonical_module_registry m WHERE m.module_key IN ('profile','projects','documents');

-- Founder-global access is server-trusted and never email-based.
CREATE OR REPLACE FUNCTION public.current_organization_role(target_organization_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public SET row_security=off AS $$
  SELECT CASE
    WHEN public.is_platform_superadmin() THEN 'platform_founder'
    ELSE (
      SELECT CASE lower(btrim(m.role))
        WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin'
        WHEN 'manager' THEN 'manager' WHEN 'member' THEN 'member'
        WHEN 'user' THEN 'member' WHEN 'external' THEN 'external' ELSE NULL END
      FROM public.organization_members m
      WHERE m.organization_id=target_organization_id AND m.user_id=auth.uid()
        AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
        AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
      LIMIT 1)
  END
$$;

CREATE OR REPLACE FUNCTION public.is_organization_member(target_organization_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public SET row_security=off AS $$
  SELECT target_organization_id IS NOT NULL
    AND public.current_organization_role(target_organization_id) IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION public.has_organization_role(target_organization_id uuid,allowed_roles text[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public SET row_security=off AS $$
  SELECT public.is_platform_superadmin() OR COALESCE(
    public.current_organization_role(target_organization_id)=ANY(
      ARRAY(SELECT CASE lower(btrim(r))
        WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin'
        WHEN 'user' THEN 'member' ELSE lower(btrim(r)) END FROM unnest(COALESCE(allowed_roles,'{}'::text[])) r)),false)
$$;

CREATE OR REPLACE FUNCTION public.p6one_authorization_decision(
  p_organization_id uuid,p_module_key text,p_permission_key text,
  p_scope_key text DEFAULT 'tenant',p_scope_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public SET row_security=off AS $$
DECLARE
  v_user uuid:=auth.uid(); v_role text; v_plan_version uuid; v_has_grant boolean; v_has_deny boolean;
BEGIN
  IF v_user IS NULL THEN RETURN jsonb_build_object('allowed',false,'code','FORBIDDEN','source','identity'); END IF;
  IF public.is_platform_superadmin() THEN
    RETURN jsonb_build_object('allowed',true,'code','ALLOW','source','platform_founder');
  END IF;
  v_role:=public.current_organization_role(p_organization_id);
  IF v_role IS NULL THEN RETURN jsonb_build_object('allowed',false,'code','TENANT_DENIED','source','tenant_boundary'); END IF;
  SELECT s.plan_version_id INTO v_plan_version FROM public.platform_subscriptions s
    WHERE s.organization_id=p_organization_id AND s.is_current AND s.status IN ('trialing','active') LIMIT 1;
  IF v_plan_version IS NULL OR NOT EXISTS(
    SELECT 1 FROM public.canonical_plan_entitlements e
    WHERE e.plan_version_id=v_plan_version AND e.entitlement_key='module.'||p_module_key AND e.enabled) THEN
    RETURN jsonb_build_object('allowed',false,'code','ENTITLEMENT_DENIED','source','plan');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.canonical_role_permissions rp
    WHERE rp.role_key=v_role AND rp.module_key=p_module_key AND rp.permission_key=upper(p_permission_key)) THEN
    RETURN jsonb_build_object('allowed',false,'code','ROLE_DENIED','source','role');
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.canonical_access_grants g WHERE g.organization_id=p_organization_id
      AND g.user_id=v_user AND g.module_key=p_module_key AND g.permission_key=upper(p_permission_key)
      AND g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)
      AND g.effect='deny' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())),
    EXISTS(SELECT 1 FROM public.canonical_access_grants g WHERE g.organization_id=p_organization_id
      AND g.user_id=v_user AND g.module_key=p_module_key AND g.permission_key=upper(p_permission_key)
      AND g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)
      AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())) INTO v_has_deny,v_has_grant;
  IF v_has_deny THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','explicit_deny'); END IF;
  IF p_scope_key<>'tenant' AND p_scope_id IS NOT NULL AND NOT v_has_grant THEN
    RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','scope');
  END IF;
  RETURN jsonb_build_object('allowed',true,'code','ALLOW','source',CASE WHEN v_has_grant THEN 'grant' ELSE 'role' END);
END $$;

CREATE OR REPLACE FUNCTION public.p6one_authorize(
  p_organization_id uuid,p_module_key text,p_permission_key text,
  p_scope_key text DEFAULT 'tenant',p_scope_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public SET row_security=off AS $$
  SELECT COALESCE((public.p6one_authorization_decision($1,$2,$3,$4,$5)->>'allowed')::boolean,false)
$$;

-- Plans and immutable versions. The useful catalogue survived LOT 0; consolidate
-- it in place, remove the historical QA-only plan, and append a V18 version.
DELETE FROM public.platform_plan_versions
WHERE plan_id IN (SELECT id FROM public.platform_plans WHERE code LIKE 'qa-%' OR is_qa_only);
DELETE FROM public.platform_plans WHERE code LIKE 'qa-%' OR is_qa_only;
UPDATE public.platform_plans SET
  name=CASE code WHEN 'solo' THEN 'Solo' WHEN 'pro' THEN 'Pro' WHEN 'business-360' THEN 'Business 360' ELSE 'Enterprise' END,
  description=CASE code WHEN 'solo' THEN 'Usage individuel P6ONE SaaS.' WHEN 'pro' THEN 'Collaboration et pilotage multi-projets.' WHEN 'business-360' THEN 'Gouvernance et pilotage transverse.' ELSE 'Besoins spécifiques sur devis.' END,
  status='active',featured=(code='pro'),display_order=CASE code WHEN 'solo' THEN 10 WHEN 'pro' THEN 20 WHEN 'business-360' THEN 30 ELSE 40 END,
  is_public=true,is_qa_only=false,self_service_enabled=(code<>'enterprise'),quote_only=(code='enterprise'),updated_at=statement_timestamp()
WHERE code IN ('solo','pro','business-360','enterprise');
UPDATE public.platform_plan_versions SET effective_to=statement_timestamp()
WHERE plan_id IN (SELECT id FROM public.platform_plans WHERE code IN ('solo','pro','business-360','enterprise')) AND effective_to IS NULL;

INSERT INTO public.platform_plan_versions(id,plan_id,version,currency,price_monthly,price_annual,included_seats,trial_days,entitlements,quotas,benefits,created_by)
SELECT x.id,p.id,2,'EUR',x.monthly,x.annual,x.seats,15,x.entitlements,'{}'::jsonb,x.benefits,f.user_id
FROM (VALUES
 ('b1810000-0000-4000-8000-000000000001'::uuid,'solo',14.90::numeric,149::numeric,1,'["module.admin","module.profile","module.projects","module.resources","module.documents","module.pilotage","module.subscriptions","module.security","module.audit","module.privacy"]'::jsonb,'["Usage individuel","Projets","Temps et activités","Documents","Dashboards essentiels","Exports essentiels"]'::jsonb),
 ('b1810000-0000-4000-8000-000000000002'::uuid,'pro',24.90::numeric,249::numeric,10,'["module.admin","module.profile","module.commerce","module.projects","module.resources","module.quality","module.finance","module.documents","module.pilotage","module.subscriptions","module.security","module.audit","module.privacy","feature.collaboration","feature.multi_project","feature.advanced_reporting"]'::jsonb,'["Collaboration","Multi-projets","Commerce / CRM","Ressources","Qualité","Finance projet","Reporting avancé"]'::jsonb),
 ('b1810000-0000-4000-8000-000000000003'::uuid,'business-360',39.90::numeric,399::numeric,50,'["module.admin","module.profile","module.commerce","module.projects","module.resources","module.quality","module.finance","module.documents","module.pilotage","module.subscriptions","module.security","module.audit","module.privacy","feature.collaboration","feature.multi_project","feature.advanced_reporting","feature.team_management","feature.advanced_permissions","feature.cross_workflows","feature.governance","feature.executive_pilotage"]'::jsonb,'["Gestion équipes","Permissions avancées","Workflows transversaux","Gouvernance","Pilotage exécutif","Administration renforcée"]'::jsonb),
 ('b1810000-0000-4000-8000-000000000004'::uuid,'enterprise',NULL::numeric,NULL::numeric,250,'["module.admin","module.profile","module.commerce","module.projects","module.resources","module.quality","module.finance","module.documents","module.pilotage","module.subscriptions","module.security","module.audit","module.privacy","feature.collaboration","feature.multi_project","feature.advanced_reporting","feature.team_management","feature.advanced_permissions","feature.cross_workflows","feature.governance","feature.executive_pilotage","feature.integrations"]'::jsonb,'["Besoins spécifiques","Intégrations","Gouvernance renforcée","Accompagnement"]'::jsonb)
) x(id,plan_code,monthly,annual,seats,entitlements,benefits)
JOIN public.platform_plans p ON p.code=x.plan_code
CROSS JOIN LATERAL (SELECT user_id FROM public.platform_superadmins WHERE status='active' LIMIT 1) f;

INSERT INTO public.canonical_plan_entitlements(plan_version_id,entitlement_key)
SELECT v.id,jsonb_array_elements_text(v.entitlements) FROM public.platform_plan_versions v
WHERE v.id IN ('b1810000-0000-4000-8000-000000000001','b1810000-0000-4000-8000-000000000002','b1810000-0000-4000-8000-000000000003','b1810000-0000-4000-8000-000000000004');

INSERT INTO public.organizations(id,name,slug,type) VALUES
 ('a5700000-0000-4000-8000-000000000001','ASTERIA INDUSTRIES','asteria-industries','company'),
 ('a5700000-0000-4000-8000-000000000002','NEXA CONSEIL','nexa-conseil','company'),
 ('a5700000-0000-4000-8000-000000000003','ORION FREELANCE','orion-freelance','company');

INSERT INTO public.platform_subscriptions(id,organization_id,plan_version_id,billing_cycle,status,starts_at,renews_at,is_current,source,reason,created_by)
SELECT s.id,s.org,s.plan,'annual','active',statement_timestamp(),statement_timestamp()+interval '1 year',true,'manual_admin','P6ONE V18 LOT 1 canonical seed',f.user_id
FROM (VALUES
 ('bde00000-0000-4000-8000-000000000001'::uuid,'a5700000-0000-4000-8000-000000000001'::uuid,'b1810000-0000-4000-8000-000000000003'::uuid),
 ('bde00000-0000-4000-8000-000000000002'::uuid,'a5700000-0000-4000-8000-000000000002'::uuid,'b1810000-0000-4000-8000-000000000002'::uuid),
 ('bde00000-0000-4000-8000-000000000003'::uuid,'a5700000-0000-4000-8000-000000000003'::uuid,'b1810000-0000-4000-8000-000000000001'::uuid)
) s(id,org,plan) CROSS JOIN LATERAL (SELECT user_id FROM public.platform_superadmins WHERE status='active' LIMIT 1) f;

-- Three distinct, readable tenant datasets. Existing canonical project/resource/quality/finance tables are reused.
INSERT INTO public.external_organizations(id,organization_id,legal_name,trade_name,roles,registration_identifier,email,phone,address) VALUES
 ('d3a00000-0000-4000-8000-000000000001','a5700000-0000-4000-8000-000000000001','Helios Mobilités SAS','Helios Mobilités',ARRAY['prospect','client'],'FR-AST-481920','contact@helios-mobilites.example','+33 1 80 20 31 40','{"city":"Lyon","country":"FR"}'),
 ('d3a00000-0000-4000-8000-000000000002','a5700000-0000-4000-8000-000000000001','Forges du Rhône SA','Forges du Rhône',ARRAY['supplier'],'FR-AST-572013','achats@forges-rhone.example','+33 4 72 10 28 00','{"city":"Vénissieux","country":"FR"}'),
 ('d3a00000-0000-4000-8000-000000000003','a5700000-0000-4000-8000-000000000002','Maison Alba SARL','Maison Alba',ARRAY['prospect','client'],'FR-NEX-382711','direction@maison-alba.example','+33 5 56 31 11 20','{"city":"Bordeaux","country":"FR"}'),
 ('d3a00000-0000-4000-8000-000000000004','a5700000-0000-4000-8000-000000000002','Studio Kanso SAS','Studio Kanso',ARRAY['supplier','partner'],'FR-NEX-661209','bonjour@studio-kanso.example','+33 1 44 62 18 90','{"city":"Paris","country":"FR"}'),
 ('d3a00000-0000-4000-8000-000000000005','a5700000-0000-4000-8000-000000000003','Atelier Noroît','Atelier Noroît',ARRAY['prospect','client'],'FR-ORI-770315','hello@atelier-noroit.example','+33 2 40 19 62 71','{"city":"Nantes","country":"FR"}'),
 ('d3a00000-0000-4000-8000-000000000006','a5700000-0000-4000-8000-000000000003','Imprimerie Latitude','Latitude',ARRAY['supplier'],'FR-ORI-190482','contact@latitude-print.example','+33 2 51 41 39 12','{"city":"Rezé","country":"FR"}');

INSERT INTO public.contacts(id,organization_id,external_organization_id,display_name,job_title,email,phone) VALUES
 ('e4b00000-0000-4000-8000-000000000001','a5700000-0000-4000-8000-000000000001','d3a00000-0000-4000-8000-000000000001','Claire Montclar','Directrice des opérations','claire.montclar@helios-mobilites.example','+33 6 14 22 38 70'),
 ('e4b00000-0000-4000-8000-000000000002','a5700000-0000-4000-8000-000000000002','d3a00000-0000-4000-8000-000000000003','Lucien Caradec','Gérant','lucien.caradec@maison-alba.example','+33 6 81 15 44 02'),
 ('e4b00000-0000-4000-8000-000000000003','a5700000-0000-4000-8000-000000000003','d3a00000-0000-4000-8000-000000000005','Élise Vannier','Fondatrice','elise.vannier@atelier-noroit.example','+33 6 72 03 91 28');

INSERT INTO public.commercial_opportunities(id,organization_id,third_party_id,contact_id,code,title,stage,probability_percent,estimated_revenue,target_date) VALUES
 ('f5c00000-0000-4000-8000-000000000001','a5700000-0000-4000-8000-000000000001','d3a00000-0000-4000-8000-000000000001','e4b00000-0000-4000-8000-000000000001','AST-OPP-2026-041','Modernisation ligne d’assemblage','proposition',70,685000,'2026-12-18'),
 ('f5c00000-0000-4000-8000-000000000002','a5700000-0000-4000-8000-000000000002','d3a00000-0000-4000-8000-000000000003','e4b00000-0000-4000-8000-000000000002','NEX-OPP-2026-018','Transformation du modèle opérationnel','qualification',55,92000,'2027-01-30'),
 ('f5c00000-0000-4000-8000-000000000003','a5700000-0000-4000-8000-000000000003','d3a00000-0000-4000-8000-000000000005','e4b00000-0000-4000-8000-000000000003','ORI-OPP-2026-007','Identité éditoriale collection printemps','négociation',80,14800,'2026-11-14');

INSERT INTO public.commercial_documents(organization_id,third_party_id,opportunity_id,document_type,reference,title,amount,issued_on,valid_until,status) VALUES
 ('a5700000-0000-4000-8000-000000000001','d3a00000-0000-4000-8000-000000000001','f5c00000-0000-4000-8000-000000000001','quote','AST-DEV-2026-117','Étude et industrialisation',685000,'2026-09-15','2026-12-15','PENDING'),
 ('a5700000-0000-4000-8000-000000000001','d3a00000-0000-4000-8000-000000000001','f5c00000-0000-4000-8000-000000000001','order','AST-CMD-2026-052','Lot pilote automatisation',185000,'2026-09-22',NULL,'ACTIVE'),
 ('a5700000-0000-4000-8000-000000000001','d3a00000-0000-4000-8000-000000000001','f5c00000-0000-4000-8000-000000000001','contract','AST-CTR-2026-009','Contrat cadre industrialisation',685000,'2026-09-25','2027-09-24','ACTIVE'),
 ('a5700000-0000-4000-8000-000000000002','d3a00000-0000-4000-8000-000000000003','f5c00000-0000-4000-8000-000000000002','quote','NEX-PROP-2026-034','Diagnostic et feuille de route',92000,'2026-09-18','2026-11-18','PENDING'),
 ('a5700000-0000-4000-8000-000000000002','d3a00000-0000-4000-8000-000000000003','f5c00000-0000-4000-8000-000000000002','order','NEX-BC-2026-021','Phase diagnostic',28000,'2026-09-26',NULL,'ACTIVE'),
 ('a5700000-0000-4000-8000-000000000002','d3a00000-0000-4000-8000-000000000003','f5c00000-0000-4000-8000-000000000002','contract','NEX-MSA-2026-006','Convention de conseil',92000,'2026-09-28','2027-03-31','ACTIVE'),
 ('a5700000-0000-4000-8000-000000000003','d3a00000-0000-4000-8000-000000000005','f5c00000-0000-4000-8000-000000000003','quote','ORI-DEV-2026-014','Direction artistique et déclinaisons',14800,'2026-09-20','2026-10-20','PENDING'),
 ('a5700000-0000-4000-8000-000000000003','d3a00000-0000-4000-8000-000000000005','f5c00000-0000-4000-8000-000000000003','order','ORI-CMD-2026-011','Identité collection printemps',14800,'2026-09-27',NULL,'ACTIVE'),
 ('a5700000-0000-4000-8000-000000000003','d3a00000-0000-4000-8000-000000000005','f5c00000-0000-4000-8000-000000000003','contract','ORI-CTR-2026-004','Mission création et livraison',14800,'2026-09-29','2027-01-31','ACTIVE');

INSERT INTO public.project_projects(id,organization_id,code,name,description,status,priority,start_date,end_date,budget_amount,sold_amount,target_margin_rate,client_name,sector_name,project_manager_name,progress_percent,health_status,risk_level,quality_status,baseline_budget,planned_value,earned_value,actual_cost_total,physical_progress_percent,schedule_progress_percent,executive_comment) VALUES
 ('c2900000-0000-4000-8000-000000000001','a5700000-0000-4000-8000-000000000001','AST-IND-2604','Ligne Atlas 4.0','Industrialisation d’une ligne d’assemblage connectée.','active','high','2026-10-05','2027-07-30',685000,685000,28,'Helios Mobilités','Mobilité industrielle','Sophie Delmas',18,'green','high','compliant',685000,162000,124000,98000,18,21,'Jalon prototype sécurisé pour décembre.'),
 ('c2900000-0000-4000-8000-000000000002','a5700000-0000-4000-8000-000000000002','NEX-TRF-2618','Cap Horizon','Transformation du modèle opérationnel de Maison Alba.','active','normal','2026-10-12','2027-03-31',92000,92000,35,'Maison Alba','Services','Nora Kerjean',12,'amber','normal','compliant',92000,21000,14500,11800,12,15,'Alignement des responsables métiers en cours.'),
 ('c2900000-0000-4000-8000-000000000003','a5700000-0000-4000-8000-000000000003','ORI-CRÉ-2607','Collection Azur','Création de l’identité éditoriale et des supports de lancement.','active','normal','2026-10-01','2027-01-15',14800,14800,48,'Atelier Noroît','Design','Camille Roussel',32,'green','low','compliant',14800,6200,4800,3100,32,34,'Première piste créative validée.');

INSERT INTO public.hr_employees(id,organization_id,employee_number,title,first_name,last_name,professional_email,city,arrival_date,experience_years,department_free_text,job_free_text) VALUES
 ('a6d00000-0000-4000-8000-000000000001','a5700000-0000-4000-8000-000000000001','AST-1084','Mme','Sophie','Delmas','sophie.delmas@asteria-industries.example','Lyon','2021-03-08',12,'Direction industrielle','Directrice de programme'),
 ('a6d00000-0000-4000-8000-000000000002','a5700000-0000-4000-8000-000000000002','NEX-203','Mme','Nora','Kerjean','nora.kerjean@nexa-conseil.example','Bordeaux','2023-01-16',9,'Conseil','Manager transformation'),
 ('a6d00000-0000-4000-8000-000000000003','a5700000-0000-4000-8000-000000000003','ORI-001','Mme','Camille','Roussel','camille.roussel@orion-freelance.example','Nantes','2026-01-05',7,'Studio','Direction artistique');

INSERT INTO public.hr_skill_catalog(organization_id,code,name,family,category,description,criticality) VALUES
 ('a5700000-0000-4000-8000-000000000001','AST-AUTO','Automatisation industrielle','Ingénierie','Production','Conception de systèmes automatisés.','critical'),
 ('a5700000-0000-4000-8000-000000000002','NEX-CHANGE','Conduite du changement','Conseil','Transformation','Mobilisation et adoption des équipes.','important'),
 ('a5700000-0000-4000-8000-000000000003','ORI-DA','Direction artistique','Création','Design','Conception et cohérence de l’univers visuel.','critical');

INSERT INTO public.project_actions(organization_id,project_id,code,title,description,status,priority,owner_name,due_date,progress_percent,origin_type,origin_reference,expected_result,action_category) VALUES
 ('a5700000-0000-4000-8000-000000000001','c2900000-0000-4000-8000-000000000001','AST-ACT-014','Valider le protocole de réception usine','Consolider les critères de performance et de sécurité.','in_progress','high','Sophie Delmas','2026-11-18',45,'project','AST-IND-2604','Protocole signé par les parties','preventive'),
 ('a5700000-0000-4000-8000-000000000002','c2900000-0000-4000-8000-000000000002','NEX-ACT-008','Arbitrer la gouvernance des ateliers','Valider les rôles de décision et le rythme des comités.','todo','normal','Nora Kerjean','2026-10-28',10,'project','NEX-TRF-2618','Gouvernance partagée et publiée','corrective'),
 ('a5700000-0000-4000-8000-000000000003','c2900000-0000-4000-8000-000000000003','ORI-ACT-003','Finaliser le système typographique','Livrer les règles d’usage écran et impression.','in_progress','normal','Camille Roussel','2026-10-16',60,'project','ORI-CRÉ-2607','Guide typographique validé','corrective');

INSERT INTO public.project_deliverables(organization_id,project_id,code,name,description,status,quality_status,planned_date,owner_name,acceptance_criteria) VALUES
 ('a5700000-0000-4000-8000-000000000001','c2900000-0000-4000-8000-000000000001','AST-LIV-005','Dossier de conception détaillée','Plans, interfaces et dossier de sécurité.','in_progress','pending','2026-12-04','Sophie Delmas','Revue technique sans réserve majeure'),
 ('a5700000-0000-4000-8000-000000000002','c2900000-0000-4000-8000-000000000002','NEX-LIV-003','Feuille de route à 18 mois','Priorités, jalons, responsables et indicateurs.','planned','pending','2026-12-18','Nora Kerjean','Validation du comité de direction'),
 ('a5700000-0000-4000-8000-000000000003','c2900000-0000-4000-8000-000000000003','ORI-LIV-002','Guide de marque numérique','Principes, composants et exemples d’application.','in_progress','pending','2026-11-06','Camille Roussel','Validation des cinq écrans de référence');

INSERT INTO public.project_risks(organization_id,project_id,code,title,description,category,status,probability,impact,cost_impact_amount,schedule_impact_days,owner_name,response_strategy,mitigation_plan,review_date) VALUES
 ('a5700000-0000-4000-8000-000000000001','c2900000-0000-4000-8000-000000000001','AST-RSK-006','Délai automate critique','La livraison de l’automate peut glisser de quatre semaines.','supply','open',3,4,85000,28,'Sophie Delmas','mitigate','Double sourcing et revue hebdomadaire fournisseur.','2026-10-15'),
 ('a5700000-0000-4000-8000-000000000002','c2900000-0000-4000-8000-000000000002','NEX-RSK-004','Disponibilité des responsables','Les ateliers métiers pourraient être décalés.','governance','open',3,3,12000,10,'Nora Kerjean','mitigate','Créneaux sanctuarisés et suppléants nommés.','2026-10-20'),
 ('a5700000-0000-4000-8000-000000000003','c2900000-0000-4000-8000-000000000003','ORI-RSK-002','Validation tardive des contenus','Les textes finaux peuvent retarder les déclinaisons.','delivery','open',2,3,1800,7,'Camille Roussel','avoid','Gabarits et date de gel éditorial partagés.','2026-10-12');

INSERT INTO public.project_audits(organization_id,project_id,audit_number,audit_type,audit_date,auditor_name,status,overall_score,decision,comments,responsible_name,checklist_status,action_plan_required) VALUES
 ('a5700000-0000-4000-8000-000000000001','c2900000-0000-4000-8000-000000000001','AST-AUD-2026-03','internal','2026-09-24','Élodie Marchal','completed',88,'approved_with_actions','Traçabilité fournisseur à renforcer.','Sophie Delmas','completed',true),
 ('a5700000-0000-4000-8000-000000000002','c2900000-0000-4000-8000-000000000002','NEX-AUD-2026-02','internal','2026-09-21','Martin Le Goff','completed',92,'approved','Gouvernance claire, fréquence à confirmer.','Nora Kerjean','completed',false),
 ('a5700000-0000-4000-8000-000000000003','c2900000-0000-4000-8000-000000000003','ORI-REV-2026-01','client','2026-09-26','Agnès Pellerin','completed',95,'approved','Cohérence visuelle confirmée.','Camille Roussel','completed',false);

INSERT INTO public.project_nonconformities(organization_id,project_id,code,title,description,severity,status,detected_at,due_date,owner_name,impact_description,corrective_action,analysis_method) VALUES
 ('a5700000-0000-4000-8000-000000000001','c2900000-0000-4000-8000-000000000001','AST-NC-011','Certificat matière incomplet','Le lot acier reçu ne contient pas toutes les références.','major','open','2026-09-23','2026-10-09','Sophie Delmas','Blocage de la validation réception','Obtenir le certificat consolidé et vérifier le lot.','8D'),
 ('a5700000-0000-4000-8000-000000000002','c2900000-0000-4000-8000-000000000002','NEX-NC-004','Compte rendu sans décision formalisée','Deux décisions d’atelier ne sont pas tracées.','minor','open','2026-09-22','2026-10-06','Nora Kerjean','Risque de divergence entre équipes','Faire valider le registre de décisions.','5WHY'),
 ('a5700000-0000-4000-8000-000000000003','c2900000-0000-4000-8000-000000000003','ORI-NC-002','Contraste insuffisant sur mobile','Un composant ne respecte pas le contraste cible.','minor','open','2026-09-28','2026-10-05','Camille Roussel','Lisibilité réduite','Corriger le token de contraste et revalider.','5WHY');

INSERT INTO public.project_financial_periods(organization_id,project_id,period_start,period_end,baseline_budget,planned_value,earned_value,actual_cost,production_amount,invoiced_amount,collected_amount,purchase_amount,expense_amount,forecast_to_complete,comment,forecast_production_amount,forecast_cost_amount,forecast_invoice_amount,period_margin_amount,period_margin_percent) VALUES
 ('a5700000-0000-4000-8000-000000000001','c2900000-0000-4000-8000-000000000001','2026-09-01','2026-09-30',685000,162000,124000,98000,124000,112000,84000,61000,37000,515000,'Avancement conforme au jalon prototype.',150000,118000,140000,26000,20.97),
 ('a5700000-0000-4000-8000-000000000002','c2900000-0000-4000-8000-000000000002','2026-09-01','2026-09-30',92000,21000,14500,11800,14500,12000,12000,1800,10000,66000,'Démarrage légèrement décalé, marge préservée.',18000,14000,18000,2700,18.62),
 ('a5700000-0000-4000-8000-000000000003','c2900000-0000-4000-8000-000000000003','2026-09-01','2026-09-30',14800,6200,4800,3100,4800,4200,4200,600,2500,8400,'Première phase facturée et encaissée.',5200,3400,5000,1700,35.42);

INSERT INTO public.platform_document_catalog(id,organization_id,code,title,description,module_key,phase,category,file_format,version,status,owner_name,source_reference,is_mandatory,tags) VALUES
 ('b7e00000-0000-4000-8000-000000000001','a5700000-0000-4000-8000-000000000001','AST-DOC-PLAN-Q','Plan qualité Ligne Atlas','Référentiel des contrôles et critères de réception.','projects','delivery','quality','PDF','1.0','approved','Sophie Delmas','AST-IND-2604',true,ARRAY['qualité','industrialisation']),
 ('b7e00000-0000-4000-8000-000000000002','a5700000-0000-4000-8000-000000000002','NEX-DOC-GOV','Charte de gouvernance Cap Horizon','Rôles, instances et règles d’arbitrage.','pilotage','transverse','governance','DOCX','1.0','approved','Nora Kerjean','NEX-TRF-2618',true,ARRAY['gouvernance','transformation']),
 ('b7e00000-0000-4000-8000-000000000003','a5700000-0000-4000-8000-000000000003','ORI-DOC-BRAND','Guide de marque Azur','Règles visuelles et principes éditoriaux.','documents','delivery','brand','PDF','1.0','draft','Camille Roussel','ORI-CRÉ-2607',false,ARRAY['design','marque']);

INSERT INTO public.document_versions(organization_id,document_id,version_number,metadata,classification,status) VALUES
 ('a5700000-0000-4000-8000-000000000001','b7e00000-0000-4000-8000-000000000001',1,'{"author":"Sophie Delmas","pages":42}','Interne','ACTIVE'),
 ('a5700000-0000-4000-8000-000000000002','b7e00000-0000-4000-8000-000000000002',1,'{"author":"Nora Kerjean","pages":18}','Confidentiel','ACTIVE'),
 ('a5700000-0000-4000-8000-000000000003','b7e00000-0000-4000-8000-000000000003',1,'{"author":"Camille Roussel","pages":27}','Client','PENDING');

-- Shared seat model: no logical person is counted twice.
CREATE VIEW public.canonical_tenant_seats WITH (security_invoker=true) AS
SELECT o.id organization_id,p.code plan_code,v.included_seats seats_limit,
  count(DISTINCT m.user_id) FILTER (WHERE m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL) seats_used,
  count(DISTINCT lower(i.email)) FILTER (WHERE i.status IN ('pending','sent') AND i.revoked_at IS NULL AND i.expires_at>statement_timestamp()
    AND (i.invited_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.organization_members mx
      WHERE mx.organization_id=o.id AND mx.user_id=i.invited_user_id AND mx.status='active'))) seats_reserved,
  greatest(v.included_seats
    - count(DISTINCT m.user_id) FILTER (WHERE m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL)
    - count(DISTINCT lower(i.email)) FILTER (WHERE i.status IN ('pending','sent') AND i.revoked_at IS NULL AND i.expires_at>statement_timestamp()
      AND (i.invited_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.organization_members mx
        WHERE mx.organization_id=o.id AND mx.user_id=i.invited_user_id AND mx.status='active'))),0) seats_available
FROM public.organizations o
JOIN public.platform_subscriptions s ON s.organization_id=o.id AND s.is_current
JOIN public.platform_plan_versions v ON v.id=s.plan_version_id
JOIN public.platform_plans p ON p.id=v.plan_id
LEFT JOIN public.organization_members m ON m.organization_id=o.id
LEFT JOIN public.admin_user_invitations i ON i.organization_id=o.id
GROUP BY o.id,p.code,v.included_seats;

-- RLS: deny by default; tenant boundary is checked before business logic.
ALTER TABLE public.canonical_status_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_permission_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_scope_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_module_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_role_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_entitlement_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_plan_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;

DO $policies$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['external_organizations','contacts','commercial_opportunities','commercial_documents','document_versions'] LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_organization_member(organization_id))',t||'_tenant_select',t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.p6one_authorize(organization_id,%L,%L))',t||'_tenant_insert',t,CASE WHEN t IN ('external_organizations','contacts','commercial_opportunities','commercial_documents') THEN 'commerce' ELSE 'documents' END,'WRITE');
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.p6one_authorize(organization_id,%L,%L)) WITH CHECK (public.p6one_authorize(organization_id,%L,%L))',t||'_tenant_update',t,CASE WHEN t IN ('external_organizations','contacts','commercial_opportunities','commercial_documents') THEN 'commerce' ELSE 'documents' END,'WRITE',CASE WHEN t IN ('external_organizations','contacts','commercial_opportunities','commercial_documents') THEN 'commerce' ELSE 'documents' END,'WRITE');
    EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (public.p6one_authorize(organization_id,%L,%L))',t||'_tenant_delete',t,CASE WHEN t IN ('external_organizations','contacts','commercial_opportunities','commercial_documents') THEN 'commerce' ELSE 'documents' END,'ADMIN');
  END LOOP;
END $policies$;

CREATE POLICY canonical_status_registry_select ON public.canonical_status_registry FOR SELECT TO authenticated USING (true);
CREATE POLICY canonical_permission_registry_select ON public.canonical_permission_registry FOR SELECT TO authenticated USING (true);
CREATE POLICY canonical_scope_registry_select ON public.canonical_scope_registry FOR SELECT TO authenticated USING (true);
CREATE POLICY canonical_module_registry_select ON public.canonical_module_registry FOR SELECT TO authenticated USING (true);
CREATE POLICY canonical_role_registry_select ON public.canonical_role_registry FOR SELECT TO authenticated USING (true);
CREATE POLICY canonical_role_permissions_select ON public.canonical_role_permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY canonical_entitlement_registry_select ON public.canonical_entitlement_registry FOR SELECT TO authenticated USING (true);
CREATE POLICY canonical_plan_entitlements_select ON public.canonical_plan_entitlements FOR SELECT TO authenticated USING (true);
CREATE POLICY platform_subscriptions_member_select_v18 ON public.platform_subscriptions FOR SELECT TO authenticated
  USING (public.is_organization_member(organization_id));

CREATE POLICY canonical_grants_read ON public.canonical_access_grants FOR SELECT TO authenticated
  USING (public.is_platform_superadmin() OR user_id=auth.uid() OR public.has_organization_role(organization_id,ARRAY['owner','admin']));
CREATE POLICY canonical_grants_manage ON public.canonical_access_grants FOR ALL TO authenticated
  USING (public.is_platform_superadmin() OR public.has_organization_role(organization_id,ARRAY['owner','admin']))
  WITH CHECK (public.is_platform_superadmin() OR public.has_organization_role(organization_id,ARRAY['owner','admin']));
CREATE POLICY canonical_audit_read ON public.canonical_audit_events FOR SELECT TO authenticated
  USING (public.is_platform_superadmin() OR public.has_organization_role(organization_id,ARRAY['owner','admin']));
CREATE POLICY canonical_audit_insert ON public.canonical_audit_events FOR INSERT TO authenticated
  WITH CHECK (actor_user_id=auth.uid() AND public.is_organization_member(organization_id));

GRANT SELECT ON public.canonical_status_registry,public.canonical_permission_registry,public.canonical_scope_registry,
 public.canonical_module_registry,public.canonical_role_registry,public.canonical_role_permissions,
 public.canonical_entitlement_registry,public.canonical_plan_entitlements,public.canonical_tenant_seats TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.external_organizations,public.contacts,public.commercial_opportunities,
 public.commercial_documents,public.document_versions,public.canonical_access_grants TO authenticated;
GRANT SELECT,INSERT ON public.canonical_audit_events TO authenticated;
GRANT USAGE,SELECT ON SEQUENCE public.canonical_audit_events_id_seq TO authenticated;
REVOKE ALL ON FUNCTION public.p6one_authorization_decision(uuid,text,text,text,uuid),public.p6one_authorize(uuid,text,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6one_authorization_decision(uuid,text,text,text,uuid),public.p6one_authorize(uuid,text,text,text,uuid) TO authenticated,service_role;

INSERT INTO public.canonical_audit_events(actor_user_id,action_key,target_type,result,metadata)
SELECT user_id,'P6ONE_V18_LOT1_CANONICAL_CORE_CREATED','platform','success',
  jsonb_build_object('tenants',3,'plans',4,'migration','20260930000200')
FROM public.platform_superadmins WHERE status='active';

DO $lot1_assertions$
BEGIN
  IF (SELECT count(*) FROM public.organizations)<>3 THEN RAISE EXCEPTION 'LOT1_TENANT_COUNT_FAIL'; END IF;
  IF (SELECT count(*) FROM public.platform_plans WHERE status='active')<>4 THEN RAISE EXCEPTION 'LOT1_PLAN_COUNT_FAIL'; END IF;
  IF EXISTS(SELECT 1 FROM public.organizations WHERE name IN ('OnePilot Demo','Entreprise Demo')) THEN RAISE EXCEPTION 'LOT1_LEGACY_TENANT_FAIL'; END IF;
  IF (SELECT count(*) FROM public.project_projects)<>3 OR (SELECT count(*) FROM public.external_organizations)<>6 THEN RAISE EXCEPTION 'LOT1_DATASET_FAIL'; END IF;
  IF (SELECT count(*) FROM public.platform_superadmins WHERE status='active')<>1 THEN RAISE EXCEPTION 'LOT1_FOUNDER_COUNT_FAIL'; END IF;
  RAISE NOTICE 'P6ONE_V18_LOT1_CANONICAL_CORE_PASS';
END $lot1_assertions$;

COMMIT;
