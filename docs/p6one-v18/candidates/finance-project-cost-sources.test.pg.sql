\set ON_ERROR_STOP on
\ir finance-closure-purchase-extract.test.pg.sql
CREATE OR REPLACE FUNCTION p6one_finance_closure.purchase_ingestion_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;
ALTER TABLE public.project_projects ADD COLUMN currency text DEFAULT 'EUR';
ALTER TABLE public.document_versions ADD COLUMN classification text DEFAULT 'INTERNAL';
ALTER TABLE storage.objects ADD COLUMN owner_id text;
INSERT INTO storage.buckets VALUES ('p6one-demo360-private',false);
CREATE SCHEMA p6one_finance_expense;
CREATE TABLE public.finance_expense_reports(id uuid PRIMARY KEY,organization_id uuid,project_id uuid,status text,archived_at timestamptz,
 finance_approved_at timestamptz,finance_approved_by uuid,manager_approved_by uuid);
CREATE TABLE public.finance_expense_items(id uuid PRIMARY KEY,organization_id uuid,project_id uuid,report_id uuid,currency text,
 expense_date date,amount_excluding_tax numeric,amount_including_tax numeric,receipt_status text,archived_at timestamptz);
CREATE TABLE p6one_finance_expense.line_evidence(organization_id uuid,report_id uuid,line_id uuid,document_id uuid,version_id uuid,path text,
 object_id uuid,object_updated_at timestamptz,review_action text,reviewed_by uuid,reserved_by uuid,abandoned_at timestamptz,audit_id bigint);
