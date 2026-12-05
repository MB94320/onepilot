\set ON_ERROR_STOP on
\ir finance-expense-draft.fixture.sql
\ir finance-expense-draft.sql
ALTER TABLE public.hr_employees ADD COLUMN manager_employee_id uuid REFERENCES public.hr_employees;
ALTER TABLE public.finance_expense_reports ADD COLUMN submitted_at timestamptz,
 ADD COLUMN manager_approved_at timestamptz, ADD COLUMN manager_approved_by uuid REFERENCES public.hr_employees,
 ADD COLUMN manager_comment text;
CREATE TABLE public.organization_members(
 organization_id uuid, user_id uuid, status text, starts_at timestamptz DEFAULT now()-interval '1 day',
 ends_at timestamptz, suspended_at timestamptz, revoked_at timestamptz
);
INSERT INTO public.organization_members(organization_id,user_id,status) VALUES
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011','active'),
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000012','active'),
 ('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000013','active');
UPDATE public.hr_employees SET manager_employee_id='00000000-0000-0000-0000-000000000032'
 WHERE id='00000000-0000-0000-0000-000000000031';
ALTER FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RENAME TO fixture_draft_authorize;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT 'tenant',uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN $3='APPROVE' THEN $1='00000000-0000-0000-0000-000000000001'
     AND $2='finance' AND $4='tenant' AND $5 IS NULL AND current_setting('fixture.approval',true)='yes'
   ELSE public.fixture_draft_authorize($1,$2,$3,$4,$5) END
$$;

CREATE FUNCTION public.p6one_authorization_decision(uuid,text,text,text,uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('allowed',false,'source',
   CASE WHEN current_setting('fixture.veto',true)='yes' AND $4='finance.expenses' THEN 'explicit_deny' ELSE 'scope' END)
$$;
\ir finance-expense-workflow.sql

CREATE FUNCTION pg_temp.assert_eq(checked boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF checked IS NOT TRUE THEN RAISE EXCEPTION '%',label; END IF; END
$$;
CREATE FUNCTION pg_temp.assert_throws(query text, expected text, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE query; EXCEPTION WHEN OTHERS THEN IF SQLSTATE=expected THEN RETURN; END IF; RAISE; END;
 RAISE EXCEPTION '%',label;
END $$;
\set tenant '00000000-0000-0000-0000-000000000001'
\set outside '00000000-0000-0000-0000-000000000002'
\set owner '00000000-0000-0000-0000-000000000011'
\set manager '00000000-0000-0000-0000-000000000012'
\set submit '00000000-0000-0000-0000-000000000042'
\set approve '00000000-0000-0000-0000-000000000043'
SET ROLE authenticated;
SELECT set_config('fixture.actor',:'owner',false);
SET fixture.session='00000000-0000-0000-0000-000000000021';
SET fixture.aal='aal2';
SET fixture.expense='yes';
SET fixture.write='yes';
SELECT data#>>'{report,id}' AS report,data#>>'{report,updated_at}' AS revision
 FROM public.p6one_finance_expense_draft(:'tenant','2026-01-01','save','00000000-0000-0000-0000-000000000041',NULL,NULL,false,
 '[{"id":"00000000-0000-0000-0000-000000000051","expenseDate":"2026-01-03","nature":"Rail","netCents":1000,"vatCents":200}]') data \gset
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow(:'tenant',:'report','get')->>'canSubmit'='true','owner sees submit');
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow_list(:'tenant','2026-01-01')->'rows'='[]','register excludes personal drafts');
SET fixture.aal='aal1';
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_workflow(%L,%L,%L)', :'tenant',:'report','get'),'42501','AAL1 denied');
SET fixture.aal='aal2';
SET fixture.approval='yes';
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_workflow(%L,%L,%L,%L,%L)', :'tenant',:'report','manager_approve',:'approve',:'revision'),'42501','owner cannot self approve even with permission');
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_workflow(%L,%L,%L)', :'outside',:'report','get'),'42501','foreign tenant denied');
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_workflow(%L,%L,%L,%L,%L)', :'tenant',:'report','submit',:'submit','2000-01-01'),'PT409','stale revision refused');
SELECT set_config('fixture.actor',:'manager',false);
SET fixture.session='00000000-0000-0000-0000-000000000022';
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_workflow(%L,%L,%L)', :'tenant',:'report','get'),'42501','manager cannot inspect unsent draft');
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_workflow(%L,%L,%L,%L,%L)', :'tenant',:'report','submit',:'submit',:'revision'),'42501','manager cannot submit private report');
SELECT set_config('fixture.actor',:'owner',false);
SET fixture.session='00000000-0000-0000-0000-000000000021';
SELECT data->>'status' AS status_submit,data->>'revision' AS revised,data->>'auditId' AS audit_submit
 FROM public.p6one_finance_expense_workflow(:'tenant',:'report','submit',:'submit',:'revision') data \gset
SELECT pg_temp.assert_eq(:'status_submit'='submitted' AND :'audit_submit' IS NOT NULL,'owner submitted the correct report');
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow(:'tenant',:'report','submit',:'submit',:'revision')->>'auditId'=:'audit_submit','submission replay idempotent');
SELECT set_config('fixture.actor',:'manager',false);
SET fixture.session='00000000-0000-0000-0000-000000000022';
SET fixture.approval='no';
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_workflow(%L,%L,%L,%L,%L)', :'tenant',:'report','manager_approve',:'approve',:'revised'),'42501','relationship alone does not grant approval');
SET fixture.approval='yes';
SET fixture.veto='yes';
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_workflow(%L,%L,%L,%L,%L)', :'tenant',:'report','manager_approve',:'approve',:'revised'),'42501','explicit Finance expense deny overrides a linked manager');
SET fixture.veto='no';
RESET ROLE;
UPDATE public.hr_employees SET manager_employee_id=NULL WHERE id='00000000-0000-0000-0000-000000000031';
SET ROLE authenticated;
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_workflow(%L,%L,%L,%L,%L)', :'tenant',:'report','manager_approve',:'approve',:'revised'),'42501','module approval alone does not grant another employee note');
RESET ROLE;
UPDATE public.hr_employees SET manager_employee_id='00000000-0000-0000-0000-000000000032'
 WHERE id='00000000-0000-0000-0000-000000000031';
