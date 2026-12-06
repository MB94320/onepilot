\set ON_ERROR_STOP on
\ir finance-operating-ebitda.test.pg.sql
CREATE SCHEMA p6one_delivery;
CREATE SCHEMA p6one_demo_ged;
CREATE SCHEMA p6one_finance_expense;
CREATE FUNCTION p6one_delivery.next_number(uuid,text) RETURNS text LANGUAGE sql
 AS $$ SELECT 'DOC-FIN-FIXTURE-'||gen_random_uuid() $$;
CREATE FUNCTION p6one_finance_expense.line_evidence_storage_verdict(text,boolean) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION p6one_finance_period.bank_evidence_storage(uuid,uuid,uuid,text,boolean) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
\ir finance-expense-draft/finance-expense-line-evidence-ged-transport.fixture.sql
\ir finance-expense-draft/finance-expense-line-evidence-storage.sql
\ir finance-period-command/finance-bank-evidence-storage.sql
ALTER TABLE storage.objects ADD COLUMN owner_id text,ALTER COLUMN id SET DEFAULT gen_random_uuid();
INSERT INTO storage.buckets VALUES ('p6one-demo360-private',false);
ALTER TABLE public.platform_document_catalog ADD COLUMN code text,ADD COLUMN title text,ADD COLUMN phase text,ADD COLUMN version text;
ALTER TABLE public.document_versions ADD COLUMN classification text;
GRANT USAGE ON SCHEMA storage,p6one_demo_ged,p6one_finance_closure TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects,public.platform_document_catalog,public.document_versions TO authenticated;
ALTER TABLE public.platform_document_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_source_catalogue ON public.platform_document_catalog FOR ALL TO authenticated USING (true) WITH CHECK(true);
CREATE POLICY fixture_source_version ON public.document_versions FOR ALL TO authenticated USING (true) WITH CHECK(true);
CREATE POLICY fixture_source_storage ON storage.objects FOR ALL TO authenticated USING (true) WITH CHECK(true);
CREATE POLICY p6one_demo_ged_read_only_bound ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
 USING (bucket_id<>'p6one-demo360-private' OR p6one_demo_ged.object_allowed(name,false));
CREATE POLICY p6one_demo_ged_insert_only_bound ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (bucket_id<>'p6one-demo360-private' OR p6one_demo_ged.object_allowed(name,true));

\ir finance-source-evidence.sql
\ir finance-source-evidence-storage.sql
CREATE OR REPLACE FUNCTION p6one_finance_closure.operating_statement_enabled() RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;
CREATE OR REPLACE FUNCTION p6one_finance_closure.purchase_ingestion_enabled() RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;

SET ROLE authenticated;
SELECT set_config('fixture.actor','00000000-0000-0000-0000-000000000011',false),set_config('fixture.aal','aal2',false),
 set_config('fixture.session','00000000-0000-0000-0000-000000000022',false),set_config('fixture.action','all',false),
 set_config('fixture.documents','visible',false),set_config('fixture.scope','allowed',false);
DO $proof$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; m date:='2026-04-01';
 a uuid:='00000000-0000-0000-0000-000000000011'; b uuid:='00000000-0000-0000-0000-000000000012';
 s1 text:='00000000-0000-0000-0000-000000000022'; s2 text:='00000000-0000-0000-0000-000000000024';
 project uuid:='00000000-0000-0000-0000-000000000101'; supplier uuid:='00000000-0000-0000-0000-000000000311';
 cmd uuid:=gen_random_uuid(); cm uuid:=gen_random_uuid(); cr uuid:=gen_random_uuid(); co uuid:=gen_random_uuid();
 etag text:='9c34d3c21d54095459f9630cf2eec845';
 data jsonb:='{"mimetype":"application/pdf","size":17351,"eTag":"9c34d3c21d54095459f9630cf2eec845"}';
 manifest_input jsonb:=jsonb_build_object('projectId',project,'supplierId',supplier,'currency','EUR','reference','EXTRACT-APR','date','2026-04-30');
 receipt_input jsonb:=jsonb_build_object('projectId',project,'supplierId',supplier,'currency','EUR','reference','RECEIPT-APR','date','2026-04-20');
 r jsonb; manifest jsonb; receipt jsonb; x jsonb; document_id uuid; version_id uuid; source_id uuid;
