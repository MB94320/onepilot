\set ON_ERROR_STOP on
-- Run only against an empty disposable PostgreSQL database.
\ir finance-billing-document-register.test.pg.sql
\ir finance-billing-document-register.sql
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS 'SELECT NULL::uuid';
CREATE TABLE public.canonical_access_grants (
 organization_id uuid, user_id uuid, module_key text, permission_key text, effect text, scope_key text, scope_id uuid,
 revoked_at timestamptz, starts_at timestamptz, ends_at timestamptz
);
CREATE TABLE public.platform_access_grants (
 organization_id uuid, user_id uuid, employee_id uuid, module_key text, effect text, status text,
 suspended_at timestamptz, archived_at timestamptz, starts_at timestamptz, ends_at timestamptz,
 submodule_keys text[], action_keys text[], can_export boolean
);
ALTER TABLE public.canonical_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_access_grants ENABLE ROW LEVEL SECURITY;
\ir ../finance-ordinary-restitution-veto.sql
\ir finance-billing-ordinary-restitution.sql
BEGIN;
SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_exact_scope='yes';
SET LOCAL p6one.test_customer_read='yes';
SET LOCAL p6one.test_export='no';
SET LOCAL ROLE authenticated;
SELECT public.p6one_billing_document_ordinary_restitution('10000000-0000-0000-0000-000000000001','bl',NULL,
 '[{"id":"10000000-0000-0000-0000-000000000091","version":1}]') AS result \gset
\if :result
\else
 \quit 1
\endif
DO $proof$
DECLARE t uuid:='10000000-0000-0000-0000-000000000001';
BEGIN
 BEGIN
  PERFORM public.p6one_billing_document_ordinary_restitution(t,'bl',NULL,'[{"id":"10000000-0000-0000-0000-000000000091","version":2}]');
  RAISE EXCEPTION 'Stale selection was accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_ordinary_restitution(t,'bl',NULL,'[{"id":"10000000-0000-0000-0000-000000000092","version":1}]');
  RAISE EXCEPTION 'Invisible selection was accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF has_function_privilege('anon','public.p6one_billing_document_ordinary_restitution(uuid,text,uuid,jsonb)','EXECUTE') OR
    has_function_privilege('service_role','p6one_billing_drafts.check_ordinary_restitution(uuid,text,uuid,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'Excess restitution ACL'; END IF;
END
$proof$;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,effect,scope_key,scope_id)
VALUES ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000011','finance','EXPORT','deny','client','10000000-0000-0000-0000-000000000021');
SET LOCAL ROLE authenticated;
DO $proof$
BEGIN
 IF public.p6one_billing_document_ordinary_restitution('10000000-0000-0000-0000-000000000001','bl',NULL,
 '[{"id":"10000000-0000-0000-0000-000000000091","version":1}]') IS NOT FALSE
 THEN RAISE EXCEPTION 'Explicit client veto was ignored'; END IF;
END
$proof$;
RESET ROLE;
ROLLBACK;

\ir finance-billing-ordinary-restitution-rollback.sql
DO $proof$
BEGIN
 IF to_regprocedure('public.p6one_billing_document_ordinary_restitution(uuid,text,uuid,jsonb)') IS NOT NULL
 OR to_regprocedure('public.p6one_billing_document_register(uuid,text,uuid,integer)') IS NULL
 OR (SELECT count(*) FROM public.finance_billing_document_drafts)<>1 THEN RAISE EXCEPTION 'Rollback changed the register'; END IF;
 RAISE NOTICE 'PASS restitution on live selection without EXPORT, explicit veto and isolated rollback';
END
$proof$;
