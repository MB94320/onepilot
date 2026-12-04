-- Run after the Finance guard fixture and before canonical invitation veto rollback.
\set ON_ERROR_STOP on
RESET ROLE;
\ir invitation-legacy-recalculation.fixture.sql
ALTER TABLE public.project_projects
 ADD COLUMN IF NOT EXISTS physical_progress_percent numeric,
 ADD COLUMN IF NOT EXISTS progress_percent numeric,
 ADD COLUMN IF NOT EXISTS updated_at timestamptz;
CREATE TABLE IF NOT EXISTS public.project_tasks(id uuid);
ALTER TABLE public.project_tasks
 ADD COLUMN IF NOT EXISTS project_id uuid,
 ADD COLUMN IF NOT EXISTS progress_percent numeric,
 ADD COLUMN IF NOT EXISTS physical_weight numeric,
 ADD COLUMN IF NOT EXISTS archived_at timestamptz,
 ADD COLUMN IF NOT EXISTS task_kind text;
CREATE TABLE public.finance_expense_reports(id uuid PRIMARY KEY,organization_id uuid,total_amount numeric,
 reimbursable_amount numeric,updated_at timestamptz);
CREATE TABLE public.finance_expense_items(report_id uuid,amount_eur numeric,amount_including_tax numeric,
 exchange_rate numeric,archived_at timestamptz,is_compliant boolean);

CREATE TEMP TABLE fixture_legacy_veto_state AS
SELECT oid,pg_get_functiondef(oid) AS definition,proacl::text acl
FROM pg_proc WHERE oid IN ('public.recalculate_expense_report_totals(uuid)'::regprocedure,
 'public.recalculate_project_physical_progress(uuid)'::regprocedure);

\ir admin-tenant-invitation-legacy-module-veto.sql

\set legacy_member '20000000-0000-4000-8000-000000000057'
\set legacy_invite '60000000-0000-4000-8000-000000000057'
\set legacy_report '70000000-0000-4000-8000-000000000057'
\set legacy_cross_report '70000000-0000-4000-8000-000000000058'
BEGIN;
INSERT INTO auth.users(id) VALUES (:'legacy_member');
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 VALUES (:'org',:'legacy_member','member','active',statement_timestamp()-interval '1 minute');
INSERT INTO public.finance_expense_reports(id,organization_id,total_amount)
 VALUES (:'legacy_report',:'org',50),(:'legacy_cross_report',:'outside',50);
INSERT INTO public.finance_expense_items(report_id,amount_eur,is_compliant) VALUES (:'legacy_report',70,true);
UPDATE public.project_projects SET physical_progress_percent=13 WHERE id=:'project';

SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid=:'legacy_member';
SELECT public.recalculate_expense_report_totals(:'legacy_report');
RESET ROLE;
SELECT public.assert_case((SELECT total_amount FROM public.finance_expense_reports WHERE id=:'legacy_report')=70,
 'legacy member keeps the original Finance workflow');

INSERT INTO p6one_admin_invite_claim.proofs VALUES (:'legacy_invite');
INSERT INTO p6one_admin_invite_claim.membership_module_ceilings(organization_id,user_id,invitation_id,module_keys)
 VALUES (:'org',:'legacy_member',:'legacy_invite',ARRAY['projects']);
UPDATE public.finance_expense_items SET amount_eur=81 WHERE report_id=:'legacy_report';

SET LOCAL ROLE authenticated;
SELECT public.recalculate_project_physical_progress(:'project');
SELECT public.assert_throws(format('select public.recalculate_expense_report_totals(%L)',:'legacy_report'),'42501');
SELECT public.assert_throws(format('select public.recalculate_expense_report_totals(%L)',:'legacy_cross_report'),'42501');
SELECT public.assert_throws(format('select public.recalculate_project_physical_progress(%L)',:'cross_project'),'42501');
RESET ROLE;
SELECT public.assert_case((SELECT total_amount FROM public.finance_expense_reports WHERE id=:'legacy_report')=70
 AND (SELECT total_amount FROM public.finance_expense_reports WHERE id=:'legacy_cross_report')=50
 AND (SELECT physical_progress_percent FROM public.project_projects WHERE id=:'project')=0,
 'the Finance veto leaves both reports intact and retains the included Projects calculation');

UPDATE p6one_admin_invite_claim.membership_module_ceilings SET module_keys=ARRAY['finance']
 WHERE organization_id=:'org' AND user_id=:'legacy_member';
UPDATE public.project_projects SET physical_progress_percent=22 WHERE id=:'project';
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('select public.recalculate_project_physical_progress(%L)',:'project'),'42501');
SELECT public.assert_case(NOT has_function_privilege('anon','public.recalculate_expense_report_totals(uuid)','EXECUTE')
 AND NOT has_function_privilege('anon','public.recalculate_project_physical_progress(uuid)','EXECUTE'),
 'direct calls still require authenticated');
RESET ROLE;
SELECT public.assert_case((SELECT physical_progress_percent FROM public.project_projects WHERE id=:'project')=22,
 'the Projects veto prevents a derived-state write');

RESET fixture.uid;
SELECT public.assert_case(auth.uid() IS NULL,'trusted internal context has no browser identity');
SELECT public.recalculate_expense_report_totals(:'legacy_report');
SELECT public.recalculate_project_physical_progress(:'project');
SELECT public.assert_case((SELECT total_amount FROM public.finance_expense_reports WHERE id=:'legacy_report')=81
 AND (SELECT physical_progress_percent FROM public.project_projects WHERE id=:'project')=0,
 'trusted internal calculations still function');
ROLLBACK;

\ir admin-tenant-invitation-legacy-module-veto-rollback.sql
SELECT public.assert_case(NOT EXISTS(SELECT FROM fixture_legacy_veto_state old JOIN pg_proc restored USING(oid)
 WHERE pg_get_functiondef(restored.oid) IS DISTINCT FROM old.definition OR restored.proacl::text IS DISTINCT FROM old.acl),
 'the rollback restores the exact definition and ACL for both routines');
\echo ADM04_LEGACY_RECALCULATION_VETO_QUALIFIED
