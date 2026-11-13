-- ONEPILOT V17 SUPERADMIN FOUNDATION S1 - CANDIDATE ONLY.
-- NEVER APPLIED TO THE LINKED OR REMOTE PROJECT DURING S1.
-- Proposed future migration: 20260909001000_superadmin_foundation.sql
-- Preconditions: exact project identity, private T0 backup, restored clone proof,
-- explicit GO SUPERADMIN FOUNDATION, and confirmation that both target objects
-- and the RPC are absent. This file contains no Founder identity or secret.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $preflight$
BEGIN
  IF to_regclass('auth.users') IS NULL
     OR to_regclass('public.organizations') IS NULL
     OR to_regclass('public.organization_members') IS NULL THEN
    RAISE EXCEPTION 'SUPERADMIN_FOUNDATION_PREREQUISITE_MISSING';
  END IF;
  IF to_regclass('public.platform_superadmins') IS NOT NULL
     OR to_regclass('public.authorization_audit_logs') IS NOT NULL
     OR to_regprocedure('public.is_platform_superadmin()') IS NOT NULL THEN
    RAISE EXCEPTION 'SUPERADMIN_FOUNDATION_ALREADY_OR_PARTIALLY_PRESENT_REVIEW_REQUIRED';
  END IF;
END
$preflight$;

-- Add the lifecycle fields already understood by the current server guard.
ALTER TABLE public.organization_members
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  ADD COLUMN IF NOT EXISTS ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz;

ALTER TABLE public.organization_members
  DROP CONSTRAINT IF EXISTS organization_members_status_check;
ALTER TABLE public.organization_members
  ADD CONSTRAINT organization_members_status_check
  CHECK (status IN ('active', 'suspended', 'revoked'));
ALTER TABLE public.organization_members
  DROP CONSTRAINT IF EXISTS organization_members_dates_check;
ALTER TABLE public.organization_members
  ADD CONSTRAINT organization_members_dates_check
  CHECK (ends_at IS NULL OR ends_at > starts_at);

CREATE TABLE public.platform_superadmins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active',
  starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  ends_at timestamptz,
  suspended_at timestamptz,
  revoked_at timestamptz,
  reason text NOT NULL,
  approved_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  governance_context text NOT NULL DEFAULT 'distinct_approver',
  t0_reference text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  CONSTRAINT platform_superadmins_status_check
    CHECK (status IN ('active', 'suspended', 'revoked')),
  CONSTRAINT platform_superadmins_dates_check
    CHECK (ends_at IS NULL OR ends_at > starts_at),
  CONSTRAINT platform_superadmins_reason_check
    CHECK (length(btrim(reason)) >= 8),
  CONSTRAINT platform_superadmins_approval_context_check CHECK (
    (approved_by <> user_id AND governance_context = 'distinct_approver')
    OR (approved_by = user_id AND governance_context = 'dev_founder_self_approval')
  ),
  CONSTRAINT platform_superadmins_t0_reference_check
    CHECK (length(btrim(t0_reference)) >= 8),
  CONSTRAINT platform_superadmins_state_check CHECK (
    (status = 'active' AND suspended_at IS NULL AND revoked_at IS NULL)
    OR (status = 'suspended' AND suspended_at IS NOT NULL AND revoked_at IS NULL)
    OR (status = 'revoked' AND revoked_at IS NOT NULL)
  )
);

CREATE INDEX platform_superadmins_status_window_idx
  ON public.platform_superadmins (status, starts_at, ends_at)
  WHERE suspended_at IS NULL AND revoked_at IS NULL;
CREATE INDEX platform_superadmins_approved_by_idx
  ON public.platform_superadmins (approved_by, created_at DESC);

CREATE TABLE public.authorization_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  target_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  module_key text NOT NULL,
  submodule_key text,
  action_key text NOT NULL,
  resource_type text,
  resource_id uuid,
  decision text NOT NULL,
  reason text NOT NULL,
  decision_source text NOT NULL,
  request_id text,
  session_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT authorization_audit_logs_decision_check
    CHECK (decision IN ('allow', 'deny')),
  CONSTRAINT authorization_audit_logs_decision_source_check
    CHECK (decision_source IN (
      'grant', 'membership_role', 'platform_superadmin',
      'role_simulation', 'system'
    )),
  CONSTRAINT authorization_audit_logs_module_key_check
    CHECK (length(btrim(module_key)) > 0),
  CONSTRAINT authorization_audit_logs_action_key_check
    CHECK (length(btrim(action_key)) > 0),
  CONSTRAINT authorization_audit_logs_reason_check
    CHECK (length(btrim(reason)) > 0)
);

CREATE INDEX authorization_audit_logs_occurred_at_idx
  ON public.authorization_audit_logs (occurred_at DESC);
CREATE INDEX authorization_audit_logs_user_idx
  ON public.authorization_audit_logs (user_id, occurred_at DESC);
CREATE INDEX authorization_audit_logs_target_user_idx
  ON public.authorization_audit_logs (target_user_id, occurred_at DESC);
