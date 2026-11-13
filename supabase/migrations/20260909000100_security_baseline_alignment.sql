-- ONEPILOT V17 SECURITY S1.2 - CANDIDATE A - LOCAL/CLONE ONLY.
-- Forward-only least-privilege alignment for the verified 202607060037 remote.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

DO $preflight$
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.organization_members') IS NULL
     OR to_regclass('public.organizations') IS NULL
     OR to_regclass('public.platform_access_grants') IS NULL
     OR to_regclass('public.hr_employees') IS NULL THEN
    RAISE EXCEPTION 'S1_1_BASELINE_PREREQUISITE_MISSING';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'password'
  ) AND COALESCE(obj_description('public.profiles'::regclass), '') NOT LIKE 'Display/profile metadata only.%' THEN
    RAISE EXCEPTION 'S1_2_PROFILES_PASSWORD_STATE_UNPROVEN';
  END IF;
END
$preflight$;

ALTER TABLE public.organization_members
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  ADD COLUMN IF NOT EXISTS ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz;
ALTER TABLE public.organization_members DROP CONSTRAINT IF EXISTS organization_members_status_check;
ALTER TABLE public.organization_members ADD CONSTRAINT organization_members_status_check CHECK (status IN ('active','suspended','revoked'));
ALTER TABLE public.organization_members DROP CONSTRAINT IF EXISTS organization_members_dates_check;
ALTER TABLE public.organization_members ADD CONSTRAINT organization_members_dates_check CHECK (ends_at IS NULL OR ends_at > starts_at);

