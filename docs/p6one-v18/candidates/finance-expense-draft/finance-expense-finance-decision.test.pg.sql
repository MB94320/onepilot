\set ON_ERROR_STOP on
-- Builds on the qualified author/manager test and restores the exact deployed RPC bodies.
\ir finance-expense-workflow.test.pg.sql
\ir finance-expense-finance-decision-rollback.sql
ALTER TABLE public.finance_expense_reports ADD COLUMN finance_approved_by uuid,
 ADD COLUMN finance_approved_at timestamptz, ADD COLUMN approved_at timestamptz,
 ADD COLUMN finance_comment text, ADD COLUMN paid_at timestamptz;
ALTER TABLE public.finance_expense_items ADD COLUMN created_at timestamptz,
 ADD COLUMN receipt_number text, ADD COLUMN control_comment text;
CREATE SCHEMA storage;
CREATE TABLE storage.buckets(id text PRIMARY KEY,public boolean);
CREATE TABLE storage.objects(id uuid PRIMARY KEY,bucket_id text,name text,owner_id text,updated_at timestamptz);
CREATE TABLE public.platform_document_catalog(id uuid PRIMARY KEY,organization_id uuid,module_key text,category text,
 source_reference text,status text,archived_at timestamptz);
CREATE TABLE public.document_versions(id uuid PRIMARY KEY,document_id uuid,organization_id uuid,
 status text,classification text,metadata jsonb);
CREATE TABLE p6one_finance_expense.line_evidence(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid,report_id uuid,line_id uuid,document_id uuid,version_id uuid,path text,
 reserved_by uuid,reviewed_by uuid,review_action text,abandoned_at timestamptz,audit_id bigint,
 object_id uuid,object_updated_at timestamptz);
INSERT INTO auth.users(id) VALUES ('00000000-0000-0000-0000-000000000014');
INSERT INTO auth.sessions(id,user_id,aal) VALUES ('00000000-0000-0000-0000-000000000099','00000000-0000-0000-0000-000000000014','aal2');
INSERT INTO auth.mfa_factors(user_id,status) VALUES ('00000000-0000-0000-0000-000000000014','verified');
INSERT INTO public.organization_members(organization_id,user_id,status) VALUES (:'tenant','00000000-0000-0000-0000-000000000014','active');
INSERT INTO public.hr_employees(id,organization_id,user_id,first_name,last_name,employee_number,is_active)
 VALUES ('00000000-0000-0000-0000-000000000034',:'tenant','00000000-0000-0000-0000-000000000014','Recette','Finance','QA-EXP-004',true);
ALTER FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RENAME TO fixture_prior_authorize;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT 'tenant',uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN $3='VALIDATE' THEN public.is_organization_member($1) AND $2='finance'
    AND ($4='tenant' OR $4='finance.expenses' AND $5=$1) AND current_setting('fixture.finance',true)='yes'
   ELSE public.fixture_prior_authorize($1,$2,$3,$4,$5) END
$$;
\ir finance-expense-finance-decision.sql

\set finance '00000000-0000-0000-0000-000000000014'
\set finance_employee '00000000-0000-0000-0000-000000000034'
\set decision '00000000-0000-0000-0000-000000000071'
\set resume '00000000-0000-0000-0000-000000000072'
\set decision_next '00000000-0000-0000-0000-000000000073'
SELECT id AS original_line FROM public.finance_expense_items WHERE report_id=:'report' AND archived_at IS NULL \gset
SELECT updated_at AS manager_revision FROM public.finance_expense_reports WHERE id=:'report' \gset
SET ROLE authenticated;
SET fixture.finance='yes';
SET fixture.expense='yes';
SET fixture.write='yes';
SET fixture.aal='aal2';
SELECT set_config('fixture.actor',:'manager',false);
SET fixture.session='00000000-0000-0000-0000-000000000022';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_workflow(%L,%L,%L,%L,%L)', :'tenant',:'report','finance_approve',:'decision',:'manager_revision'),
 '42501','manager cannot perform the finance decision');
