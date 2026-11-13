-- QA ONLY. Apply only through the reviewed transaction runner. No Auth mutation.
DO $preflight$
BEGIN
  IF current_database() <> 'p6one_business_completion_20261012a'
     OR current_setting('server_version_num')::integer <> 170006 THEN
    RAISE EXCEPTION 'MFA_GUARD_QA_TARGET_REQUIRED';
  END IF;
  IF current_user <> 'postgres'
     OR to_regprocedure('public.p6one_mfa_recovery_guard()') IS NOT NULL
     OR to_regclass('p6one_admin.mfa_recovery_quarantines') IS NOT NULL
     OR to_regclass('p6one_admin.mfa_recovery_audit_events') IS NOT NULL THEN
    RAISE EXCEPTION 'MFA_GUARD_UNEXPECTED_EXISTING_STATE';
  END IF;
END
$preflight$;

-- Reuse the existing private Admin schema owned by postgres. No new schema
-- USAGE grant or database CREATE privilege is needed. No business master.
CREATE TABLE p6one_admin.mfa_recovery_quarantines (
  subject_id uuid PRIMARY KEY REFERENCES auth.users(id),
  request_id uuid NOT NULL UNIQUE,
  context_tenant_id uuid,
  state text NOT NULL CHECK (state IN (
    'MFA_RECOVERY_QUARANTINE', 'MFA_REENROLLMENT_REQUIRED',
    'MFA_RECOVERY_COMPLETED', 'MFA_RECOVERY_CANCELLED',
    'MFA_RECOVERY_EXPIRED', 'MFA_RECOVERY_RECONCILIATION_REQUIRED'
  )),
  quarantined_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  revoked_factor_id uuid NOT NULL,
  replacement_factor_id uuid,
  completed_session_id uuid,
  completed_at timestamptz,
  permissions_verification_reference text,
  CHECK (state <> 'MFA_RECOVERY_COMPLETED' OR (
    completed_at IS NOT NULL AND completed_at >= quarantined_at
    AND completed_session_id IS NOT NULL AND replacement_factor_id IS NOT NULL
    AND replacement_factor_id <> revoked_factor_id
    AND permissions_verification_reference IS NOT NULL
    AND length(btrim(permissions_verification_reference)) > 0
  ))
);
ALTER TABLE p6one_admin.mfa_recovery_quarantines ENABLE ROW LEVEL SECURITY;

CREATE TABLE p6one_admin.mfa_recovery_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  event text NOT NULL CHECK (event IN (
    'QUARANTINE_ENFORCED', 'REVOCATION_INTENT', 'FACTOR_REVOCATION_CONFIRMED',
    'RECONCILIATION_REQUIRED', 'REENROLLMENT_VERIFIED', 'RECOVERY_COMPLETED',
    'RECOVERY_CANCELLED', 'CHALLENGE_EXPIRED', 'CHALLENGE_CONSUMED'
  )),
  -- Controlled evidence reference only. No free-form provider payload or secret.
  evidence_reference text NOT NULL CHECK (length(btrim(evidence_reference)) BETWEEN 1 AND 200)
);
ALTER TABLE p6one_admin.mfa_recovery_audit_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX mfa_recovery_audit_request_idx
  ON p6one_admin.mfa_recovery_audit_events(request_id, occurred_at);
CREATE TRIGGER mfa_recovery_audit_immutable
BEFORE UPDATE OR DELETE ON p6one_admin.mfa_recovery_audit_events
FOR EACH ROW EXECUTE FUNCTION public.prevent_authorization_audit_mutation();
CREATE TRIGGER mfa_recovery_audit_no_truncate
BEFORE TRUNCATE ON p6one_admin.mfa_recovery_audit_events
FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_authorization_audit_mutation();

-- Fixture phase only: reject any current or historical platform authority target.
-- No grant on this private trigger function; it cannot reset or change Auth.
CREATE FUNCTION p6one_admin.mfa_recovery_reject_founder_target()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $body$
BEGIN
  IF EXISTS (SELECT 1 FROM public.platform_superadmins p WHERE p.user_id=NEW.subject_id) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='MFA_QA_FIXTURE_ONLY';
  END IF;
  RETURN NEW;
END
$body$;
CREATE TRIGGER mfa_recovery_fixture_only
BEFORE INSERT OR UPDATE ON p6one_admin.mfa_recovery_quarantines
FOR EACH ROW EXECUTE FUNCTION p6one_admin.mfa_recovery_reject_founder_target();

