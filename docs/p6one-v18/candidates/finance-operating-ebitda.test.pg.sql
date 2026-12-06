\set ON_ERROR_STOP on
\ir finance-closure-purchase-extract.test.pg.sql

CREATE FUNCTION public.p6_money_reporting_context(p_tenant uuid,p_module text,p_scope text,p_scope_id uuid,p_date date)
RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('reporting_currency',CASE WHEN p_tenant='00000000-0000-0000-0000-000000000001'::uuid
  THEN coalesce(current_setting('fixture.reporting_currency',true),'EUR') END)
$$;
INSERT INTO public.platform_document_catalog VALUES
 ('00000000-0000-0000-0000-000000000641','00000000-0000-0000-0000-000000000001','finance','operating_statement','OPERATING-QA-JAN','approved',NULL,'PDF'),
 ('00000000-0000-0000-0000-000000000642','00000000-0000-0000-0000-000000000001','finance','operating_statement','OPERATING-QA-FEB','approved',NULL,'PDF');
INSERT INTO public.document_versions VALUES
 ('00000000-0000-0000-0000-000000000741','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000641',1,
 '{"privateFileReference":"storage://finance-private/00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000641/00000000-0000-0000-0000-000000000741/synthetic.pdf","operatingStatement":{"month":"2026-01-01","currency":"EUR"}}','ACTIVE'),
 ('00000000-0000-0000-0000-000000000742','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000642',1,
 '{"privateFileReference":"storage://finance-private/00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000642/00000000-0000-0000-0000-000000000742/synthetic.pdf","operatingStatement":{"month":"2026-02-01","currency":"EUR"}}','ACTIVE');
INSERT INTO storage.objects VALUES
 (gen_random_uuid(),'finance-private','00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000641/00000000-0000-0000-0000-000000000741/synthetic.pdf',clock_timestamp(),'1','{"mimetype":"application/pdf","size":825}'),
 (gen_random_uuid(),'finance-private','00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000642/00000000-0000-0000-0000-000000000742/synthetic.pdf',clock_timestamp(),'1','{"mimetype":"application/pdf","size":825}');
CREATE FUNCTION public.operating_statement_fixture(p_month date) RETURNS jsonb
LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('version',1,'currency','EUR','documentId',document_id,'versionId',id,
  'basis','operating_before_journal_and_exclusions',
  'lines',jsonb_build_array(
   jsonb_build_object('category','operatingRevenue','sourceLine','R1','amountMinor',CASE WHEN p_month='2026-01-01' THEN 10000 ELSE 18000 END),
   jsonb_build_object('category','directOperatingCharges','sourceLine','C1','amountMinor',CASE WHEN p_month='2026-01-01' THEN 4000 ELSE 7000 END),
   jsonb_build_object('category','overheads','sourceLine','C2','amountMinor',CASE WHEN p_month='2026-01-01' THEN 1000 ELSE 2000 END),
   jsonb_build_object('category','depreciation','sourceLine','X1','amountMinor',2000),
   jsonb_build_object('category','amortization','sourceLine','X2','amountMinor',1000),
   jsonb_build_object('category','impairments','sourceLine','X3','amountMinor',500)),
  'adjustments',jsonb_build_object('FAE',0,'PCA',0,'FNP',0,'CCA',0))
 FROM public.document_versions WHERE metadata#>>'{operatingStatement,month}'=p_month::text
$$;
SELECT set_config('fixture.jan',public.operating_statement_fixture('2026-01-01')::text,false),
 set_config('fixture.feb',public.operating_statement_fixture('2026-02-01')::text,false),
 set_config('fixture.reporting_currency','EUR',false);

\ir finance-operating-ebitda.sql
DO $reconciled$
DECLARE j jsonb;
BEGIN
 j:=p6one_finance_closure.operating_journal('00000000-0000-0000-0000-000000000001','2027-03-01','EUR');
 IF j#>>'{amounts,FNP}' IS DISTINCT FROM '7000' OR j#>>'{amounts,CCA}' IS DISTINCT FROM '-10000'
 OR p6one_finance_closure.operating_candidate_amount(
   jsonb_set(current_setting('fixture.jan')::jsonb,'{adjustments}',j->'amounts'),j)<>8000
 THEN RAISE EXCEPTION 'Verified journal expenses were not included once or excluded items were subtracted'; END IF;
END
$reconciled$;

SET ROLE authenticated;
SELECT set_config('fixture.actor','00000000-0000-0000-0000-000000000011',false),set_config('fixture.aal','aal2',false),
 set_config('fixture.session','00000000-0000-0000-0000-000000000022',false),set_config('fixture.action','all',false);
