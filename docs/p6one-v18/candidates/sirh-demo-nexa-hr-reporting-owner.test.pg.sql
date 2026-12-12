\set ON_ERROR_STOP on
-- Disposable PostgreSQL fixture only. Invoke with psql --file pointing to this file (and never against DEMO).
SELECT to_regclass('public.organizations') IS NULL AND inet_server_addr() IS NULL AS disposable \gset
\if :disposable
\else
  \quit 3
\endif

ALTER SCHEMA auth RENAME TO untouched_auth;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid, email text, email_confirmed_at timestamptz, deleted_at timestamptz, banned_until timestamptz);
CREATE TABLE auth.mfa_factors(user_id uuid, status text);
CREATE TABLE public.organizations(id uuid, slug text);
CREATE TABLE public.profiles(id uuid);
CREATE TABLE public.organization_members(organization_id uuid, user_id uuid, role text, status text, starts_at timestamptz, ends_at timestamptz, suspended_at timestamptz, revoked_at timestamptz);
CREATE TABLE public.canonical_access_grants(id uuid DEFAULT gen_random_uuid(), organization_id uuid, user_id uuid, module_key text, permission_key text, scope_key text, scope_id uuid, effect text, starts_at timestamptz DEFAULT statement_timestamp(), ends_at timestamptz, reason text, revoked_at timestamptz);
CREATE TABLE public.canonical_audit_events(organization_id uuid, action_key text, target_type text, target_id uuid, result text, metadata jsonb);
CREATE SCHEMA p6one_delivery;
CREATE FUNCTION p6one_delivery.require_hr_audit_access(uuid,boolean) RETURNS void LANGUAGE sql AS 'SELECT NULL::void';
GRANT USAGE ON SCHEMA auth, p6one_delivery TO postgres;
GRANT SELECT, UPDATE ON ALL TABLES IN SCHEMA auth, public TO postgres;
GRANT INSERT ON public.canonical_access_grants, public.canonical_audit_events TO postgres;

INSERT INTO public.organizations VALUES ('d3600000-0000-4000-8002-000000000001','nexa-conseil');
INSERT INTO auth.users VALUES ('e3600000-0000-4000-8002-000000000001','nexa-conseil.owner@demo360.example.test',now(),NULL,NULL);
INSERT INTO auth.mfa_factors VALUES ('e3600000-0000-4000-8002-000000000001','verified');
INSERT INTO public.profiles VALUES ('e3600000-0000-4000-8002-000000000001');
INSERT INTO public.organization_members VALUES ('d3600000-0000-4000-8002-000000000001','e3600000-0000-4000-8002-000000000001','owner','active',now(),NULL,NULL,NULL);
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,reason)
  VALUES ('d3600000-0000-4000-8002-000000000001','e3600000-0000-4000-8002-000000000009','resources','READ','hr.skills','d3600000-0000-4000-8002-000000000001','allow','ASTERIA reader comparator');

SET ROLE postgres;
SET p6one.demo360_target_project_ref = 'rstazhtzkfftspusooqc';
\ir sirh-demo-nexa-hr-reporting-owner.sql
\ir sirh-demo-nexa-hr-reporting-owner.sql

DO $assert$
BEGIN
  IF (SELECT count(*) FROM public.canonical_access_grants WHERE revoked_at IS NULL AND module_key='resources' AND permission_key='READ' AND scope_key='reporting' AND scope_id=organization_id AND ends_at IS NULL) <> 1
    OR (SELECT count(*) FROM public.canonical_access_grants WHERE scope_key='reporting') <> 1
    OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.synthetic_hr_reporting.provisioned') <> 1
  THEN RAISE EXCEPTION 'CREATE_NOT_EXACT_OR_IDEMPOTENT'; END IF;
END $assert$;

SELECT set_config('p6one.v112_nexa_reporting_grant_id',(SELECT target_id::text FROM public.canonical_audit_events WHERE action_key='admin.synthetic_hr_reporting.provisioned'),false) AS receipt \gset
\ir sirh-demo-nexa-hr-reporting-owner-rollback.sql
\ir sirh-demo-nexa-hr-reporting-owner-rollback.sql

DO $assert$
BEGIN
  IF (SELECT count(*) FROM public.canonical_access_grants WHERE revoked_at IS NOT NULL AND scope_key='reporting') <> 1
    OR (SELECT count(*) FROM public.canonical_access_grants WHERE revoked_at IS NULL AND reason='ASTERIA reader comparator') <> 1
    OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.synthetic_hr_reporting.revoked') <> 1
    OR (SELECT count(*) FROM public.canonical_access_grants) <> 2
  THEN RAISE EXCEPTION 'ROLLBACK_NOT_EXACT_OR_IDEMPOTENT'; END IF;
END $assert$;

\echo PASS exact permanent grant, idempotent audit and revocation, unrelated ASTERIA comparator preserved
