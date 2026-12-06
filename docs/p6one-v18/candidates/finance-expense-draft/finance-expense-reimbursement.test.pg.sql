\set ON_ERROR_STOP on
\ir finance-expense-finance-decision.test.pg.sql
\ir finance-expense-finance-decision.sql

ALTER TABLE public.finance_expense_reports ADD COLUMN reimbursement_reference text;
ALTER TABLE public.platform_document_catalog ADD COLUMN phase text;
ALTER TABLE storage.objects ADD COLUMN metadata jsonb;
CREATE SCHEMA p6one_demo_ged;
CREATE FUNCTION p6one_demo_ged.managed_version_path(uuid,uuid,uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT substring(v.metadata->>'privateFileReference' FROM length('storage://p6one-demo360-private/')+1)
 FROM public.document_versions v WHERE (v.organization_id,v.document_id,v.id)=($1,$2,$3)
  AND v.status='ACTIVE' AND v.classification='internal'
  AND v.metadata->>'privateFileReference' LIKE 'storage://p6one-demo360-private/'||$1||'/'||$2||'/'||$3||'/%'
$$;
CREATE FUNCTION p6one_demo_ged.managed_version_veto(uuid,uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT current_setting('fixture.reimbursement_ged_denied',true) IS NOT DISTINCT FROM 'yes'
$$;
CREATE FUNCTION p6one_demo_ged.object_allowed(text,boolean) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT NOT $2 AND current_setting('fixture.reimbursement_storage_denied',true) IS DISTINCT FROM 'yes'
$$;
ALTER FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RENAME TO fixture_finance_decision_authorize;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT 'tenant',uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN $2='finance' AND $3='WRITE' AND $4='finance.cash'
   THEN public.is_organization_member($1) AND current_setting('fixture.treasury',true)='yes'
  WHEN $2='documents' AND $3='READ' THEN public.is_organization_member($1)
   ELSE public.fixture_finance_decision_authorize($1,$2,$3,$4,$5) END
$$;

\set treasury '00000000-0000-0000-0000-000000000015'
\set treasury_session '00000000-0000-0000-0000-000000000098'
\set treasury_employee '00000000-0000-0000-0000-000000000035'
\set document '00000000-0000-0000-0000-000000000091'
\set version '00000000-0000-0000-0000-000000000092'
\set object '00000000-0000-0000-0000-000000000093'
\set command '00000000-0000-0000-0000-000000000094'
\set reference 'QA-REIMBURSEMENT-EXACT'
INSERT INTO auth.users(id) VALUES (:'treasury');
INSERT INTO auth.sessions(id,user_id,aal) VALUES (:'treasury_session',:'treasury','aal2');
INSERT INTO auth.mfa_factors(user_id,status) VALUES (:'treasury','verified');
INSERT INTO public.organization_members(organization_id,user_id,status) VALUES (:'tenant',:'treasury','active');
INSERT INTO public.hr_employees(id,organization_id,user_id,first_name,last_name,employee_number,is_active)
 VALUES (:'treasury_employee',:'tenant',:'treasury','Recette','Trésorerie','QA-EXP-005',true);
\ir finance-expense-reimbursement.sql

SELECT updated_at AS authorized_revision,reimbursable_amount AS amount,employee_id AS employee,
  finance_approved_at::date AS earliest FROM public.finance_expense_reports WHERE id=:'report' \gset
SELECT concat(:'tenant','/',:'document','/',:'version','/reimbursement-attestation.pdf') AS path,
 clock_timestamp() AS object_stamp \gset
INSERT INTO storage.objects(id,bucket_id,name,owner_id,updated_at,metadata)
 VALUES (:'object','p6one-demo360-private',:'path',:'treasury',:'object_stamp','{"mimetype":"application/pdf","size":600}');
INSERT INTO public.platform_document_catalog(id,organization_id,module_key,category,source_reference,status,phase)
 VALUES(:'document',:'tenant','finance','expense_reimbursement_statement',:'reference','approved','expenses');
INSERT INTO public.document_versions(id,document_id,organization_id,status,classification,metadata)
 VALUES(:'version',:'document',:'tenant','ACTIVE','internal',jsonb_build_object(
   'privateFileReference','storage://p6one-demo360-private/'||:'path','expenseReimbursement',
   jsonb_build_object('reportId',:'report','employeeId',:'employee','direction','out','currency','EUR',
   'amount',:'amount'::numeric,'financeAuditId',:'decision_audit','bookedOn',CURRENT_DATE)));
INSERT INTO public.canonical_audit_events(organization_id,actor_user_id,action_key,target_type,target_id,result,metadata)
 VALUES (:'tenant',:'finance','finance.expense.reimbursement.evidence.approve','finance_expense_report',:'report','success',
  jsonb_build_object('versionId',:'version','objectId',:'object','uploadedAt',:'object_stamp'::timestamptz))
 RETURNING id AS proof_audit \gset

SET ROLE authenticated;
SELECT set_config('fixture.actor',:'treasury',false);
SELECT set_config('fixture.session',:'treasury_session',false);
SET fixture.aal='aal2';
SET fixture.expense='yes';
SET fixture.finance='no';
SET fixture.approval='no';
SET fixture.treasury='yes';
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow(:'tenant',:'report','get')->>'status'='finance_approved',
 'Treasury reads approved report without acquiring Finance approval');
SELECT pg_temp.assert_eq(EXISTS(SELECT FROM jsonb_array_elements(public.p6one_finance_expense_workflow_list(:'tenant','2026-01-01')->'rows') i
 WHERE i->>'report_id'=:'report' AND i->>'responsibility'='treasury'),'Treasury register is scoped to the approved report');
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 '00000000-0000-0000-0000-000000000002',:'report','record',:'reference',:'command',:'authorized_revision'),'42501','cross tenant denied');
SET fixture.aal='aal1';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L)', :'tenant',:'report','get'),'42501','AAL1 denied');
SET fixture.aal='aal2';
SET fixture.treasury='no';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 :'tenant',:'report','record',:'reference',:'command',:'authorized_revision'),'42501','cash authority required');
SET fixture.treasury='yes';
SET fixture.reimbursement_storage_denied='yes';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 :'tenant',:'report','record',:'reference',:'command',:'authorized_revision'),'42501','Storage audience denial preserved');
SET fixture.reimbursement_storage_denied='no';
SET fixture.reimbursement_ged_denied='yes';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 :'tenant',:'report','record',:'reference',:'command',:'authorized_revision'),'42501','explicit document denial preserved');
SET fixture.reimbursement_ged_denied='no';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 :'tenant',:'report','record',:'reference',:'command','2000-01-01'),'PT409','stale revision refused');
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 :'tenant',:'report','record','OTHER-REFERENCE',:'command',:'authorized_revision'),'42501','missing proof refused');
SELECT set_config('fixture.actor',:'manager',false);
SET fixture.session='00000000-0000-0000-0000-000000000022';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 :'tenant',:'report','record',:'reference',:'command',:'authorized_revision'),'42501','manager cannot record his author’s reimbursement');
RESET ROLE;
UPDATE public.document_versions SET metadata=jsonb_set(metadata,'{expenseReimbursement,direction}','"in"') WHERE id=:'version';
SET ROLE authenticated;
SELECT set_config('fixture.actor',:'treasury',false);
SELECT set_config('fixture.session',:'treasury_session',false);
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 :'tenant',:'report','record',:'reference',:'command',:'authorized_revision'),'42501','inbound bank income cannot prove a reimbursement');
RESET ROLE;
UPDATE public.document_versions SET metadata=jsonb_set(metadata,'{expenseReimbursement,direction}','"out"') WHERE id=:'version';
SELECT pg_temp.assert_eq((SELECT paid_at IS NULL AND status='finance_approved' FROM public.finance_expense_reports WHERE id=:'report'),
 'the proof and rejected attempts do not mark the report as paid');
