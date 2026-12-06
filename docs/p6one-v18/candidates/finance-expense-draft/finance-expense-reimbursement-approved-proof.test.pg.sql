\set ON_ERROR_STOP on
\ir finance-expense-bank-evidence-target.test.pg.sql

-- Start both intake types on the approved expense workflow already exercised above.
ALTER TABLE public.project_projects ADD COLUMN currency text;
CREATE TABLE public.project_financial_periods(id uuid PRIMARY KEY,organization_id uuid,project_id uuid,
 archived_at timestamptz,invoice_date date,invoice_reference text,collected_amount numeric,invoiced_amount numeric,collection_status text);
ALTER TABLE public.platform_document_catalog ADD COLUMN code text,ADD COLUMN title text,ADD COLUMN file_format text,
 ADD COLUMN version text,ADD COLUMN updated_at timestamptz;
ALTER TABLE public.document_versions ADD COLUMN version_number integer;
ALTER TABLE public.platform_document_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_documents ON public.platform_document_catalog FOR ALL TO authenticated USING (true) WITH CHECK(true);
CREATE POLICY fixture_versions ON public.document_versions FOR ALL TO authenticated USING (true) WITH CHECK(true);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.platform_document_catalog,public.document_versions TO authenticated;
GRANT USAGE ON SCHEMA storage,p6one_demo_ged,auth TO authenticated;
GRANT SELECT,INSERT ON storage.objects TO authenticated;
CREATE SCHEMA p6one_delivery;
CREATE SCHEMA p6one_billing_drafts;
CREATE FUNCTION p6one_delivery.next_number(uuid,text) RETURNS text LANGUAGE sql AS 'SELECT gen_random_uuid()::text';
CREATE FUNCTION p6one_billing_drafts.invoice_bdf_source(uuid,text,text,text) RETURNS boolean LANGUAGE sql STABLE AS 'SELECT true';
CREATE FUNCTION p6one_billing_drafts.invoice_projection(p_tenant uuid,p_invoice uuid,p_mode text) RETURNS jsonb
LANGUAGE plpgsql STABLE AS $$
DECLARE
 v_invoice record;
 v_credit bigint;
 v_collected bigint;
BEGIN
 SELECT 'invoice'::text AS kind,'BDF-QA'::text AS bdf_reference,CURRENT_DATE AS issued_at,'{}'::jsonb AS snapshot INTO v_invoice;
 SELECT coalesce(sum((amount*100)::bigint),0) INTO v_collected FROM (VALUES(0)) x(amount);
 RETURN jsonb_build_object('kind',v_invoice.kind,'currency','EUR','reference','TEST-INV-01',
  'issuedAt',v_invoice.issued_at,'dueOn',v_invoice.snapshot->'dueOn','collectedCents',v_collected,
  'outstandingCents',100000);
END
$$;
CREATE FUNCTION public.p6one_finance_collection_allocation(uuid,uuid,uuid,text,uuid,timestamptz,numeric,date,text,uuid)
RETURNS jsonb LANGUAGE sql STABLE AS 'SELECT null::jsonb';
CREATE OR REPLACE FUNCTION p6one_demo_ged.object_allowed(p_name text,p_write boolean) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $storage$
DECLARE parts text[]:=string_to_array(p_name,'/'); verdict boolean;
BEGIN
 IF cardinality(parts)<>4 OR parts[4]<>'bank-attestation.pdf' THEN RETURN NOT p_write; END IF;
 verdict:=p6one_finance_period.bank_evidence_storage(parts[1]::uuid,parts[2]::uuid,parts[3]::uuid,p_name,p_write);
 RETURN coalesce(verdict,NOT p_write);
END
$storage$;
CREATE POLICY fixture_bank_storage ON storage.objects TO authenticated
 USING (p6one_demo_ged.object_allowed(name,false))
 WITH CHECK (owner_id=auth.uid()::text AND p6one_demo_ged.object_allowed(name,true));

