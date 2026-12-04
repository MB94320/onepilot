-- Disposable ADM-04 HTTP integration fixture. Auth identities and sessions come from GoTrue.
-- The real membership and invitation functions are loaded verbatim by the test runner.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA p6one_verified_tenant_admin;
CREATE SCHEMA p6one_session_read;
CREATE TABLE public.organizations(id uuid PRIMARY KEY,owner_user_id uuid NOT NULL REFERENCES auth.users);
CREATE TABLE public.organization_members(organization_id uuid REFERENCES public.organizations,user_id uuid REFERENCES auth.users,
 role text,status text,starts_at timestamptz NOT NULL DEFAULT now()-interval '1 day',ends_at timestamptz,suspended_at timestamptz,revoked_at timestamptz,
 PRIMARY KEY(organization_id,user_id),CHECK (ends_at IS NULL OR ends_at>starts_at));
CREATE TABLE public.platform_superadmins(user_id uuid PRIMARY KEY);
CREATE TABLE public.canonical_audit_events(actor_user_id uuid,organization_id uuid,action_key text,target_type text,target_id uuid,result text,metadata jsonb);
CREATE TABLE public.platform_subscriptions(organization_id uuid NOT NULL, plan_version_id uuid NOT NULL, is_current boolean NOT NULL,status text NOT NULL,
 starts_at timestamptz NOT NULL DEFAULT now()-interval '1 day',ends_at timestamptz);
CREATE TABLE public.canonical_module_registry(module_key text PRIMARY KEY,active boolean NOT NULL);
CREATE TABLE public.canonical_plan_entitlements(plan_version_id uuid,entitlement_key text,enabled boolean NOT NULL);
CREATE TABLE public.admin_user_invitations(
 id uuid PRIMARY KEY,organization_id uuid NOT NULL REFERENCES public.organizations,email text NOT NULL,
 first_name text,last_name text,intended_role text NOT NULL,access_type text NOT NULL,module_keys text[] NOT NULL,invited_by uuid NOT NULL REFERENCES auth.users,
 reason text NOT NULL,status text NOT NULL,expires_at timestamptz NOT NULL DEFAULT (statement_timestamp()+interval '7 days'),invited_user_id uuid REFERENCES auth.users,
 sent_at timestamptz,accepted_at timestamptz,revoked_at timestamptz,updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),ends_at timestamptz,entitlement_keys text[] NOT NULL DEFAULT '{}',scope_keys text[] NOT NULL DEFAULT '{}'
);
CREATE UNIQUE INDEX admin_user_invitations_open_email_idx ON public.admin_user_invitations(organization_id,lower(email)) WHERE status IN ('pending','sent');
ALTER TABLE public.admin_user_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_user_invitations FORCE ROW LEVEL SECURITY;
CREATE TABLE public.platform_plan_versions(id uuid PRIMARY KEY,effective_from timestamptz NOT NULL,effective_to timestamptz,included_seats integer NOT NULL);
CREATE TABLE public.canonical_role_permissions(role_key text,module_key text,permission_key text,PRIMARY KEY(role_key,module_key,permission_key));
CREATE TABLE public.canonical_access_grants(organization_id uuid,user_id uuid,ends_at timestamptz,revoked_at timestamptz);
CREATE TABLE public.platform_access_grants(organization_id uuid,user_id uuid,external_email text,ends_at timestamptz,archived_at timestamptz);
CREATE TABLE public.project_access_grants(organization_id uuid,user_id uuid,external_email text,ends_at timestamptz,archived_at timestamptz);
CREATE TABLE public.hr_employees(organization_id uuid,user_id uuid);

CREATE VIEW public.canonical_tenant_seats AS
 SELECT o.id AS organization_id,'recipe'::text AS plan_code,v.included_seats AS seats_limit,seats.used AS seats_used,seats.reserved AS seats_reserved,
   greatest(v.included_seats-seats.used-seats.reserved,0) AS seats_available
 FROM public.organizations o JOIN public.platform_subscriptions s ON s.organization_id=o.id AND s.is_current
 JOIN public.platform_plan_versions v ON v.id=s.plan_version_id
 CROSS JOIN LATERAL (SELECT
   (SELECT count(DISTINCT m.user_id) FROM public.organization_members m WHERE m.organization_id=o.id AND m.status='active'
      AND m.suspended_at IS NULL AND m.revoked_at IS NULL) AS used,
   (SELECT count(DISTINCT lower(i.email)) FROM public.admin_user_invitations i WHERE i.organization_id=o.id
      AND i.status IN ('pending','sent') AND i.revoked_at IS NULL AND i.expires_at>statement_timestamp()) AS reserved) seats;

-- Local adapters for infrastructure absent from this narrow fixture. Only the JWT
-- PostgREST has verified is visible to these helpers. Session identity comes from GoTrue.
CREATE FUNCTION p6one_session_read.require_active(p_aal2 boolean) RETURNS uuid LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT s.id FROM auth.sessions s WHERE s.id=nullif(auth.jwt()->>'session_id','')::uuid AND s.user_id=auth.uid()
   AND (s.not_after IS NULL OR s.not_after>statement_timestamp()) AND (NOT p_aal2 OR auth.jwt()->>'aal'='aal2')
$$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $platform$
 SELECT EXISTS(SELECT FROM public.platform_superadmins WHERE user_id=auth.uid())
$platform$;
CREATE FUNCTION p6one_verified_tenant_admin.founder_role(uuid) RETURNS text LANGUAGE sql STABLE AS $$SELECT NULL::text$$;
CREATE FUNCTION public.current_organization_role(uuid) RETURNS text LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE role END
 FROM public.organization_members WHERE organization_id=$1 AND user_id=auth.uid() AND status='active' AND starts_at<=statement_timestamp()
   AND (ends_at IS NULL OR ends_at>statement_timestamp()) AND suspended_at IS NULL AND revoked_at IS NULL
$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT coalesce(public.current_organization_role($1) IN ('tenant_admin','tenant_owner') AND $4='tenant' AND $5 IS NULL
   AND (($2='admin' AND $3='ADMIN') OR ($2 IN ('profile','projects') AND $3 IN ('READ','SHARE','WRITE'))),false)
$$;

ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members FORCE ROW LEVEL SECURITY;
CREATE POLICY recipe_own_membership ON public.organization_members FOR SELECT TO authenticated USING(user_id=auth.uid());
GRANT USAGE ON SCHEMA public,auth TO authenticated;
GRANT SELECT ON public.organization_members TO authenticated;
GRANT USAGE ON SCHEMA public TO anon;

INSERT INTO public.platform_plan_versions VALUES('50000000-0000-4000-8000-000000000001',now()-interval '1 day',NULL,2);
INSERT INTO public.canonical_module_registry VALUES ('profile',true),('projects',true),('finance',true);
INSERT INTO public.canonical_plan_entitlements VALUES
 ('50000000-0000-4000-8000-000000000001','module.profile',true),('50000000-0000-4000-8000-000000000001','module.projects',true);
INSERT INTO public.canonical_role_permissions VALUES ('member','profile','READ'),('member','profile','WRITE'),('member','projects','READ');