SELECT set_config('fixture.actor',:'owner',false);
SET fixture.session='00000000-0000-0000-0000-000000000021';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_workflow(%L,%L,%L,%L,%L)', :'tenant',:'report','finance_approve',:'decision',:'manager_revision'),
 '42501','author cannot perform the finance decision');
SELECT set_config('fixture.actor',:'finance',false);
SET fixture.session='00000000-0000-0000-0000-000000000099';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_workflow(%L,%L,%L)', '00000000-0000-0000-0000-000000000002',:'report','get'),
 '42501','cross-tenant expense decision denied');
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_workflow(%L,%L,%L,%L,%L)', :'tenant',:'report','finance_approve',:'decision',:'manager_revision'),
 'PT409','approve requires exact previously reviewed evidence');
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_workflow(%L,%L,%L,%L,%L)', :'tenant',:'report','finance_reject',:'decision',:'manager_revision'),
 '22023','finance rejection requires a reason');
RESET ROLE;

CREATE FUNCTION pg_temp.attach_decided_line(p_tenant uuid,p_report uuid,p_line uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE d uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); o uuid:=gen_random_uuid();
 owner uuid:='00000000-0000-0000-0000-000000000011';
 manager uuid:='00000000-0000-0000-0000-000000000012';
 path text:=p_tenant||'/'||d||'/'||v||'/expense-supporting.pdf';
 ts timestamptz:=clock_timestamp();
 audit bigint;
BEGIN
 INSERT INTO storage.buckets VALUES ('p6one-demo360-private',false) ON CONFLICT DO NOTHING;
 INSERT INTO storage.objects VALUES(o,'p6one-demo360-private',path,owner::text,ts);
 INSERT INTO public.platform_document_catalog VALUES(d,p_tenant,'finance','expense_receipt',p_line::text,'approved',NULL);
 INSERT INTO public.document_versions VALUES(v,d,p_tenant,'ACTIVE','internal',jsonb_build_object('privateFileReference','storage://p6one-demo360-private/'||path));
 INSERT INTO public.canonical_audit_events(organization_id,actor_user_id,action_key,target_type,target_id,result,metadata)
 VALUES(p_tenant,manager,'finance.expense.evidence.approve','finance_expense_item',p_line,'success',
   jsonb_build_object('reportId',p_report,'versionId',v,'objectId',o)) RETURNING id INTO audit;
 INSERT INTO p6one_finance_expense.line_evidence(organization_id,report_id,line_id,document_id,version_id,path,
   reserved_by,reviewed_by,review_action,object_id,object_updated_at,audit_id)
 VALUES(p_tenant,p_report,p_line,d,v,path,owner,manager,'approve',o,ts,audit);
 UPDATE public.finance_expense_items SET receipt_status='verified' WHERE id=p_line;
END
$$;
SELECT pg_temp.attach_decided_line(:'tenant',:'report',:'original_line');
SELECT updated_at AS manager_revision FROM public.finance_expense_reports WHERE id=:'report' \gset
SET ROLE authenticated;
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow(:'tenant',:'report','get')->>'canFinanceApprove'='true',
 'independent finance actor can approve a qualified version');
SELECT pg_temp.assert_eq(EXISTS(SELECT FROM jsonb_array_elements(public.p6one_finance_expense_workflow_list(:'tenant','2026-01-01')->'rows') i
 WHERE i->>'report_id'=:'report' AND i->>'responsibility'='finance'),'finance register sees only authorized submitted stages');
SELECT data->>'status' AS rejected_status,data->>'revision' AS rejected_revision,data->>'auditId' AS rejected_audit
 FROM public.p6one_finance_expense_workflow(:'tenant',:'report','finance_reject',:'decision',:'manager_revision','Corriger la nature.') data \gset
SELECT pg_temp.assert_eq(:'rejected_status'='rejected','reasoned rejection persists');
SELECT set_config('fixture.actor',:'owner',false);
SET fixture.session='00000000-0000-0000-0000-000000000021';
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow(:'tenant',:'report','get')->>'financeComment'='Corriger la nature.',
 'owner sees reason on the exact rejected report');