-- DEFINER is necessary ONLY to read the private quarantine/session/factor state.
-- Zero arguments, zero DML, no dynamic SQL, fixed paths, no arbitrary target.
CREATE FUNCTION public.p6one_mfa_recovery_guard()
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog AS $guard$
DECLARE
  v_subject uuid;
  v_claims jsonb;
  v_session uuid;
  v_quarantine p6one_admin.mfa_recovery_quarantines%ROWTYPE;
BEGIN
  IF current_database() <> 'p6one_business_completion_20261012a' THEN
    RAISE EXCEPTION USING ERRCODE='PT403', MESSAGE='MFA_RECOVERY_ACCESS_DENIED';
  END IF;
  v_claims := auth.jwt();
  v_subject := auth.uid();
  IF v_subject IS NULL THEN
    IF v_claims->>'role' = 'authenticated' THEN
      RAISE EXCEPTION USING ERRCODE='PT403', MESSAGE='MFA_RECOVERY_ACCESS_DENIED';
    END IF;
    -- Retain existing anon/service behavior; this is NOT an authorization grant.
    RETURN;
  END IF;
  SELECT q.* INTO v_quarantine
    FROM p6one_admin.mfa_recovery_quarantines q WHERE q.subject_id=v_subject;
  IF NOT FOUND THEN RETURN; END IF;

  -- Cancelled/expired/ambiguous recovery NEVER restores access automatically.
  IF v_quarantine.state IS DISTINCT FROM 'MFA_RECOVERY_COMPLETED'
     OR v_quarantine.completed_at IS NULL
     OR v_quarantine.completed_at < v_quarantine.quarantined_at
     OR v_quarantine.completed_session_id IS NULL
     OR v_quarantine.replacement_factor_id IS NULL
     OR v_quarantine.replacement_factor_id = v_quarantine.revoked_factor_id
     OR COALESCE(length(btrim(v_quarantine.permissions_verification_reference)),0)=0
     OR v_claims->>'aal' IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION USING ERRCODE='PT403', MESSAGE='MFA_RECOVERY_ACCESS_DENIED';
  END IF;
  v_session := NULLIF(v_claims->>'session_id','')::uuid;
  -- Old JWTs remain blocked even if their signature/exp is still valid.
  -- New access must correspond to the actual verified replacement factor.
  IF v_session IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.sessions s JOIN auth.mfa_factors f ON f.id=s.factor_id
    WHERE s.id=v_session AND s.user_id=v_subject
      AND s.created_at > v_quarantine.quarantined_at
      AND s.aal::text='aal2'
      AND f.id=v_quarantine.replacement_factor_id
      AND f.user_id=v_subject AND f.status::text='verified'
  ) OR EXISTS (
    SELECT 1 FROM auth.mfa_factors f
    WHERE f.id=v_quarantine.revoked_factor_id AND f.user_id=v_subject
  ) THEN
    RAISE EXCEPTION USING ERRCODE='PT403', MESSAGE='MFA_RECOVERY_ACCESS_DENIED';
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- Do not reveal account, tenant, recovery existence, factor or internal errors.
  RAISE EXCEPTION USING ERRCODE='PT403', MESSAGE='MFA_RECOVERY_ACCESS_DENIED';
END
$guard$;
ALTER FUNCTION public.p6one_mfa_recovery_guard() OWNER TO postgres;

-- Fail rather than silently changing defaults/PUBLIC/service_role privileges.
DO $acl$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p,
      LATERAL aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) a
    WHERE p.oid='public.p6one_mfa_recovery_guard()'::regprocedure AND a.grantee=0
  ) THEN RAISE EXCEPTION 'MFA_GUARD_PUBLIC_DEFAULT_FORBIDDEN'; END IF;
  IF has_table_privilege('anon','p6one_admin.mfa_recovery_quarantines','SELECT,INSERT,UPDATE,DELETE')
     OR has_table_privilege('authenticated','p6one_admin.mfa_recovery_quarantines','SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'MFA_GUARD_PRIVATE_TABLES_REQUIRED';
  END IF;
END
$acl$;
GRANT EXECUTE ON FUNCTION public.p6one_mfa_recovery_guard() TO anon, authenticated;

COMMENT ON FUNCTION public.p6one_mfa_recovery_guard() IS
  'QA-only pre-request deny gate. Reads current Auth subject only. No DML/reset/authorization grant.';

-- INSTALLATION ONLY. No ALTER ROLE, no change of business RLS/grants/Auth.
-- PostgREST 14.12 ignores database-only GUCs. Hook activation is a separate
-- blocked step until the DB-scoped technical-role setting is authorized.
NOTIFY pgrst, 'reload schema';