BEGIN
 BEGIN
  PERFORM public.p6one_finance_source_evidence(t,'reserve','supplier_invoice',m,co,jsonb_set(receipt_input,'{supplierId}','"00000000-0000-0000-0000-000000000999"'));
  RAISE EXCEPTION 'A supplier outside the canonical relationship was accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 r:=public.p6one_finance_source_evidence(t,'reserve','operating_statement',m,cmd,'{"reference":"SOURCE-APR","currency":"EUR"}');
 document_id:=(r->>'documentId')::uuid; version_id:=(r->>'versionId')::uuid;
 IF r->>'state'<>'reserved' OR r->>'canUpload'<>'true' OR public.p6one_finance_source_evidence(
  t,'reserve','operating_statement',m,cmd,'{"reference":"SOURCE-APR","currency":"EUR"}')->>'versionId'<>r->>'versionId'
 THEN RAISE EXCEPTION 'Reservation is not idempotent: %',r; END IF;
 BEGIN
  INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('p6one-demo360-private',
   replace(r->>'path',r->>'versionId',gen_random_uuid()::text),a::text,data);
  RAISE EXCEPTION 'A forged version was accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  INSERT INTO public.platform_document_catalog(id,organization_id,module_key,category)
   VALUES(gen_random_uuid(),t,'finance','operating_statement');
  RAISE EXCEPTION 'Caller created a source outside intake';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.document_versions SET status='ACTIVE' WHERE id=version_id;
 IF FOUND THEN RAISE EXCEPTION 'Caller bypassed independent review'; END IF;
 manifest:=public.p6one_finance_source_evidence(t,'reserve','purchase_extract',m,cm,manifest_input);
 receipt:=public.p6one_finance_source_evidence(t,'reserve','purchase_receipt',m,cr,receipt_input);
 INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES
  ('p6one-demo360-private',r->>'path',a::text,data),
  ('p6one-demo360-private',manifest->>'path',a::text,data),
  ('p6one-demo360-private',receipt->>'path',a::text,data);
 BEGIN
  PERFORM public.p6one_finance_source_evidence(t,'approve','operating_statement',m,cmd,NULL,etag);
  RAISE EXCEPTION 'Uploader approved their own work';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor',b::text,false);
 PERFORM set_config('fixture.session',s2,false);
 IF NOT EXISTS(SELECT FROM storage.objects WHERE name=r->>'path')
 OR public.p6one_finance_source_evidence(t,'list','operating_statement',m)#>>'{documents,0,canReview}'<>'true'
 THEN RAISE EXCEPTION 'Exact source cannot be reviewed'; END IF;
 PERFORM set_config('fixture.documents','denied',false);
 IF EXISTS(SELECT FROM storage.objects WHERE name=r->>'path') THEN RAISE EXCEPTION 'Finance alone disclosed sources'; END IF;
 PERFORM set_config('fixture.documents','allowed',false);
 PERFORM set_config('fixture.scope','denied',false);
 IF EXISTS(SELECT FROM storage.objects WHERE name=r->>'path') THEN RAISE EXCEPTION 'GED alone disclosed sources'; END IF;
 PERFORM set_config('fixture.scope','allowed',false);
 BEGIN
  PERFORM public.p6one_finance_source_evidence(t,'approve','operating_statement',m,cmd,NULL,repeat('a',32));
  RAISE EXCEPTION 'Stale content was approved';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM public.p6one_finance_source_evidence(t,'approve','operating_statement',m,cmd,NULL,etag);
 PERFORM public.p6one_finance_source_evidence(t,'approve','operating_statement',m,cmd,NULL,etag);
 PERFORM public.p6one_finance_source_evidence(t,'approve','purchase_extract',m,cm,NULL,etag);
 PERFORM public.p6one_finance_source_evidence(t,'approve','purchase_receipt',m,cr,NULL,etag);
 PERFORM set_config('fixture.actor',a::text,false);
 PERFORM set_config('fixture.session',s1,false);
 x:=public.p6one_finance_source_evidence(t,'reserve','supplier_invoice',m,co,receipt_input);
 INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('p6one-demo360-private',x->>'path',a::text,data);
 PERFORM set_config('fixture.actor',b::text,false);
 PERFORM set_config('fixture.session',s2,false);
 PERFORM public.p6one_finance_source_evidence(t,'reject','supplier_invoice',m,co,NULL,etag);
 IF public.p6one_finance_source_evidence(t,'list','supplier_invoice',m)#>>'{documents,0,state}' IS DISTINCT FROM 'rejected'
 OR EXISTS(SELECT FROM storage.objects WHERE name=x->>'path')
 OR EXISTS(SELECT FROM public.document_versions WHERE id=(x->>'versionId')::uuid AND status='ACTIVE')
 THEN RAISE EXCEPTION 'Rejected proof could be used or the decision could not be read'; END IF;
 IF NOT EXISTS(SELECT FROM public.document_versions WHERE id=version_id AND status='ACTIVE')
 OR EXISTS(SELECT FROM storage.objects WHERE name=r->>'path' AND owner_id=b::text)
 THEN RAISE EXCEPTION 'Revised proof changed version or owner'; END IF;
 DELETE FROM storage.objects WHERE name=r->>'path';
 IF FOUND THEN RAISE EXCEPTION 'Approved proof was deletable'; END IF;

 PERFORM set_config('fixture.actor',a::text,false);
 PERFORM set_config('fixture.session',s1,false);
 x:=jsonb_set(jsonb_set(current_setting('fixture.jan')::jsonb,'{documentId}',r->'documentId'),'{versionId}',r->'versionId');
 PERFORM public.p6one_finance_operating_statement(t,m,'prepare',0,x);
 x:=jsonb_build_object('kind','FNP','projectId',project,'supplierId',supplier,'currency','EUR','reference','EXTRACT-APR',
  'lineNumber',1,'documentId',manifest->'documentId','versionId',manifest->'versionId',
  'source',jsonb_build_object('coveredThrough','2026-04-30','serviceStart','2026-04-01','serviceEnd','2026-04-20',
   'evidence',jsonb_build_array(jsonb_build_object('kind','receipt','date','2026-04-20','reference','RECEIPT-APR','currency','EUR',
    'minorUnits',10000,'documentId',receipt->'documentId','versionId',receipt->'versionId'))));
 BEGIN
  PERFORM public.p6one_finance_purchase_cutoff(t,m,'prepare',jsonb_set(x,'{source,evidence,0,date}','"2026-04-21"'));
  RAISE EXCEPTION 'A claimed date that differs from independently reviewed proof was accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 source_id:=(public.p6one_finance_purchase_cutoff(t,m,'prepare',x)->>'id')::uuid;
 PERFORM set_config('fixture.actor',b::text,false);
 PERFORM set_config('fixture.session',s2,false);
 PERFORM public.p6one_finance_purchase_cutoff(t,m,'attest',NULL,source_id);
 PERFORM public.p6one_finance_operating_statement(t,m,'attest',1);
 IF public.p6one_finance_operating_statement(t,m,'get')#>>'{monthly,minorUnits}' IS DISTINCT FROM '5000'
 OR public.p6one_finance_purchase_cutoff(t,m,'list')#>>'{lines,0,signedMinorUnits}' IS DISTINCT FROM '10000'
 THEN RAISE EXCEPTION 'Approved GED source could not feed accounting'; END IF;
 PERFORM set_config('fixture.aal','aal1',false);
 IF EXISTS(SELECT FROM storage.objects WHERE name=r->>'path') THEN RAISE EXCEPTION 'AAL1 disclosed a source'; END IF;
 PERFORM set_config('fixture.aal','aal2',false);
 BEGIN
  PERFORM public.p6one_finance_source_evidence('00000000-0000-0000-0000-000000000002','list','operating_statement',m);
  RAISE EXCEPTION 'Another tenant list was visible';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$proof$;
