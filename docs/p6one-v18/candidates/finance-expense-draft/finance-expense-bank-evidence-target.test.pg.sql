\set ON_ERROR_STOP on
\ir finance-expense-reimbursement.test.pg.sql
\ir finance-expense-reimbursement.sql
CREATE SCHEMA p6one_finance_period;

-- Restore the valid source note in this empty isolated database to qualify a new attestation.
UPDATE public.finance_expense_reports SET status='finance_approved',paid_at=NULL,reimbursement_reference=NULL WHERE id=:'report';
ALTER FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RENAME TO fixture_reimbursement_authorize;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT 'tenant',uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN $2='documents' AND $3='WRITE' THEN public.is_organization_member($1) AND current_setting('fixture.treasury',true)='yes'
  WHEN $2='documents' AND $3='APPROVE' THEN public.is_organization_member($1) AND current_setting('fixture.finance',true)='yes'
  ELSE public.fixture_reimbursement_authorize($1,$2,$3,$4,$5) END
$$;

\ir finance-expense-bank-evidence-target.sql

SELECT set_config('fixture.actor',:'treasury',false);
SELECT set_config('fixture.session',:'treasury_session',false);
SET fixture.aal='aal2';
SET fixture.expense='yes';
SET fixture.finance='no';
SET fixture.treasury='yes';
SELECT pg_temp.assert_eq(p6one_finance_period.bank_evidence_expense_target(:'tenant',:'report') @>
 jsonb_build_object('organizationId',:'tenant','reportId',:'report','employeeId',:'employee',
 'financeAuditId',:'decision_audit','direction','out','amount',:'amount'::numeric,'currency','EUR','canDeposit',true,'canReview',false),
 'Treasury receives the exact approved report/employee/amount contract only');
SELECT pg_temp.assert_eq(p6one_finance_period.bank_evidence_expense_target('00000000-0000-0000-0000-000000000002',:'report') IS NULL,
 'foreign tenant cannot obtain the expense proof context');
SET fixture.aal='aal1';
SELECT pg_temp.assert_eq(p6one_finance_period.bank_evidence_expense_target(:'tenant',:'report') IS NULL,'AAL1 cannot obtain a proof context');
SET fixture.aal='aal2';
SELECT set_config('fixture.actor',:'finance',false);
SET fixture.session='00000000-0000-0000-0000-000000000099';
SET fixture.finance='yes';
SET fixture.treasury='no';
SELECT pg_temp.assert_eq(p6one_finance_period.bank_evidence_expense_target(:'tenant',:'report') @>
 '{"canDeposit":false,"canReview":true}','the separate Finance reviewer can review without gaining deposit rights');
SELECT set_config('fixture.actor',:'owner',false);
SET fixture.session='00000000-0000-0000-0000-000000000021';
SET fixture.treasury='yes';
SELECT pg_temp.assert_eq(p6one_finance_period.bank_evidence_expense_target(:'tenant',:'report') IS NULL,
 'the claimant cannot produce or review the transfer proof');
SELECT 'FINANCE_EXPENSE_BANK_EVIDENCE_TARGET_PASS';
