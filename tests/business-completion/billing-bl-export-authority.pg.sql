\set ON_ERROR_STOP on
-- Run only against an empty, disposable local PostgreSQL database.
\ir billing-document-issue.pg.sql

CREATE TABLE public.platform_access_grants (
  organization_id uuid, user_id uuid, employee_id uuid, module_key text DEFAULT 'finance',
  effect text DEFAULT 'allow', status text DEFAULT 'active', archived_at timestamptz, suspended_at timestamptz,
  starts_at timestamptz DEFAULT statement_timestamp(), ends_at timestamptz,
  submodule_keys text[] DEFAULT ARRAY['finance.billing'], can_export boolean DEFAULT true,
  action_keys text[] DEFAULT ARRAY['export']
);
CREATE TABLE public.canonical_access_grants (
  organization_id uuid, user_id uuid, module_key text DEFAULT 'finance', permission_key text DEFAULT 'EXPORT',
  scope_key text DEFAULT 'document', scope_id uuid, effect text DEFAULT 'allow',
  starts_at timestamptz DEFAULT statement_timestamp(), ends_at timestamptz, revoked_at timestamptz
);
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT coalesce(current_setting('p6one.test_founder',true)='yes',false) $$;
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql STABLE
 AS $$ SELECT '10000000-0000-0000-0000-000000000022'::uuid $$;
CREATE OR REPLACE FUNCTION public.p6one_authorize(org uuid,module text,permission text,scope text DEFAULT null,target uuid DEFAULT null)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(org) AND permission<>'EXPORT'
   AND (permission<>'READ' OR current_setting('p6one.test_canonical_read',true)='yes')
$$;
CREATE TEMP TABLE legacy_snapshot_guard AS
SELECT pg_get_functiondef('p6one_billing_drafts.read_bl_snapshot(uuid,uuid)'::regprocedure) AS definition;
INSERT INTO public.project_projects (id,organization_id,currency,source_snapshot,code)
VALUES ('10000000-0000-0000-0000-000000000071','10000000-0000-0000-0000-000000000001','EUR',
  '{"third_party_id":"10000000-0000-0000-0000-000000000021"}','PRJ-2026-001');
UPDATE public.finance_billing_document_draft_lines
SET project_id='10000000-0000-0000-0000-000000000071'
WHERE draft_id='10000000-0000-0000-0000-000000000091';

SET p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET p6one.test_aal2='yes';
SET p6one.test_exact_scope='yes';
SET p6one.test_customer_read='yes';
SET p6one.test_canonical_read='yes';
SET ROLE authenticated;
SELECT public.p6one_billing_document_issue_bl('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000091',1);
RESET ROLE;

\ir ../../docs/p6one-v18/candidates/finance-export-authority.sql

DO $acl$
DECLARE
 public_fn regprocedure := 'public.p6one_finance_bl_export_authorized(uuid,uuid)';
 private_fn regprocedure := 'p6one_finance_period.exact_bl_export_allowed(uuid,uuid)';
 grantee text;
BEGIN
 IF (SELECT prosecdef FROM pg_proc WHERE oid=public_fn)
   OR NOT (SELECT prosecdef FROM pg_proc WHERE oid=private_fn) THEN RAISE EXCEPTION 'wrong SQL security modes'; END IF;
 FOREACH grantee IN ARRAY ARRAY['anon','service_role'] LOOP
   IF has_function_privilege(grantee,public_fn,'EXECUTE') OR has_function_privilege(grantee,private_fn,'EXECUTE') THEN
     RAISE EXCEPTION 'unexpected access for %',grantee;
   END IF;
 END LOOP;
END
$acl$;

CREATE FUNCTION pg_temp.assert_exact_bl_export(p_expected boolean,
  p_tenant uuid DEFAULT '10000000-0000-0000-0000-000000000001',
  p_document uuid DEFAULT '10000000-0000-0000-0000-000000000091')