RESET ROLE;
DO $audit$
BEGIN
 IF (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='finance.source_evidence.approve')<>3
 OR EXISTS(SELECT FROM p6one_finance_closure.source_evidence WHERE uploader=reviewer)
 THEN RAISE EXCEPTION 'Reviews are not distinct and exactly audited'; END IF;
END
$audit$;
\ir finance-source-evidence-disable.sql
DO $preserved$
BEGIN
 IF NOT EXISTS (
   SELECT FROM p6one_finance_closure.source_evidence s
   JOIN storage.objects f ON f.bucket_id='p6one-demo360-private' AND f.name=s.path AND f.owner_id=s.uploader::text
   JOIN public.document_versions v ON v.id=s.version_id AND v.organization_id=s.organization_id
   JOIN public.canonical_audit_events a ON a.organization_id=s.organization_id AND a.target_id=s.document_id
      AND a.actor_user_id=s.reviewer AND a.action_key='finance.source_evidence.reject'
   WHERE s.approval IS FALSE AND v.status='PENDING' AND s.reviewed_at IS NOT NULL
      AND a.metadata->>'versionId'=s.version_id::text AND a.metadata->>'etag'=trim(both '"' from lower(f.metadata->>'eTag'))
 )
 THEN RAISE EXCEPTION 'Rejected object, exact version or linked decision was lost'; END IF;
END
$preserved$;
SET ROLE authenticated;
DO $closure$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; m date:='2026-04-01';
BEGIN
 IF public.p6one_finance_source_evidence(t,'list','operating_statement',m)#>>'{documents,0,state}' IS DISTINCT FROM 'approved'
 OR public.p6one_finance_source_evidence(t,'list','operating_statement',m)->>'canReserve' IS DISTINCT FROM 'false'
 THEN RAISE EXCEPTION 'Disable removed approved evidence or kept intake open'; END IF;
END
$closure$;
RESET ROLE;
SELECT 'FINANCE_SOURCE_EVIDENCE_SAME_PRIVATE_VERSION_APPROVAL_CONSUMED_BY_EBITDA_AND_PURCHASES_OK';
