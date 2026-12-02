\set ON_ERROR_STOP on
-- Run only against an empty disposable postgres:17.6 database.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE ROLE fixture_ops NOLOGIN;
CREATE TABLE public.canonical_access_grants(id integer);
CREATE TABLE public.platform_access_grants(id integer);
CREATE TABLE public.project_financial_periods(id integer);
CREATE TABLE public.finance_billing_document_drafts(id integer);
CREATE TABLE public.finance_billing_document_draft_lines(id integer);
CREATE TABLE public.unrelated_fixture(id integer);
ALTER TABLE public.canonical_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_financial_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_billing_document_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_billing_document_draft_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY ordinary_read ON public.project_financial_periods FOR SELECT TO authenticated USING (true);
CREATE POLICY ordinary_insert ON public.project_financial_periods FOR INSERT TO authenticated WITH CHECK (id > 0);
INSERT INTO public.project_financial_periods VALUES (1);
GRANT ALL ON public.canonical_access_grants, public.platform_access_grants, public.project_financial_periods TO anon, authenticated, service_role;
GRANT TRUNCATE ON public.unrelated_fixture TO fixture_ops;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT TRUNCATE ON TABLES TO authenticated;

CREATE TEMP TABLE acl_before AS
SELECT c.oid AS relid, a.* FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a WHERE n.nspname = 'public';
CREATE TEMP TABLE default_before AS SELECT * FROM pg_default_acl;

\ir demo-finance-truncate-acl.sql

DO $proof$
DECLARE
  delta bigint;
BEGIN
  WITH now_acl AS (
    SELECT c.oid AS relid, a.* FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a WHERE n.nspname = 'public'
  ), expected AS (
    SELECT * FROM acl_before WHERE NOT (
      privilege_type = 'TRUNCATE'
      AND grantee IN ('anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
      AND relid IN ('public.canonical_access_grants'::regclass, 'public.platform_access_grants'::regclass,
                    'public.project_financial_periods'::regclass))
  )
  SELECT count(*) INTO delta FROM ((SELECT * FROM now_acl EXCEPT SELECT * FROM expected)
    UNION ALL (SELECT * FROM expected EXCEPT SELECT * FROM now_acl)) differences;
  IF delta <> 0 OR EXISTS (SELECT FROM pg_default_acl EXCEPT SELECT FROM default_before)
      OR EXISTS (SELECT FROM default_before EXCEPT SELECT FROM pg_default_acl) THEN
    RAISE EXCEPTION 'Unexpected alteration to table or default privileges';
  END IF;
END
$proof$;

SET ROLE authenticated;
INSERT INTO public.project_financial_periods VALUES (2);
DO $proof$
BEGIN
  IF (SELECT count(*) FROM public.project_financial_periods) <> 2 THEN
    RAISE EXCEPTION 'Existing SELECT, INSERT or policy behavior changed';
  END IF;
END
$proof$;
RESET ROLE;

\ir demo-finance-truncate-acl-rollback.sql

DO $proof$
BEGIN
  IF EXISTS (
    WITH now_acl AS (
      SELECT c.oid AS relid, a.* FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a WHERE n.nspname = 'public'
    )
    (SELECT * FROM now_acl EXCEPT SELECT * FROM acl_before)
    UNION ALL (SELECT * FROM acl_before EXCEPT SELECT * FROM now_acl)
  ) THEN RAISE EXCEPTION 'Rollback did not restore exact privilege set'; END IF;
END
$proof$;

-- Drift in an inherited or PUBLIC source must abort without revoking any target.
GRANT TRUNCATE ON public.project_financial_periods TO PUBLIC;
\set ON_ERROR_STOP off
\ir demo-finance-truncate-acl.sql
\set ON_ERROR_STOP on
DO $proof$
BEGIN
  IF NOT has_table_privilege('authenticated','public.canonical_access_grants','TRUNCATE')
    OR NOT has_table_privilege('anon','public.platform_access_grants','TRUNCATE')
    OR NOT has_table_privilege('fixture_ops','public.project_financial_periods','TRUNCATE') THEN
    RAISE EXCEPTION 'ACL drift did not cause an atomic refusal';
  END IF;
  RAISE NOTICE 'PASS: exact REVOKE, preserved reads/writes/RLS/defaults, exact rollback and drift refusal';
END
$proof$;