CREATE FUNCTION p6one_finance_expense.allowed(p_tenant uuid,p_action text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT p_action='READ' AND public.is_organization_member(p_tenant) AND current_setting('fixture.expense',true) IS DISTINCT FROM 'denied'
$$;
-- Exact live Finance proof predicate appears below; only its source rows are synthetic.
CREATE FUNCTION p6one_finance_expense.workflow_finance_proof(p_tenant uuid,p_report uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $evidence$
 SELECT EXISTS (SELECT FROM public.finance_expense_items i WHERE i.organization_id=p_tenant
   AND i.report_id=p_report AND i.archived_at IS NULL)
 AND NOT EXISTS (
  SELECT FROM public.finance_expense_items i
  WHERE i.organization_id=p_tenant AND i.report_id=p_report AND i.archived_at IS NULL
   AND (i.receipt_status IS DISTINCT FROM 'verified' OR NOT EXISTS (
     SELECT FROM p6one_finance_expense.line_evidence l
     JOIN public.platform_document_catalog d ON d.id=l.document_id AND d.organization_id=l.organization_id
     JOIN public.document_versions v ON v.id=l.version_id AND v.organization_id=d.organization_id AND v.document_id=d.id
     JOIN storage.objects o ON o.bucket_id='p6one-demo360-private' AND o.id=l.object_id AND o.name=l.path
       AND o.updated_at=l.object_updated_at AND o.owner_id=l.reserved_by::text
     JOIN storage.buckets b ON b.id=o.bucket_id AND b.public IS FALSE
     JOIN public.canonical_audit_events audit ON audit.id=l.audit_id
       AND audit.organization_id=l.organization_id AND audit.actor_user_id=l.reviewed_by
       AND audit.action_key='finance.expense.evidence.approve' AND audit.target_type='finance_expense_item'
       AND audit.target_id=i.id AND audit.result='success'
     WHERE l.organization_id=p_tenant AND l.report_id=p_report AND l.line_id=i.id
       AND l.review_action='approve' AND l.reviewed_by<>l.reserved_by AND l.audit_id IS NOT NULL AND l.abandoned_at IS NULL
       AND d.module_key='finance' AND d.category='expense_receipt' AND d.source_reference=i.id::text
       AND d.status='approved' AND d.archived_at IS NULL
       AND v.status='ACTIVE' AND upper(v.classification)='INTERNAL'
       AND v.metadata->>'privateFileReference'='storage://p6one-demo360-private/'||l.path
       AND audit.metadata->>'reportId'=p_report::text AND audit.metadata->>'versionId'=l.version_id::text
       AND audit.metadata->>'objectId'=l.object_id::text
   )))
$evidence$;
REVOKE ALL ON FUNCTION p6one_finance_expense.workflow_finance_proof(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.p6one_project_time_cost_projection(p_tenant uuid,p_project uuid,p_month date,p_consumer text)
RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('buckets',jsonb_build_array(
  jsonb_build_object('state','approved','currency','EUR','amount',160.00,'entry_count',1),
  jsonb_build_object('state','submitted','currency','EUR','amount',940.00,'entry_count',1),
  jsonb_build_object('state','rejected','currency','EUR','amount',840.00,'entry_count',1)))
$$;
INSERT INTO public.project_financial_periods(organization_id,project_id,period_start,period_end,actual_cost,purchase_amount,expense_amount) VALUES
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000101','2026-03-01','2026-03-31',275,100,10);
INSERT INTO public.finance_expense_reports VALUES
 ('00000000-0000-0000-0000-000000000991','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000101',
  'finance_approved',NULL,'2026-04-04','00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000011'),
 ('00000000-0000-0000-0000-000000000992','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000101',
  'manager_approved',NULL,NULL,NULL,'00000000-0000-0000-0000-000000000011');
INSERT INTO public.finance_expense_items VALUES
 ('00000000-0000-0000-0000-000000000981','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000101',
 '00000000-0000-0000-0000-000000000991','EUR','2026-03-18',10,12,'verified',NULL),
 ('00000000-0000-0000-0000-000000000982','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000101',
 '00000000-0000-0000-0000-000000000992','EUR','2026-03-18',900,1080,'verified',NULL);
INSERT INTO public.platform_document_catalog VALUES
 ('00000000-0000-0000-0000-000000000651','00000000-0000-0000-0000-000000000001','finance','expense_receipt',
  '00000000-0000-0000-0000-000000000981','approved',NULL,'PDF');
INSERT INTO public.document_versions VALUES
 ('00000000-0000-0000-0000-000000000751','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000651',1,
 '{"privateFileReference":"storage://p6one-demo360-private/00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000651/00000000-0000-0000-0000-000000000751/synthetic.pdf"}','ACTIVE','INTERNAL');
INSERT INTO storage.objects VALUES
 ('00000000-0000-0000-0000-000000000851','p6one-demo360-private',
 '00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000651/00000000-0000-0000-0000-000000000751/synthetic.pdf',
 '2026-04-02','1','{"mimetype":"application/pdf","size":825}','00000000-0000-0000-0000-000000000011');
WITH a AS (
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000001','finance.expense.evidence.approve',
  'finance_expense_item','00000000-0000-0000-0000-000000000981','success',
  '{"reportId":"00000000-0000-0000-0000-000000000991","versionId":"00000000-0000-0000-0000-000000000751","objectId":"00000000-0000-0000-0000-000000000851"}')
 RETURNING id
)
INSERT INTO p6one_finance_expense.line_evidence
 SELECT '00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000991',
 '00000000-0000-0000-0000-000000000981','00000000-0000-0000-0000-000000000651','00000000-0000-0000-0000-000000000751',
 '00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000651/00000000-0000-0000-0000-000000000751/synthetic.pdf',
 '00000000-0000-0000-0000-000000000851','2026-04-02','approve','00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000011',NULL,id
 FROM a;
SELECT set_config('fixture.receipt_for_f23',replace(current_setting('fixture.fnp'),'2027-03','2026-03'),false);
\ir finance-project-cost-sources.sql
SET ROLE authenticated;
SELECT set_config('fixture.actor','00000000-0000-0000-0000-000000000011',false),set_config('fixture.aal','aal2',false),
 set_config('fixture.session','00000000-0000-0000-0000-000000000022',false),set_config('fixture.action','all',false);
DO $proof$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; p uuid:='00000000-0000-0000-0000-000000000101';
 m date:='2026-03-01'; id uuid; r jsonb;
BEGIN
 r:=public.p6one_finance_project_cost_sources(t,p,m);
 IF r->'receiptMinor' IS DISTINCT FROM 'null'::jsonb OR r->'varianceMinor' IS DISTINCT FROM 'null'::jsonb THEN
  RAISE EXCEPTION 'No purchase origin yielded a certified amount'; END IF;
 id:=(public.p6one_finance_purchase_cutoff(t,m,'prepare',current_setting('fixture.receipt_for_f23')::jsonb)->>'id')::uuid;
 IF public.p6one_finance_project_cost_sources(t,p,m)->'receiptMinor' IS DISTINCT FROM 'null'::jsonb THEN
  RAISE EXCEPTION 'Pending purchase leaked into recorded costs'; END IF;
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000012',false);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000024',false);
 PERFORM public.p6one_finance_purchase_cutoff(t,m,'attest',NULL,id);
 r:=public.p6one_finance_project_cost_sources(t,p,m);
 IF (r#>>'{recorded,totalMinor}')::numeric IS DISTINCT FROM 27500 OR (r->>'timeMinor')::numeric IS DISTINCT FROM 16000
 OR (r->>'receiptMinor')::numeric IS DISTINCT FROM 10000 OR (r->>'expenseMinor')::numeric IS DISTINCT FROM 1000
 OR (r->>'varianceMinor')::numeric IS DISTINCT FROM 500 THEN RAISE EXCEPTION 'Unmatched source totals: %',r; END IF;
 PERFORM public.p6one_finance_closure_journal(t,m,'post',gen_random_uuid(),0,'FNP','EUR',7000,'EXTRACT-FNP-1',
  p_evidence_version_id=>'00000000-0000-0000-0000-000000000731',p_source_line_number=>1,p_justification=>'Ajustement séparé');
 IF public.p6one_finance_project_cost_sources(t,p,m) IS DISTINCT FROM r THEN
  RAISE EXCEPTION 'Journal adjustment was added to analytical source totals'; END IF;
 PERFORM set_config('fixture.expense','denied',false);
 r:=public.p6one_finance_project_cost_sources(t,p,m);
 IF r->'expenseMinor' IS DISTINCT FROM 'null'::jsonb OR r->'varianceMinor' IS DISTINCT FROM 'null'::jsonb THEN
  RAISE EXCEPTION 'Expense data or a false reconciliation exposed outside authority'; END IF;
 PERFORM set_config('fixture.expense','allowed',false);
 PERFORM set_config('fixture.documents','denied',false);
 r:=public.p6one_finance_project_cost_sources(t,p,m);
 IF r->'receiptMinor' IS DISTINCT FROM 'null'::jsonb OR r->'expenseMinor' IS DISTINCT FROM 'null'::jsonb THEN
  RAISE EXCEPTION 'Sources returned despite missing evidence'; END IF;
 PERFORM set_config('fixture.documents','allowed',false);
 PERFORM set_config('fixture.aal','aal1',false);
 BEGIN
  PERFORM public.p6one_finance_project_cost_sources(t,p,m);
  RAISE EXCEPTION 'AAL1 disclosed Finance source amounts';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',false);
 BEGIN
  PERFORM public.p6one_finance_project_cost_sources(t,'00000000-0000-0000-0000-000000000102',m);
  RAISE EXCEPTION 'Cost sources leaked across organizations';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$proof$;
RESET ROLE;
\ir finance-project-cost-sources-disable.sql
DO $rollback$
BEGIN
 IF has_function_privilege('authenticated','public.p6one_finance_project_cost_sources(uuid,uuid,date)','EXECUTE') OR
  (SELECT actual_cost FROM public.project_financial_periods WHERE period_start='2026-03-01')<>275 THEN
  RAISE EXCEPTION 'Rollback did not keep recorded values'; END IF;
END
$rollback$;
SELECT 'FINANCE_COST_SOURCES_HISTORICAL_ATTESTED_APPROVED_AND_NO_DOUBLE_COUNT_OK';