\ir ../finance-period-command/finance-bank-evidence.sql
\ir ../finance-billing-documents/finance-billing-invoice-bank-evidence.sql
SELECT 'BANK_SHARED_PREDECESSORS '||md5(pg_get_functiondef('p6one_finance_period.bank_evidence_core(uuid,uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean,uuid)'::regprocedure))
 ||' '||md5(pg_get_functiondef('public.p6one_finance_bank_evidence_row(uuid,uuid,boolean)'::regprocedure))
 ||' '||md5(pg_get_functiondef('p6one_finance_period.bank_evidence_storage(uuid,uuid,uuid,text,boolean)'::regprocedure));
\ir finance-expense-bank-evidence.sql

ALTER FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RENAME TO fixture_outgoing_authorize;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT 'tenant',uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN $2='finance' AND $4='finance.collections' THEN current_setting('fixture.incoming',true)='yes'
  WHEN $2='projects' AND $4='project' AND $3='READ' THEN current_setting('fixture.incoming',true)='yes'
  ELSE public.fixture_outgoing_authorize($1,$2,$3,$4,$5) END
$$;
\set outgoing 'QA-EXP-OUTGOING-001'
\set reserve_out '00000000-0000-0000-0000-0000000000a1'
\set approve_out '00000000-0000-0000-0000-0000000000a2'
\set record_out '00000000-0000-0000-0000-0000000000a3'
\set incoming '00000000-0000-0000-0000-0000000000a4'
\set incoming_project '00000000-0000-0000-0000-0000000000a5'
\set incoming_period '00000000-0000-0000-0000-0000000000a6'
INSERT INTO public.project_projects(id,organization_id,currency) VALUES(:'incoming_project',:'tenant','EUR');
INSERT INTO public.project_financial_periods VALUES(:'incoming_period',:'tenant',:'incoming_project',NULL,CURRENT_DATE,'LEGACY-QA-001',0,100,'not_due');
SELECT CURRENT_DATE::text AS transfer_date \gset
SET ROLE authenticated;
SELECT set_config('fixture.actor',:'treasury',false);
SELECT set_config('fixture.session',:'treasury_session',false);
SET fixture.aal='aal2';
SET fixture.expense='yes';
SET fixture.finance='no';
SET fixture.treasury='yes';
SELECT pg_temp.assert_eq(public.p6one_finance_expense_bank_evidence(:'tenant',:'report','scope',NULL) @>
 '{"canDeposit":true,"canReview":false}','outgoing scope projection is exact and Treasury-only');
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_expense_bank_evidence(%L,%L,%L,%L,1,CURRENT_DATE,%L)',
 :'tenant',:'report','reserve',:'outgoing',:'reserve_out'),'42501','a partial amount cannot attest the full approved reimbursement');
SELECT entry->>'path' AS file_out,entry->>'versionId' AS version_out,entry->>'documentId' AS document_out
 FROM public.p6one_finance_expense_bank_evidence(:'tenant',:'report','reserve',:'outgoing',:'amount',:'transfer_date',
  :'reserve_out',p_synthetic=>true) entry \gset
SELECT pg_temp.assert_eq(public.p6one_finance_expense_bank_evidence(:'tenant',:'report','reserve',:'outgoing',:'amount',
 :'transfer_date',:'reserve_out',p_synthetic=>true)->>'path'=:'file_out','reserve replay preserves exact outgoing object');
INSERT INTO storage.objects(id,bucket_id,name,owner_id,metadata,updated_at)
 VALUES(gen_random_uuid(),'p6one-demo360-private',:'file_out',:'treasury','{"mimetype":"application/pdf","size":600}',clock_timestamp());
SELECT entry->>'objectId' AS object_out,entry->>'uploadedAt' AS uploaded_out
 FROM public.p6one_finance_expense_bank_evidence(:'tenant',:'report','get',:'outgoing') entry \gset
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_bank_evidence(%L,%L,%L,%L,NULL,NULL,%L,%L,%L,%L)',
 :'tenant',:'report','approve',:'outgoing',:'approve_out',:'version_out',:'object_out',:'uploaded_out'),'42501','author cannot approve his bank proof');
