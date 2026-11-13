-- Explicit trusted installation input; no database-name inference/default.
DO $$ BEGIN
 IF current_user<>'postgres' OR current_database()<>'__DATABASE__'
 OR to_regclass('p6one_admin.mfa_recovery_requests') IS NOT NULL THEN
  RAISE EXCEPTION 'MFA_PRODUCTION_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS p6one_admin AUTHORIZATION postgres;
CREATE TABLE p6one_admin.mfa_recovery_deployment (
 singleton boolean PRIMARY KEY CHECK(singleton), environment text NOT NULL CHECK(environment='production'),
 database_name text NOT NULL, auth_origin text NOT NULL CHECK(auth_origin ~ '^https://'),
 delay_seconds integer NOT NULL CHECK(delay_seconds=86400),
 audit_retention_days integer NOT NULL CHECK(audit_retention_days BETWEEN 1 AND 3650),
 legal_hold boolean NOT NULL DEFAULT false, policy_version text NOT NULL CHECK(policy_version='mfa-production-v1')
);
INSERT INTO p6one_admin.mfa_recovery_deployment VALUES
 (true,'production','__DATABASE__','__AUTH_ORIGIN__',86400,__RETENTION_DAYS__,false,'mfa-production-v1');
CREATE FUNCTION p6one_admin.mfa_recovery_now() RETURNS timestamptz
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT clock_timestamp() $$;
CREATE FUNCTION p6one_admin.mfa_recovery_deployment_valid() RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT coalesce((SELECT environment='production' AND database_name=current_database()
 AND delay_seconds=86400 AND policy_version='mfa-production-v1' FROM p6one_admin.mfa_recovery_deployment WHERE singleton),false)
$$;
CREATE FUNCTION p6one_admin.mfa_recovery_assert_deployment() RETURNS void
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ BEGIN
 IF NOT p6one_admin.mfa_recovery_deployment_valid() THEN
 RAISE EXCEPTION USING ERRCODE='PT503',MESSAGE='RECOVERY_SERVICE_UNAVAILABLE'; END IF;
END $$;
CREATE FUNCTION p6one_admin.mfa_recovery_deployment_evidence() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('database',database_name,'environment',environment,'delay_seconds',delay_seconds,
 'auth_origin',auth_origin,'policy_version',policy_version,
 'guard_hook',CASE WHEN current_setting('pgrst.db_pre_request',true)='public.p6one_mfa_recovery_guard'
 THEN 'public.p6one_mfa_recovery_guard' ELSE null END,
 'rate_limit_enforced',to_regprocedure('p6one_admin.mfa_recovery_attempt(uuid,text)') IS NOT NULL)
 FROM p6one_admin.mfa_recovery_deployment WHERE singleton AND database_name=current_database()
$$;