DO $proof$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; p date:='2026-01-01'; q date:='2026-02-01';
 a jsonb:=current_setting('fixture.jan')::jsonb; b jsonb:=current_setting('fixture.feb')::jsonb; r jsonb;
BEGIN
 BEGIN
  PERFORM public.p6one_finance_operating_statement(t,p,'prepare',0,jsonb_set(a,'{adjustments,FNP}',to_jsonb(100)));
  RAISE EXCEPTION 'Unreconciled adjustments accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_operating_statement(t,p,'prepare',0,jsonb_set(a,'{versionId}',b->'versionId'));
  RAISE EXCEPTION 'Another month/document version was accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_operating_statement(t,p,'prepare',0,jsonb_set(a,'{basis}','"already_adjusted"'));
  RAISE EXCEPTION 'Pre-adjusted accounting source double-counted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_operating_statement('00000000-0000-0000-0000-000000000002',p,'get');
  RAISE EXCEPTION 'Another tenant returned an EBITDA';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM public.p6one_finance_operating_statement(t,p,'prepare',0,a);
 BEGIN
  PERFORM public.p6one_finance_operating_statement(t,p,'attest',1);
  RAISE EXCEPTION 'Self attestation accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.p6one_finance_operating_statement(t,p,'get')->'monthly' IS DISTINCT FROM 'null'::jsonb THEN
  RAISE EXCEPTION 'Unattested EBITDA exposed'; END IF;
 PERFORM public.p6one_finance_operating_statement(t,q,'prepare',0,b);
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000012',false);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000024',false);
 PERFORM public.p6one_finance_operating_statement(t,p,'attest',1);
 r:=public.p6one_finance_operating_statement(t,q,'get');
 IF r#>>'{ytd,covered}' IS DISTINCT FROM '1' OR r#>'{ytd,minorUnits}' IS DISTINCT FROM 'null'::jsonb THEN
  RAISE EXCEPTION 'YTD partial coverage treated as complete'; END IF;
 PERFORM public.p6one_finance_operating_statement(t,q,'attest',1);
 PERFORM public.p6one_finance_operating_statement(t,q,'attest',1);
 r:=public.p6one_finance_operating_statement(t,q,'get');
 IF r#>>'{monthly,minorUnits}' IS DISTINCT FROM '9000' OR r#>>'{ytd,minorUnits}' IS DISTINCT FROM '14000'
 OR r#>>'{monthly,versionId}' IS DISTINCT FROM b->>'versionId' THEN
  RAISE EXCEPTION 'Monthly/YTD values or provenance do not match'; END IF;
 PERFORM set_config('fixture.documents','denied',false);
 IF public.p6one_finance_operating_statement(t,q,'get')->'monthly' IS DISTINCT FROM 'null'::jsonb THEN
  RAISE EXCEPTION 'EBITDA exposed without its proof'; END IF;
 PERFORM set_config('fixture.documents','allowed',false);
 PERFORM set_config('fixture.reporting_currency','USD',false);
 IF public.p6one_finance_operating_statement(t,q,'get')->'monthly' IS DISTINCT FROM 'null'::jsonb THEN
  RAISE EXCEPTION 'Different currency was implicitly converted'; END IF;
 PERFORM set_config('fixture.reporting_currency','EUR',false);
 PERFORM public.p6one_finance_closure_journal(t,p,'lock',gen_random_uuid(),0);
 r:=public.p6one_finance_operating_statement(t,q,'get');
 IF r#>>'{ytd,covered}' IS DISTINCT FROM '1' OR r#>'{ytd,minorUnits}' IS DISTINCT FROM 'null'::jsonb THEN
  RAISE EXCEPTION 'Changed journal revision was still counted'; END IF;
END
$proof$;
RESET ROLE;
DO $audit$
BEGIN
 IF (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='finance.ebitda.attest')<>2 THEN
  RAISE EXCEPTION 'Attestation audit not idempotent'; END IF;
END
$audit$;
\ir finance-operating-ebitda-disable.sql
SET ROLE authenticated;
DO $disable$
BEGIN
 IF public.p6one_finance_operating_statement('00000000-0000-0000-0000-000000000001','2026-02-01','get')->>'canPrepare'
 IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Rollback did not disable write'; END IF;
 IF public.p6one_finance_operating_statement('00000000-0000-0000-0000-000000000001','2026-02-01','get')#>>'{monthly,minorUnits}'
 IS DISTINCT FROM '9000' THEN RAISE EXCEPTION 'Rollback removed qualified EBITDA'; END IF;
END
$disable$;
RESET ROLE;
SELECT 'FINANCE_EBITDA_MONTH_YTD_JOURNAL_GED_ATTESTATION_OK';