SET ROLE authenticated;
SELECT entry->>'auditId' AS record_audit
 FROM public.p6one_finance_expense_reimbursement(:'tenant',:'report','record',:'reference',:'command',:'authorized_revision') entry \gset
SELECT pg_temp.assert_eq(public.p6one_finance_expense_reimbursement(:'tenant',:'report','record',:'reference',:'command',:'authorized_revision')->>'auditId'=:'record_audit',
 'an exact retry returns the prior receipt');
SELECT pg_temp.assert_eq(public.p6one_finance_expense_reimbursement(:'tenant',:'report','get')->>'status'='paid',
 'paid state and audit persist');
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_reimbursement(%L,%L,%L,%L,%L,%L)',
 :'tenant',:'report','record',:'reference',gen_random_uuid(),:'authorized_revision'),'PT409','second recorded payment is refused');
RESET ROLE;
\ir finance-expense-reimbursement-rollback.sql
SELECT pg_temp.assert_eq(EXISTS(SELECT FROM public.finance_expense_reports WHERE id=:'report' AND status='paid'
 AND reimbursement_reference=:'reference' AND paid_at::date=CURRENT_DATE)
 AND EXISTS(SELECT FROM public.canonical_audit_events WHERE id=:'record_audit' AND metadata->>'evidenceAuditId'=:'proof_audit'),
 'rollback preserves the observed paid state and exact audit trail');
SELECT 'FINANCE_EXPENSE_REIMBURSEMENT_ATTESTED_PASS';
