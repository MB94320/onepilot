-- Run in PostgreSQL immediately before canonical invitation veto rollback.
-- finance-invitation-veto-billing.fixture.sql carries the reviewed, unmodified
-- BL/BdF helpers, get_draft/register and public wrappers. Use synthetic data only.
\set ON_ERROR_STOP on
RESET ROLE;
CREATE FUNCTION public.is_organization_member(target_organization_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $fn$
 SELECT target_organization_id IS NOT NULL AND public.current_organization_role(target_organization_id) IS NOT NULL
$fn$;
CREATE SCHEMA p6one_billing_drafts;
GRANT USAGE ON SCHEMA p6one_billing_drafts TO authenticated;
REVOKE ALL ON FUNCTION p6one_finance_period.scope_allowed(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE public.finance_billing_document_drafts
 ADD COLUMN created_by uuid, ADD COLUMN kind text, ADD COLUMN version integer,
 ADD COLUMN client_id uuid, ADD COLUMN currency text, ADD COLUMN project_id uuid,
 ADD COLUMN line_projects_v1 boolean, ADD COLUMN period_start date, ADD COLUMN period_end date,
 ADD COLUMN customer_reference text, ADD COLUMN observations text, ADD COLUMN created_at timestamptz DEFAULT statement_timestamp();
CREATE TABLE public.finance_billing_document_draft_lines(
 organization_id uuid,draft_id uuid,project_id uuid,line_number integer,description text,order_id uuid,order_line_id uuid,
 lot_label text,deliverable_id uuid,quantity numeric,unit text,unit_price_excluding_tax numeric,total_excluding_tax numeric
);
\ir finance-invitation-veto-billing.fixture.sql

CREATE TEMP TABLE finance_invitation_veto_original AS
SELECT oid,pg_get_functiondef(oid) AS definition,proacl::text acl
FROM pg_proc WHERE oid IN ('p6one_finance_period.scope_allowed(uuid,text,text)'::regprocedure,
 'p6one_billing_drafts.billing_action_allowed(uuid,text)'::regprocedure,
 'public.p6one_billing_document_draft_get(uuid,uuid)'::regprocedure,
 'public.p6one_billing_document_register(uuid,text,uuid,integer)'::regprocedure);

\ir admin-tenant-invitation-finance-module-veto.sql

\set billing_member '20000000-0000-4000-8000-000000000037'
\set billing_session '30000000-0000-4000-8000-000000000037'
\set billing_invite '60000000-0000-4000-8000-000000000037'
\set bl_draft '70000000-0000-4000-8000-000000000037'
\set bdf_draft '70000000-0000-4000-8000-000000000038'
BEGIN;
INSERT INTO auth.users(id) VALUES (:'billing_member');
INSERT INTO auth.sessions VALUES (:'billing_session',:'billing_member','aal2',NULL);
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 VALUES (:'org',:'billing_member','member','active',statement_timestamp()-interval '1 minute');
INSERT INTO public.platform_access_grants(organization_id,user_id,module_key,action_keys,submodule_keys,effect,status,access_level,starts_at)
 VALUES (:'org',:'billing_member','finance',ARRAY['view','create','edit','export'],ARRAY['finance.billing','finance.margins'],
         'allow','active','edit',statement_timestamp());
INSERT INTO public.finance_billing_document_drafts(organization_id,id,created_by,kind,version,currency)
 VALUES (:'org',:'bl_draft',:'billing_member','bl',1,'EUR'),(:'org',:'bdf_draft',:'billing_member','bdf',1,'EUR');

SET LOCAL fixture.uid=:'billing_member';
SET LOCAL fixture.session=:'billing_session';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(p6one_finance_period.scope_allowed(:'org','finance.margins','view')
 AND NOT EXISTS(SELECT FROM unnest(ARRAY['view','read_draft','create','edit','approve','issue','export']) action
   WHERE p6one_billing_drafts.billing_action_allowed(:'org',action) IS NOT TRUE),
 'unrestricted member preserves direct Finance and billing grants');
SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.p6one_billing_document_register(:'org','bl',NULL,10)->'rows'->0->>'id'=:'bl_draft'
 AND public.p6one_billing_document_register(:'org','bdf',NULL,10)->'rows'->0->>'id'=:'bdf_draft',
 'the exposed BL and BdF reads still work for the granted member');
RESET ROLE;

INSERT INTO p6one_admin_invite_claim.proofs VALUES (:'billing_invite');
INSERT INTO p6one_admin_invite_claim.membership_module_ceilings(organization_id,user_id,invitation_id,module_keys)
 VALUES (:'org',:'billing_member',:'billing_invite',ARRAY['projects']);
SELECT public.assert_case(NOT p6one_finance_period.scope_allowed(:'org','finance.margins','view')
 AND NOT EXISTS(SELECT FROM unnest(ARRAY['view','read_draft','create','edit','approve','issue','export']) action
   WHERE p6one_billing_drafts.billing_action_allowed(:'org',action) IS DISTINCT FROM false),
 'Finance ceiling overrides direct platform grants on every shared billing action');
SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.p6one_authorize(:'org','projects','READ','tenant',NULL),
 'included Projects remain available');
SELECT public.assert_throws(format('SELECT public.p6one_billing_document_draft_get(%L,%L)',:'org',:'bl_draft'),'42501');
SELECT public.assert_throws(format('SELECT public.p6one_billing_document_draft_get(%L,%L)',:'org',:'bdf_draft'),'42501');
SELECT public.assert_throws(format('SELECT public.p6one_billing_document_register(%L,%L,NULL,10)',:'org','bl'),'42501');
SELECT public.assert_throws(format('SELECT public.p6one_billing_document_register(%L,%L,NULL,10)',:'org','bdf'),'42501');
SELECT public.assert_throws(format('SELECT public.p6one_billing_document_register(%L,%L,NULL,10)',:'outside','bl'),'42501');
RESET ROLE;
ROLLBACK;

SELECT md5(prosrc) AS patched_finance_scope FROM pg_proc WHERE oid='p6one_finance_period.scope_allowed(uuid,text,text)'::regprocedure;
\ir admin-tenant-invitation-finance-module-veto-rollback.sql
SELECT public.assert_case(NOT EXISTS(SELECT FROM finance_invitation_veto_original old JOIN pg_proc restored USING(oid)
 WHERE pg_get_functiondef(restored.oid) IS DISTINCT FROM old.definition OR restored.proacl::text IS DISTINCT FROM old.acl),
 'rollback restores Finance guard exactly and retains the BL/BdF definitions and ACL');
\echo ADM04_FINANCE_MODULE_VETO_AND_BILLING_RPCS_QUALIFIED