SELECT set_config('fixture.actor',:'finance',false);
SET fixture.session='00000000-0000-0000-0000-000000000099';
SET fixture.finance='yes';
SET fixture.treasury='no';
SELECT pg_temp.assert_eq((SELECT count(*)=1 FROM storage.objects WHERE name=:'file_out'),'independent reviewer opens the exact outgoing PDF');
SELECT data->>'auditId' AS review_out
 FROM public.p6one_finance_expense_bank_evidence(:'tenant',:'report','approve',:'outgoing',NULL,NULL,:'approve_out',
  :'version_out',:'object_out',:'uploaded_out') data \gset
SELECT pg_temp.assert_eq(public.p6one_finance_expense_bank_evidence(:'tenant',:'report','get',:'outgoing')->>'state'='approved',
 'expense proof approval persists');
SELECT pg_temp.assert_eq(public.p6one_finance_expense_bank_evidence(:'tenant',:'report','scope',NULL) @>
 '{"canDeposit":false,"canReview":true}','outgoing reviewer cannot upload');
RESET ROLE;
SELECT pg_temp.assert_eq((SELECT status='finance_approved' AND paid_at IS NULL FROM public.finance_expense_reports WHERE id=:'report'),
 'evidence review does not itself record a payment');
SELECT pg_temp.assert_eq(EXISTS(SELECT FROM public.document_versions WHERE id=:'version_out'
 AND metadata ? 'expenseReimbursement' AND NOT metadata ? 'bankReceipt'
 AND metadata#>>'{expenseReimbursement,direction}'='out'),
 'outgoing evidence cannot be interpreted as incoming');
SELECT updated_at AS pre_record FROM public.finance_expense_reports WHERE id=:'report' \gset
SET ROLE authenticated;
SELECT set_config('fixture.actor',:'treasury',false);
SELECT set_config('fixture.session',:'treasury_session',false);
SET fixture.finance='no';
SET fixture.treasury='yes';
SET fixture.incoming='yes';
SELECT pg_temp.assert_throws(format('SELECT public.p6one_finance_invoice_bank_evidence(%L,%L,%L,%L,5,CURRENT_DATE,%L)',
 :'tenant',:'incoming','reserve',:'outgoing',gen_random_uuid()),'PT409','outgoing bank reference cannot be reused as an invoice receipt');
SELECT pg_temp.assert_eq(public.p6one_finance_invoice_bank_evidence(:'tenant',:'incoming','reserve','QA-IN-001',
 5,CURRENT_DATE,gen_random_uuid())->>'invoiceId'=:'incoming','issued-invoice incoming wrapper retains its exact target');
SELECT pg_temp.assert_eq(public.p6one_finance_bank_evidence(:'tenant',:'incoming_project',:'incoming_period','get','QA-LEGACY-IN')->>'state'='missing',
 'legacy project-period incoming wrapper remains operational');
\ir finance-expense-reimbursement-approved-proof.checks.sql
SELECT pg_temp.assert_eq(public.p6one_finance_expense_reimbursement(:'tenant',:'report','record',:'outgoing',
 :'record_out',:'pre_record')->>'status'='paid','the canonical expense action records the exact approved outgoing movement');
RESET ROLE;
\ir finance-expense-bank-evidence-rollback.sql
SELECT pg_temp.assert_eq(to_regprocedure('public.p6one_finance_expense_bank_evidence(uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean)') IS NULL
 AND EXISTS(SELECT FROM public.document_versions WHERE id=:'version_out' AND status='ACTIVE')
 AND EXISTS(SELECT FROM public.canonical_audit_events WHERE id=:'review_out'),
 'rollback closes outgoing intake and preserves evidence and audit');
SELECT 'FINANCE_BANK_SHARED_EXPENSE_OUTFLOW_PASS';
