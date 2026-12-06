\set ON_ERROR_STOP on
-- Use the exact paid note produced by the integrated outbound proof workflow.
\ir finance-expense-reimbursement-approved-proof.test.pg.sql
\ir finance-expense-treasury-read.sql

SELECT id AS paid_report,report_number AS paid_reference,paid_at::date AS paid_date,project_id IS NULL AS unassigned
FROM public.finance_expense_reports WHERE id=:'report' \gset
SELECT pg_temp.assert_eq(:'unassigned'::boolean,'the paid note is not assigned to a project');
SELECT audit_id AS paid_audit FROM p6one_finance_expense.workflow_receipts
WHERE report_id=:'report' AND command_id=:'record_out' AND payload->>'action'='record_reimbursement' \gset

SET ROLE authenticated;
SELECT pg_temp.assert_eq(public.p6one_finance_treasury_reimbursements(:'tenant',:'paid_date'::date,:'paid_date'::date+1)->'rows'
 =jsonb_build_array(jsonb_build_object('id',:'paid_report','reference',:'paid_reference','paidOn',:'paid_date',
  'amountCents','1200','currency','EUR','auditId',:'paid_audit','evidenceAuditId',:'review_out')),
 'the verified note is reported once, in EUR, by the actual posted date with both audit receipts');
SELECT pg_temp.assert_eq(public.p6one_finance_treasury_reimbursements(:'tenant',:'paid_date'::date+1,:'paid_date'::date+2)->'rows'='[]'::jsonb,
 'another value date yields an empty scope');
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_treasury_reimbursements(%L,CURRENT_DATE,CURRENT_DATE+1)',gen_random_uuid()),
 '42501','foreign tenant denied');
SET fixture.aal='aal1';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_treasury_reimbursements(%L,CURRENT_DATE,CURRENT_DATE+1)',:'tenant'),
 '42501','AAL1 denied');
SET fixture.aal='aal2';
SET fixture.treasury='no';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_treasury_reimbursements(%L,CURRENT_DATE,CURRENT_DATE+1)',:'tenant'),
 '42501','expense authority alone does not grant treasury reads');
SET fixture.treasury='yes';
RESET ROLE;
SELECT pg_temp.assert_eq(NOT has_function_privilege('anon','public.p6one_finance_treasury_reimbursements(uuid,date,date)','EXECUTE'),
 'anonymous ACL remains closed');
\ir finance-expense-treasury-read-rollback.sql
SELECT pg_temp.assert_eq(to_regprocedure('public.p6one_finance_treasury_reimbursements(uuid,date,date)') IS NULL
 AND EXISTS(SELECT FROM public.finance_expense_reports WHERE id=:'report' AND status='paid' AND project_id IS NULL)
 AND EXISTS(SELECT FROM public.canonical_audit_events WHERE id=:'paid_audit')
 AND EXISTS(SELECT FROM public.canonical_audit_events WHERE id=:'review_out'),
 'rollback removes the cash projection and preserves the paid note and both proofs');
\echo P6ONE_TEST_PASS dated treasury reimbursement, authentic proof, scopes and rollback
