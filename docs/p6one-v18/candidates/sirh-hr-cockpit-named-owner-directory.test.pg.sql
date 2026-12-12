\set ON_ERROR_STOP on
-- Disposable PostgreSQL fixture only.
DO $$ BEGIN IF to_regclass('public.hr_employees') IS NOT NULL OR inet_server_addr() IS NOT NULL
  THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF; END $$;

ALTER SCHEMA auth RENAME TO untouched_auth;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.actor',true),'')::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('aal',current_setting('test.aal',true))$$;
GRANT USAGE ON SCHEMA auth TO postgres, authenticated;
CREATE SCHEMA p6one_session_read;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql STABLE AS $$SELECT CASE WHEN current_setting('test.active',true)='yes' THEN auth.uid() END$$;
GRANT USAGE ON SCHEMA p6one_session_read TO postgres;

SET ROLE postgres;
CREATE ROLE p6one_hr_reporting_reader NOLOGIN NOBYPASSRLS;
GRANT p6one_hr_reporting_reader TO postgres WITH SET TRUE;

CREATE TABLE public.hr_employees(id uuid,organization_id uuid,employee_number text,first_name text,last_name text,employment_status text,is_active boolean,personal_email text);
CREATE TABLE public.canonical_access_grants(organization_id uuid,user_id uuid,module_key text,permission_key text,scope_key text,scope_id uuid,effect text,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz);

CREATE FUNCTION public.current_organization_role(uuid) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN $1::text = current_setting('test.tenant',true) THEN current_setting('test.role',true) END
$$;
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULL::uuid$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT 'tenant',uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT public.current_organization_role($1) IS NOT NULL AND ($4 <> 'reporting' OR current_setting('test.reporting',true) = 'yes')
$$;

ALTER TABLE public.hr_employees ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.hr_employees TO authenticated;
GRANT SELECT (id,organization_id,employee_number,first_name,last_name,employment_status,is_active) ON public.hr_employees TO p6one_hr_reporting_reader;
CREATE POLICY hr_named_administrator_or_self_read ON public.hr_employees FOR SELECT TO authenticated
  USING (current_organization_role(organization_id) = 'tenant_admin');
CREATE POLICY hr_reporting_reader_scope ON public.hr_employees FOR SELECT TO p6one_hr_reporting_reader
  USING (current_organization_role(organization_id) IN ('tenant_owner','tenant_admin'));

INSERT INTO public.hr_employees VALUES
 ('a0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001','EMP-1','Local','RH','active',true,'sensitive@example.test'),
 ('a0000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-000000000002','EMP-2','Other','RH','active',true,'other@example.test');
INSERT INTO public.canonical_access_grants VALUES
 ('d0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','resources','READ','reporting',NULL,'allow',now(),NULL,NULL);

GRANT CREATE ON SCHEMA public TO p6one_hr_reporting_reader;
SET ROLE p6one_hr_reporting_reader;
CREATE VIEW public.p6_hr_safe_directory WITH (security_barrier=true) AS
SELECT id, organization_id, employee_number, first_name, last_name, employment_status, is_active
FROM public.hr_employees WHERE public.current_organization_role(organization_id) <> 'tenant_owner'
  OR id = public.current_hr_employee_id(organization_id);
GRANT SELECT ON public.p6_hr_safe_directory TO authenticated;
SET ROLE postgres;
REVOKE CREATE ON SCHEMA public FROM p6one_hr_reporting_reader;

SET p6one.demo360_target_project_ref = 'rstazhtzkfftspusooqc';
\ir sirh-hr-cockpit-named-owner-directory.sql

SET test.actor = 'b0000000-0000-4000-8000-000000000001';
SET test.tenant = 'd0000000-0000-4000-8000-000000000001';
SET test.role = 'tenant_owner';
SET test.aal = 'aal2';
SET test.active = 'yes';
SET test.reporting = 'yes';
SET ROLE authenticated;
DO $$ BEGIN IF (SELECT count(*) FROM public.p6_hr_safe_directory) <> 0
 OR has_schema_privilege('authenticated','p6one_hr_cockpit_private','USAGE')
 THEN RAISE EXCEPTION 'WILDCARD_OR_HELPER_MUST_BE_DENIED'; END IF; END $$;

SET ROLE postgres;
UPDATE public.canonical_access_grants SET scope_id = organization_id;
SET ROLE authenticated;
DO $$ BEGIN IF (SELECT array_agg(employee_number) FROM public.p6_hr_safe_directory) IS DISTINCT FROM ARRAY['EMP-1']
 OR (SELECT count(*) FROM public.hr_employees) <> 0
 OR (SELECT count(*) FROM information_schema.columns WHERE table_name='p6_hr_safe_directory') <> 7
 THEN RAISE EXCEPTION 'EXACT_READ_OR_RAW_BOUNDARY_FAILED'; END IF; END $$;

SET test.aal = 'aal1';
DO $$ BEGIN IF EXISTS(SELECT FROM public.p6_hr_safe_directory) THEN RAISE EXCEPTION 'AAL1_DENIED'; END IF; END $$;
SET test.aal = 'aal2';
SET test.active = 'no';
DO $$ BEGIN IF EXISTS(SELECT FROM public.p6_hr_safe_directory) THEN RAISE EXCEPTION 'EXPIRED_SESSION_DENIED'; END IF; END $$;
SET test.active = 'yes';
SET test.reporting = 'no';
DO $$ BEGIN IF EXISTS(SELECT FROM public.p6_hr_safe_directory) THEN RAISE EXCEPTION 'CANONICAL_DENY_WINS'; END IF; END $$;
SET test.reporting = 'yes';
SET test.role = 'tenant_admin';
DO $$ BEGIN IF (SELECT count(*) FROM public.p6_hr_safe_directory) <> 1 THEN RAISE EXCEPTION 'LEGACY_ADMIN'; END IF; END $$;
SET test.role = 'tenant_owner';

SET ROLE postgres;
UPDATE public.canonical_access_grants SET revoked_at = statement_timestamp();
SET ROLE authenticated;
DO $$ BEGIN IF EXISTS(SELECT FROM public.p6_hr_safe_directory) THEN RAISE EXCEPTION 'REVOKED_DENIED'; END IF; END $$;
SET ROLE postgres;
UPDATE public.canonical_access_grants SET revoked_at = NULL;
\ir sirh-hr-cockpit-named-owner-directory-rollback.sql
SET ROLE authenticated;
DO $$ BEGIN IF EXISTS(SELECT FROM public.p6_hr_safe_directory) THEN RAISE EXCEPTION 'RESTORED_OLD_OWNER_FILTER'; END IF; END $$;
\echo PASS named owner, same tenant, MFA, active session, canonical deny, revoked grant, raw HR protected, rollback