CREATE OR REPLACE FUNCTION public.current_organization_role(target_organization_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off
AS $function$
  SELECT CASE lower(btrim(m.role))
    WHEN 'owner' THEN 'owner' WHEN 'admin' THEN 'admin' WHEN 'direction' THEN 'direction'
    WHEN 'rh' THEN 'rh' WHEN 'hr' THEN 'rh' WHEN 'manager' THEN 'manager'
    WHEN 'member' THEN 'member' WHEN 'user' THEN 'member'
    WHEN 'collaborator' THEN 'member' WHEN 'collaborateur' THEN 'member' ELSE NULL END
  FROM public.organization_members m
  WHERE m.organization_id = target_organization_id AND m.user_id = auth.uid()
    AND m.status = 'active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
    AND m.starts_at <= statement_timestamp()
    AND (m.ends_at IS NULL OR m.ends_at > statement_timestamp())
  LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.is_organization_member(target_organization_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off
AS $function$
  SELECT target_organization_id IS NOT NULL
    AND public.current_organization_role(target_organization_id) IS NOT NULL
$function$;

CREATE OR REPLACE FUNCTION public.has_organization_role(target_organization_id uuid, allowed_roles text[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off
AS $function$
  SELECT COALESCE(public.current_organization_role(target_organization_id) = ANY (
    ARRAY(SELECT CASE lower(btrim(role_name))
      WHEN 'hr' THEN 'rh' WHEN 'user' THEN 'member'
      WHEN 'collaborator' THEN 'member' WHEN 'collaborateur' THEN 'member'
      ELSE lower(btrim(role_name)) END
      FROM unnest(COALESCE(allowed_roles, ARRAY[]::text[])) role_name)
  ), false)
$function$;

CREATE OR REPLACE FUNCTION public.current_hr_employee_id(target_organization_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off
AS $function$
  SELECT employee.id
  FROM public.hr_employees employee
  WHERE employee.organization_id = target_organization_id
    AND employee.user_id = auth.uid()
    AND employee.is_active
  LIMIT 1
$function$;

REVOKE ALL ON FUNCTION public.current_organization_role(uuid),
  public.is_organization_member(uuid), public.has_organization_role(uuid,text[]),
  public.current_hr_employee_id(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_organization_role(uuid),
  public.is_organization_member(uuid), public.has_organization_role(uuid,text[]),
  public.current_hr_employee_id(uuid)
  TO authenticated, service_role;

-- Column-level password grants disappear with the guarded DROP COLUMN below.
ALTER TABLE public.profiles DROP COLUMN IF EXISTS password;
COMMENT ON TABLE public.profiles IS 'Display/profile metadata only. Authorization never derives from profiles.role; passwords are exclusively managed by Supabase Auth.';

DROP POLICY IF EXISTS "Les Super Admins et Admins peuvent modifier les profils." ON public.profiles;
DROP POLICY IF EXISTS "Les utilisateurs voient les membres de leur entreprise." ON public.profiles;
DROP POLICY IF EXISTS profiles_scoped_select ON public.profiles;
DROP POLICY IF EXISTS profiles_self_update ON public.profiles;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.profiles FROM anon, authenticated;
CREATE POLICY profiles_scoped_select ON public.profiles FOR SELECT TO authenticated
USING (
  id = auth.uid()
  OR EXISTS (
    SELECT 1
    FROM public.organization_members target_membership
    JOIN public.organization_members actor_membership
      ON actor_membership.organization_id = target_membership.organization_id
    WHERE target_membership.user_id = profiles.id
      AND actor_membership.user_id = auth.uid()
      AND public.has_organization_role(actor_membership.organization_id, ARRAY['owner','admin'])
  )
);
CREATE POLICY profiles_self_update ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (full_name, avatar_url, name, updated_at) ON TABLE public.profiles TO authenticated;

DROP POLICY IF EXISTS "Seuls les Super Admins gèrent les entreprises." ON public.companies;
REVOKE ALL ON TABLE public.companies FROM anon, authenticated;
COMMENT ON TABLE public.companies IS 'Legacy compatibility object. No authorization may derive from profiles.role; canonical organization access is registry based.';

ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.organization_members FROM anon, authenticated;
DROP POLICY IF EXISTS "Owners and admins can insert memberships" ON public.organization_members;
DROP POLICY IF EXISTS "Owners and admins can update memberships" ON public.organization_members;
DROP POLICY IF EXISTS "Users can view their own memberships" ON public.organization_members;
DROP POLICY IF EXISTS organization_members_scoped_select ON public.organization_members;
DROP POLICY IF EXISTS organization_members_owner_admin_insert ON public.organization_members;
DROP POLICY IF EXISTS organization_members_owner_admin_update ON public.organization_members;
DROP POLICY IF EXISTS organization_members_owner_admin_delete ON public.organization_members;
CREATE POLICY organization_members_scoped_select ON public.organization_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_organization_role(organization_id, ARRAY['owner','admin']));
CREATE POLICY organization_members_owner_admin_insert ON public.organization_members FOR INSERT TO authenticated
  WITH CHECK (public.has_organization_role(organization_id, ARRAY['owner','admin']));
CREATE POLICY organization_members_owner_admin_update ON public.organization_members FOR UPDATE TO authenticated
  USING (public.has_organization_role(organization_id, ARRAY['owner','admin']))
  WITH CHECK (public.has_organization_role(organization_id, ARRAY['owner','admin']));
CREATE POLICY organization_members_owner_admin_delete ON public.organization_members FOR DELETE TO authenticated
  USING (public.has_organization_role(organization_id, ARRAY['owner','admin']));
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organization_members TO authenticated;

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.organizations FROM anon, authenticated;
DROP POLICY IF EXISTS "Authenticated users can create organizations" ON public.organizations;
DROP POLICY IF EXISTS "Members can view their organizations" ON public.organizations;
DROP POLICY IF EXISTS "Owners can update their organizations" ON public.organizations;
DROP POLICY IF EXISTS organizations_member_select ON public.organizations;
DROP POLICY IF EXISTS organizations_owner_admin_update ON public.organizations;
CREATE POLICY organizations_member_select ON public.organizations FOR SELECT TO authenticated
  USING (public.is_organization_member(id));
CREATE POLICY organizations_owner_admin_update ON public.organizations FOR UPDATE TO authenticated
  USING (public.has_organization_role(id, ARRAY['owner','admin']))
  WITH CHECK (public.has_organization_role(id, ARRAY['owner','admin']));
GRANT SELECT, UPDATE ON TABLE public.organizations TO authenticated;

ALTER TABLE public.platform_access_grants
  ADD COLUMN IF NOT EXISTS effect text NOT NULL DEFAULT 'allow',
  ADD COLUMN IF NOT EXISTS action_keys text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz;
ALTER TABLE public.platform_access_grants DROP CONSTRAINT IF EXISTS platform_access_grants_effect_check;
ALTER TABLE public.platform_access_grants ADD CONSTRAINT platform_access_grants_effect_check CHECK (effect IN ('allow','deny'));
ALTER TABLE public.platform_access_grants DROP CONSTRAINT IF EXISTS platform_access_grants_action_keys_check;
ALTER TABLE public.platform_access_grants ADD CONSTRAINT platform_access_grants_action_keys_check CHECK (
  action_keys <@ ARRAY['view','create','edit','validate','reject','cancel','archive','export','admin','share']::text[]
);
UPDATE public.platform_access_grants SET action_keys = ARRAY(
  SELECT DISTINCT action_name FROM unnest(
    CASE access_level WHEN 'admin' THEN ARRAY['view','create','edit','admin']::text[]
      WHEN 'edit' THEN ARRAY['view','create','edit']::text[] ELSE ARRAY['view']::text[] END
    || CASE WHEN can_export THEN ARRAY['export']::text[] ELSE ARRAY[]::text[] END
    || CASE WHEN can_share THEN ARRAY['share']::text[] ELSE ARRAY[]::text[] END
  ) action_name
) WHERE cardinality(action_keys) = 0;

CREATE OR REPLACE FUNCTION public.normalize_platform_access_grant_actions()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public
AS $function$
BEGIN
  NEW.effect := lower(btrim(COALESCE(NEW.effect, 'allow')));
  IF cardinality(COALESCE(NEW.action_keys, ARRAY[]::text[])) = 0 THEN
    NEW.action_keys := ARRAY(
      SELECT DISTINCT action_name FROM unnest(
        CASE NEW.access_level WHEN 'admin' THEN ARRAY['view','create','edit','admin']::text[]
          WHEN 'edit' THEN ARRAY['view','create','edit']::text[] ELSE ARRAY['view']::text[] END
        || CASE WHEN NEW.can_export THEN ARRAY['export']::text[] ELSE ARRAY[]::text[] END
        || CASE WHEN NEW.can_share THEN ARRAY['share']::text[] ELSE ARRAY[]::text[] END
      ) action_name
    );
  END IF;
  RETURN NEW;
END
$function$;
DROP TRIGGER IF EXISTS normalize_platform_access_grant_actions ON public.platform_access_grants;
CREATE TRIGGER normalize_platform_access_grant_actions
BEFORE INSERT OR UPDATE OF effect, action_keys, access_level, can_export, can_share
ON public.platform_access_grants FOR EACH ROW EXECUTE FUNCTION public.normalize_platform_access_grant_actions();
REVOKE ALL ON FUNCTION public.normalize_platform_access_grant_actions() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.has_platform_access(target_organization_id uuid, target_module text, target_submodule text, target_action text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off
AS $function$
DECLARE
  actor_user uuid := auth.uid(); actor_employee uuid;
  normalized_module text := lower(NULLIF(btrim(target_module), ''));
  normalized_submodule text := lower(NULLIF(btrim(target_submodule), ''));
  normalized_action text := lower(NULLIF(btrim(target_action), ''));
  matching_deny boolean; matching_allow boolean;
BEGIN
  IF actor_user IS NULL OR target_organization_id IS NULL OR normalized_module IS NULL
     OR normalized_action NOT IN ('view','create','edit','validate','reject','cancel','archive','export','admin','share') THEN
    RETURN false;
  END IF;
  IF NOT public.is_organization_member(target_organization_id) THEN RETURN false; END IF;
  SELECT employee.id INTO actor_employee FROM public.hr_employees employee
    WHERE employee.organization_id = target_organization_id AND employee.user_id = actor_user LIMIT 1;
  WITH matching AS (
    SELECT grant_row.effect FROM public.platform_access_grants grant_row
    WHERE grant_row.organization_id = target_organization_id
      AND lower(grant_row.module_key) = normalized_module
      AND (grant_row.user_id = actor_user OR grant_row.employee_id = actor_employee)
      AND (normalized_submodule IS NULL OR cardinality(grant_row.submodule_keys) = 0
        OR normalized_submodule = ANY (ARRAY(SELECT lower(item) FROM unnest(grant_row.submodule_keys) item)))
      AND normalized_action = ANY (ARRAY(SELECT lower(item) FROM unnest(grant_row.action_keys) item))
      AND grant_row.status = 'active' AND grant_row.suspended_at IS NULL AND grant_row.archived_at IS NULL
      AND grant_row.starts_at <= statement_timestamp()
      AND (grant_row.ends_at IS NULL OR grant_row.ends_at > statement_timestamp())
  )
  SELECT COALESCE(bool_or(effect = 'deny'), false), COALESCE(bool_or(effect = 'allow'), false)
  INTO matching_deny, matching_allow FROM matching;
  IF matching_deny THEN RETURN false; END IF;
  RETURN matching_allow;
END
$function$;
REVOKE ALL ON FUNCTION public.has_platform_access(uuid,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_platform_access(uuid,text,text,text) TO authenticated, service_role;

ALTER TABLE public.platform_access_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_access_grants FROM anon, authenticated;
DROP POLICY IF EXISTS platform_access_grants_tenant_delete ON public.platform_access_grants;
DROP POLICY IF EXISTS platform_access_grants_tenant_insert ON public.platform_access_grants;
DROP POLICY IF EXISTS platform_access_grants_tenant_select ON public.platform_access_grants;
DROP POLICY IF EXISTS platform_access_grants_tenant_update ON public.platform_access_grants;
DROP POLICY IF EXISTS platform_access_grants_scoped_select ON public.platform_access_grants;
CREATE POLICY platform_access_grants_scoped_select ON public.platform_access_grants FOR SELECT TO authenticated
USING (
  public.has_organization_role(organization_id, ARRAY['owner','admin'])
  OR (public.is_organization_member(organization_id)
    AND (user_id = auth.uid() OR employee_id = public.current_hr_employee_id(organization_id)))
);
-- Direct Data API mutation is intentionally absent. A future audited server
-- workflow using service_role must own grant creation/review/revocation.
GRANT SELECT ON TABLE public.platform_access_grants TO authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM authenticator, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM authenticator, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM authenticator, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;

COMMIT;