RETURNS void LANGUAGE plpgsql AS $assert$
DECLARE v_snapshot jsonb;
BEGIN
 IF public.p6one_finance_bl_export_authorized(p_tenant,p_document) IS DISTINCT FROM p_expected THEN
   RAISE EXCEPTION 'BL export capability mismatch: expected %',p_expected;
 END IF;
 BEGIN
   v_snapshot := public.p6one_billing_document_bl_snapshot(p_tenant,p_document);
 EXCEPTION WHEN insufficient_privilege OR no_data_found THEN
   IF NOT p_expected THEN RETURN; END IF;
   RAISE;
 END;
 IF NOT p_expected OR v_snapshot #>> '{lines,0,totalCents}' IS DISTINCT FROM '10000' THEN
   RAISE EXCEPTION 'BL snapshot access or frozen total mismatch';
 END IF;
END
$assert$;

SET ROLE authenticated;
SELECT pg_temp.assert_exact_bl_export(false);
RESET ROLE;
INSERT INTO public.platform_access_grants (organization_id,user_id,submodule_keys)
VALUES ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000011','{}');
INSERT INTO public.canonical_access_grants (organization_id,user_id,scope_id,ends_at)
VALUES ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000011',
 '10000000-0000-0000-0000-000000000091',statement_timestamp()+interval '10 minutes');
SET ROLE authenticated;
SELECT pg_temp.assert_exact_bl_export(false);
RESET ROLE;
UPDATE public.platform_access_grants SET submodule_keys=ARRAY['finance.billing'],can_export=false;
SET ROLE authenticated;
SELECT pg_temp.assert_exact_bl_export(false);
RESET ROLE;
UPDATE public.platform_access_grants SET can_export=true;
SET ROLE authenticated;
SELECT pg_temp.assert_exact_bl_export(true);
SELECT pg_temp.assert_exact_bl_export(false,'10000000-0000-0000-0000-000000000002');
SELECT pg_temp.assert_exact_bl_export(false,p_document=>'10000000-0000-0000-0000-000000000092');
SET p6one.test_aal2='no';
SELECT pg_temp.assert_exact_bl_export(false);
SET p6one.test_aal2='yes';
SET p6one.test_founder='yes';
SELECT pg_temp.assert_exact_bl_export(false);
SET p6one.test_founder='no';
SET p6one.test_canonical_read='no';
SELECT pg_temp.assert_exact_bl_export(false);
SET p6one.test_canonical_read='yes';
SET p6one.test_customer_read='no';
SELECT pg_temp.assert_exact_bl_export(false);
SET p6one.test_customer_read='yes';
RESET ROLE;

INSERT INTO public.canonical_access_grants (organization_id,user_id,scope_key,scope_id,effect)
VALUES ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000011','project',
 '10000000-0000-0000-0000-000000000071','deny');
SET ROLE authenticated;
SELECT pg_temp.assert_exact_bl_export(false);
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp() WHERE effect='deny';
INSERT INTO public.platform_access_grants (organization_id,employee_id,effect,submodule_keys,action_keys)
VALUES ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000022','deny','{}',ARRAY['export']);
SET ROLE authenticated;
SELECT pg_temp.assert_exact_bl_export(false);
RESET ROLE;
UPDATE public.platform_access_grants SET suspended_at=statement_timestamp() WHERE effect='deny';
UPDATE public.canonical_access_grants SET ends_at=statement_timestamp() WHERE effect='allow';
SET ROLE authenticated;
SELECT pg_temp.assert_exact_bl_export(false);
RESET ROLE;

\ir ../../docs/p6one-v18/candidates/finance-export-authority-rollback.sql
DO $rollback$
BEGIN
 IF to_regprocedure('public.p6one_finance_bl_export_authorized(uuid,uuid)') IS NOT NULL
   OR to_regprocedure('p6one_finance_period.exact_bl_export_allowed(uuid,uuid)') IS NOT NULL
   OR (SELECT definition FROM legacy_snapshot_guard) IS DISTINCT FROM
      pg_get_functiondef('p6one_billing_drafts.read_bl_snapshot(uuid,uuid)'::regprocedure)
   OR (SELECT count(*) FROM p6one_billing_drafts.issued_snapshots)<>1 THEN
   RAISE EXCEPTION 'rollback lost the issued snapshot or changed original guard';
 END IF;
 RAISE NOTICE 'PASS exact document and tenant scope, AAL2, READ, Commerce, vetoes, frozen totals, ACL and rollback';
END
$rollback$;