SELECT data->>'revision' AS correction_revision,data->>'status' AS refreshed_status,data#>>'{lineSummary,0,id}' AS fresh_line
 FROM public.p6one_finance_expense_workflow(:'tenant',:'report','resume_correction',:'resume',:'rejected_revision') data \gset
SELECT pg_temp.assert_eq(:'refreshed_status'='draft' AND :'fresh_line'<>:'original_line'
 AND public.p6one_finance_expense_draft(:'tenant','2026-01-01','get')->>'canWrite'='true',
 'returned draft is editable and references new lines');
RESET ROLE;
SELECT pg_temp.assert_eq(EXISTS(SELECT FROM public.finance_expense_items WHERE id=:'original_line' AND archived_at IS NOT NULL AND receipt_status='verified')
 AND EXISTS(SELECT FROM p6one_finance_expense.line_evidence WHERE line_id=:'original_line' AND review_action='approve'),
 'the previous version and physical proof remain auditable');
SET ROLE authenticated;
SELECT data#>>'{report,updated_at}' AS edited_revision
 FROM public.p6one_finance_expense_draft(:'tenant','2026-01-01','save','00000000-0000-0000-0000-000000000076',
 :'correction_revision',NULL,false,jsonb_build_array(jsonb_build_object(
  'id',:'fresh_line','expenseDate','2026-01-03','nature','Rail corrigé','netCents',1000,'vatCents',200))) data \gset
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow(:'tenant',:'report','get')#>>'{lineSummary,0,nature}'='Rail corrigé',
 'the author can save and read a real correction on the new line');
SELECT data->>'revision' AS submitted_revision FROM public.p6one_finance_expense_workflow(:'tenant',:'report','submit',
 '00000000-0000-0000-0000-000000000074',:'edited_revision') data \gset
SELECT set_config('fixture.actor',:'manager',false);
SET fixture.session='00000000-0000-0000-0000-000000000022';
SET fixture.approval='yes';
SELECT public.p6one_finance_expense_workflow(:'tenant',:'report','manager_approve',
 '00000000-0000-0000-0000-000000000075',:'submitted_revision');
RESET ROLE;
SELECT pg_temp.attach_decided_line(:'tenant',:'report',:'fresh_line');
SELECT updated_at AS finance_revision FROM public.finance_expense_reports WHERE id=:'report' \gset
SET ROLE authenticated;
SELECT set_config('fixture.actor',:'finance',false);
SET fixture.session='00000000-0000-0000-0000-000000000099';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_workflow(%L,%L,%L,%L,%L)',
 :'tenant',:'report','finance_approve',:'decision_next',:'manager_revision'),'PT409','a stale decision cannot approve the revised report');
SELECT data->>'auditId' AS decision_audit FROM public.p6one_finance_expense_workflow(:'tenant',:'report','finance_approve',:'decision_next',:'finance_revision') data \gset
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow(:'tenant',:'report','finance_approve',:'decision_next',:'finance_revision')->>'auditId'=:'decision_audit',
 'decision retry preserves its exact audit record');
SELECT pg_temp.assert_eq(public.p6one_finance_expense_workflow(:'tenant',:'report','get')->>'status'='finance_approved',
 'independent finance approval persists on re-read');
RESET ROLE;
\ir finance-expense-finance-decision-rollback.sql
SELECT pg_temp.assert_eq(EXISTS(SELECT FROM public.finance_expense_reports WHERE id=:'report' AND status='finance_approved'
 AND finance_approved_by=:'finance_employee' AND paid_at IS NULL)
 AND EXISTS(SELECT FROM public.canonical_audit_events WHERE id=:'decision_audit' AND action_key='finance.expense.finance_approve')
 AND EXISTS(SELECT FROM public.canonical_audit_events WHERE id=:'rejected_audit' AND metadata->>'reason'='Corriger la nature.'),
 'rollback preserves both audited finance decisions and does not record payment');
SELECT 'FINANCE_EXPENSE_FINANCE_DECISION_PASS';