SET ROLE authenticated;
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow(:'tenant',:'report','get')->>'canManagerApprove'='true','linked manager sees decision');
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow_list(:'tenant','2026-01-01')#>>'{rows,0,report_id}'=:'report','manager sees only scoped submitted note');
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow(:'tenant',:'report','get')#>>'{lineSummary,0,nature}'='Rail'
  AND public.p6one_finance_expense_workflow(:'tenant',:'report','get')#>>'{lineSummary,0,receiptStatus}'='missing'
  AND public.p6one_finance_expense_workflow(:'tenant',:'report','get')#>'{lineSummary,0,receipt_url}' IS NULL,
  'manager reads the exact line and status without receiving a private receipt link');
SELECT data->>'status' AS status_approved,data->>'auditId' AS audit_approved
 FROM public.p6one_finance_expense_workflow(:'tenant',:'report','manager_approve',:'approve',:'revised','Fixture decision') data \gset
SELECT pg_temp.assert_eq(:'status_approved'='manager_approved' AND :'audit_approved' IS NOT NULL,'manager approval recorded');
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow(:'tenant',:'report','get')->>'auditId'=:'audit_approved','readback includes the latest exact audit');
RESET ROLE;
SELECT pg_temp.assert_eq((SELECT count(*)=2 FROM public.canonical_audit_events WHERE target_id=:'report' AND action_key IN ('finance.expense.submit','finance.expense.manager_approve'))
 AND EXISTS (SELECT FROM public.finance_expense_reports WHERE id=:'report' AND manager_approved_at IS NOT NULL
 AND manager_approved_by='00000000-0000-0000-0000-000000000032' AND total_amount=12),'historical status fields and audit preserved');
\ir finance-expense-workflow-rollback.sql
SELECT pg_temp.assert_eq(to_regprocedure('public.p6one_finance_expense_workflow(uuid,uuid,text,uuid,timestamptz,text)') IS NULL
 AND (SELECT count(*)=2 FROM p6one_finance_expense.workflow_receipts),'rollback closes operator and retains proof');
\ir finance-expense-workflow.sql
SELECT pg_temp.assert_eq((SELECT count(*)=2 FROM p6one_finance_expense.workflow_receipts),'reinstallation keeps idempotency receipts');
SELECT 'FINANCE_EXPENSE_SUBMISSION_AND_MANAGER_PASS';