CREATE INDEX authorization_audit_logs_organization_idx
  ON public.authorization_audit_logs (organization_id, occurred_at DESC);

CREATE FUNCTION public.prevent_authorization_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
BEGIN
  RAISE EXCEPTION 'AUTHORIZATION_AUDIT_LOG_IMMUTABLE' USING ERRCODE = '42501';
END
$function$;

CREATE TRIGGER prevent_authorization_audit_mutation
BEFORE UPDATE OR DELETE ON public.authorization_audit_logs
FOR EACH ROW EXECUTE FUNCTION public.prevent_authorization_audit_mutation();

CREATE FUNCTION public.enforce_platform_superadmin_transition()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
BEGIN
  IF NEW.user_id <> OLD.user_id OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'PLATFORM_SUPERADMIN_IDENTITY_OR_PROVENANCE_IMMUTABLE'
      USING ERRCODE = '42501';
  END IF;
  IF OLD.status = 'revoked' AND NEW.status <> 'revoked' THEN
    RAISE EXCEPTION 'PLATFORM_SUPERADMIN_REVOCATION_IS_TERMINAL'
      USING ERRCODE = '42501';
  END IF;
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END
$function$;

CREATE TRIGGER enforce_platform_superadmin_transition
BEFORE UPDATE ON public.platform_superadmins
FOR EACH ROW EXECUTE FUNCTION public.enforce_platform_superadmin_transition();

CREATE FUNCTION public.audit_platform_superadmin_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $function$
DECLARE
  source_row public.platform_superadmins%ROWTYPE;
  transition_action text;
BEGIN
  source_row := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  transition_action := CASE
    WHEN TG_OP = 'INSERT' THEN 'activate'
    WHEN TG_OP = 'DELETE' THEN 'activation_rollback'
    WHEN NEW.status = 'suspended' AND OLD.status <> 'suspended' THEN 'suspend'
    WHEN NEW.status = 'active' AND OLD.status = 'suspended' THEN 'restore'
    WHEN NEW.status = 'revoked' AND OLD.status <> 'revoked' THEN 'revoke'
    ELSE 'update'
  END;

  INSERT INTO public.authorization_audit_logs (
    user_id, target_user_id, module_key, submodule_key, action_key,
    resource_type, resource_id, decision, reason, decision_source,
    request_id, session_id, metadata
  ) VALUES (
    auth.uid(), source_row.user_id, 'workspace', 'platform superadmin',
    transition_action, 'platform_superadmin', source_row.user_id,
    'allow', source_row.reason, 'system',
    NULLIF(current_setting('request.header.x-request-id', true), ''),
    NULLIF(current_setting('request.jwt.claim.session_id', true), ''),
    jsonb_build_object(
      'database_role', current_user,
      'approved_by', source_row.approved_by,
      'governance_context', source_row.governance_context,
      't0_reference', source_row.t0_reference,
      'status', source_row.status,
      'starts_at', source_row.starts_at,
      'ends_at', source_row.ends_at,
      'suspended_at', source_row.suspended_at,
      'revoked_at', source_row.revoked_at
    )
  );
  RETURN source_row;
END
$function$;

CREATE TRIGGER audit_platform_superadmin_transition
AFTER INSERT OR UPDATE OR DELETE ON public.platform_superadmins
FOR EACH ROW EXECUTE FUNCTION public.audit_platform_superadmin_transition();

CREATE FUNCTION public.is_platform_superadmin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.platform_superadmins AS platform_admin
      WHERE platform_admin.user_id = auth.uid()
        AND platform_admin.status = 'active'
        AND platform_admin.suspended_at IS NULL
        AND platform_admin.revoked_at IS NULL
        AND platform_admin.starts_at <= statement_timestamp()
        AND (platform_admin.ends_at IS NULL OR platform_admin.ends_at > statement_timestamp())
    )
$function$;

ALTER TABLE public.platform_superadmins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_superadmins FORCE ROW LEVEL SECURITY;
ALTER TABLE public.authorization_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authorization_audit_logs FORCE ROW LEVEL SECURITY;

-- Contract every new object's ACL explicitly because the current remote
-- postgres defaults grant broad rights to Data API roles.
REVOKE ALL ON TABLE public.platform_superadmins
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.authorization_audit_logs
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.authorization_audit_logs TO service_role;

REVOKE ALL ON FUNCTION public.prevent_authorization_audit_mutation()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.enforce_platform_superadmin_transition()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.audit_platform_superadmin_transition()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_platform_superadmin()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_platform_superadmin()
  TO authenticated, service_role;

COMMENT ON TABLE public.platform_superadmins IS
  'Audited platform-wide operator registry. Separate from organization membership and profiles.role.';
COMMENT ON TABLE public.authorization_audit_logs IS
  'Append-oriented authorization decisions and privileged registry transitions.';
COMMENT ON FUNCTION public.is_platform_superadmin() IS
  'Returns current auth.uid platform-superadmin state; no caller-supplied subject.';

COMMIT;
