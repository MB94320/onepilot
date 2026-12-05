\set ON_ERROR_STOP on
\ir finance-expense-line-evidence-base.fixture.sql
CREATE SCHEMA storage;
CREATE SCHEMA p6one_demo_ged;
CREATE SCHEMA p6one_delivery;
CREATE SEQUENCE p6one_delivery.fixture_document_sequence;
CREATE FUNCTION p6one_delivery.next_number(uuid,text) RETURNS text LANGUAGE sql AS $$
 SELECT 'DOC-2026-'||lpad(nextval('p6one_delivery.fixture_document_sequence')::text,3,'0') WHERE $2='document'
$$;
CREATE TABLE storage.buckets(id text PRIMARY KEY, public boolean NOT NULL);
CREATE TABLE storage.objects(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text NOT NULL REFERENCES storage.buckets,id_unused text,
 name text NOT NULL,owner_id text NOT NULL,metadata jsonb NOT NULL,updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 UNIQUE(bucket_id,name)
);
CREATE TABLE public.platform_document_catalog(
 id uuid PRIMARY KEY,organization_id uuid,code text CHECK (code ~ '^DOC-[0-9]{4}-[0-9]{3}$'),title text,module_key text,phase text,category text,file_format text,
 version text,status text,source_reference text,download_url text,archived_at timestamptz,updated_at timestamptz
);
CREATE TABLE public.document_versions(
 id uuid PRIMARY KEY,organization_id uuid,document_id uuid REFERENCES public.platform_document_catalog,version_number integer,metadata jsonb,
 classification text,status text
);
CREATE TABLE public.platform_access_grants(
 organization_id uuid,user_id uuid,employee_id uuid,module_key text,status text,archived_at timestamptz,
 submodule_keys text[],action_keys jsonb,can_export boolean,suspended_at timestamptz,effect text,starts_at timestamptz,ends_at timestamptz
);
CREATE TABLE public.canonical_access_grants(
 organization_id uuid,user_id uuid,module_key text,permission_key text,scope_key text,scope_id uuid,reason text,
 effect text,revoked_at timestamptz,starts_at timestamptz,ends_at timestamptz
);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_document_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage,p6one_demo_ged TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.platform_document_catalog,public.document_versions TO authenticated;
CREATE POLICY catalogue_read ON public.platform_document_catalog FOR SELECT TO authenticated USING (true);
CREATE POLICY future_catalogue_write ON public.platform_document_catalog FOR ALL TO authenticated USING (true) WITH CHECK(true);
CREATE POLICY future_version_write ON public.document_versions FOR ALL TO authenticated USING (true) WITH CHECK(true);
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql AS 'SELECT false';
CREATE FUNCTION p6one_demo_ged.managed_version_download(uuid,uuid,uuid) RETURNS boolean LANGUAGE sql AS 'SELECT false';
CREATE FUNCTION p6one_demo_ged.managed_version_veto(uuid,uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('fixture.ged_veto',true)='yes' AND $2 IS NOT NULL $$;
SET fixture.ged_veto='no';
INSERT INTO storage.buckets VALUES ('p6one-demo360-private',false);
\ir finance-expense-line-evidence-ged-transport.fixture.sql
REVOKE ALL ON FUNCTION p6one_demo_ged.object_allowed(text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION p6one_demo_ged.object_allowed(text,boolean) TO authenticated;
CREATE POLICY ged_read ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id='p6one-demo360-private' AND p6one_demo_ged.object_allowed(name,false));
CREATE POLICY ged_read_bound ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
 USING (bucket_id<>'p6one-demo360-private' OR p6one_demo_ged.object_allowed(name,false));
CREATE POLICY ged_write ON storage.objects FOR INSERT TO authenticated
 WITH CHECK (bucket_id='p6one-demo360-private' AND owner_id=auth.uid()::text AND p6one_demo_ged.object_allowed(name,true));
CREATE POLICY ged_write_bound ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (bucket_id<>'p6one-demo360-private' OR (owner_id=auth.uid()::text AND p6one_demo_ged.object_allowed(name,true)));
CREATE POLICY ged_no_update ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (bucket_id<>'p6one-demo360-private') WITH CHECK (bucket_id<>'p6one-demo360-private');
CREATE POLICY ged_no_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
 USING (bucket_id<>'p6one-demo360-private');
ALTER FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RENAME TO fixture_workflow_authorize;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT 'tenant',uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN $2='documents' THEN $1='00000000-0000-0000-0000-000000000001'
     AND $3 IN ('READ','WRITE','APPROVE') AND ($3<>'APPROVE' OR current_setting('fixture.approval',true)='yes')
   WHEN $2='finance' AND $3='VALIDATE' THEN current_setting('fixture.approval',true)='yes' AND $4='tenant'
   ELSE public.fixture_workflow_authorize($1,$2,$3,$4,$5) END
$$;
INSERT INTO public.organization_members(organization_id,user_id,status) VALUES
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000013','active');
INSERT INTO public.hr_employees (id,organization_id,user_id,first_name,last_name,employee_number,is_active) VALUES
 ('00000000-0000-0000-0000-000000000033','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000013',
  'Recette','Lecteur','QA-EXP-003',true);

\ir finance-expense-line-evidence.sql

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
\set other '00000000-0000-0000-0000-000000000013'
\set reserve '00000000-0000-0000-0000-000000000060'
\set review '00000000-0000-0000-0000-000000000061'
\set line '00000000-0000-0000-0000-000000000051'
SET ROLE authenticated;
SELECT set_config('fixture.actor',:'owner',false);
SET fixture.session='00000000-0000-0000-0000-000000000021';
SET fixture.aal='aal2';
SET fixture.expense='yes';
SET fixture.write='yes';
SELECT data#>>'{report,id}' AS report,data#>>'{report,updated_at}' AS revision
 FROM public.p6one_finance_expense_draft(:'tenant','2026-01-01','save','00000000-0000-0000-0000-000000000041',NULL,NULL,false,
 '[{"id":"00000000-0000-0000-0000-000000000051","expenseDate":"2026-01-03","nature":"Rail","netCents":1000,"vatCents":200}]') data \gset
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_line_evidence(%L,%L,%L,%L)', :'tenant',:'line','reserve',:'reserve'),'42501','unsubmitted draft cannot attach');
SELECT public.p6one_finance_expense_workflow(:'tenant',:'report','submit','00000000-0000-0000-0000-000000000042',:'revision');
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_line_evidence(%L,%L,%L,%L)', :'tenant',:'line','reserve',:'reserve'),'PT503','core fails closed before Storage adapter');
RESET ROLE;
\ir finance-expense-line-evidence-storage.sql
\ir finance-expense-line-evidence-storage-rollback.sql
SELECT pg_temp.assert_eq(md5(replace(pg_get_functiondef('p6one_demo_ged.object_allowed(text,boolean)'::regprocedure),chr(13),''))=
 'd42d8d724cbbed2686747649e4763fce','empty Storage rollback restores the exact GED transport');
\ir finance-expense-line-evidence-storage.sql

SET ROLE authenticated;
SELECT data->>'path' AS file,data->>'versionId' AS version,data->>'documentId' AS document
 FROM public.p6one_finance_expense_line_evidence(:'tenant',:'line','reserve',:'reserve') data \gset
SELECT pg_temp.assert_eq(public.p6one_finance_expense_line_evidence(:'tenant',:'line','reserve',:'reserve')->>'path'=:'file','reserve replay returns the same exact path');
WITH changed AS (UPDATE public.document_versions SET status='ACTIVE' WHERE id=:'version' RETURNING id)
SELECT pg_temp.assert_eq(NOT EXISTS(SELECT FROM changed),'owner cannot directly publish sensitive evidence even with broad catalogue write');
WITH removed AS (DELETE FROM public.platform_document_catalog WHERE id=:'document' RETURNING id)
SELECT pg_temp.assert_eq(NOT EXISTS(SELECT FROM removed),'owner cannot discard the evidence audit by deleting the document');
RESET ROLE;
UPDATE p6one_finance_expense.line_evidence SET expires_at=now()-interval '1 minute' WHERE version_id=:'version';
SET ROLE authenticated;
SELECT pg_temp.assert_eq(public.p6one_finance_expense_line_evidence(:'tenant',:'line','get')->>'state'='expired','old empty reservation expires');
SELECT pg_temp.assert_throws(format('insert into storage.objects(bucket_id,name,owner_id,metadata) values (%L,%L,%L,%L)',
 'p6one-demo360-private',:'file',:'owner','{"size":12,"mimetype":"application/pdf"}'),'42501','expired path cannot accept upload');
\set reserve '00000000-0000-0000-0000-000000000062'
SELECT data->>'path' AS file,data->>'versionId' AS version,data->>'documentId' AS document
 FROM public.p6one_finance_expense_line_evidence(:'tenant',:'line','reserve',:'reserve') data \gset
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_line_evidence(%L,%L,%L,%L,%L,%L,%L)', :'tenant',:'line','approve',:'review',:'version','00000000-0000-0000-0000-000000000088','2000-01-01'),'42501','uploader cannot change verified status');
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_line_evidence(%L,%L,%L)', :'outside',:'line','get'),'42501','cross-tenant lookup refused');
SELECT set_config('fixture.actor',:'manager',false);
SET fixture.session='00000000-0000-0000-0000-000000000022';
SET fixture.approval='yes';
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_line_evidence(%L,%L,%L,%L,%L,%L,%L)', :'tenant',:'line','approve',:'review',:'version','00000000-0000-0000-0000-000000000088','2000-01-01'),'PT409','review without a real bound object is rejected');
SELECT set_config('fixture.actor',:'owner',false);
SET fixture.session='00000000-0000-0000-0000-000000000021';
SELECT pg_temp.assert_throws(format('insert into storage.objects(bucket_id,name,owner_id,metadata) values (%L,%L,%L,%L)',
 'p6one-demo360-private',:'file',:'manager','{"size":12,"mimetype":"application/pdf"}'),'42501','object impersonation refused');
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata)
 VALUES('p6one-demo360-private',:'file',:'owner','{"size":12,"mimetype":"application/pdf"}');
SELECT set_config('fixture.actor',:'other',false);
SET fixture.session='00000000-0000-0000-0000-000000000023';
SELECT pg_temp.assert_eq((SELECT count(*)=0 FROM storage.objects WHERE name=:'file')
 AND (SELECT count(*)=0 FROM public.platform_document_catalog WHERE id=:'document')
 AND (SELECT count(*)=0 FROM public.document_versions WHERE id=:'version'),
 'unrelated same-tenant Documents reader sees no catalogue, version or private object');
SELECT set_config('fixture.actor',:'manager',false);
SET fixture.session='00000000-0000-0000-0000-000000000022';
SELECT pg_temp.assert_eq(public.p6one_finance_expense_line_evidence(:'tenant',:'line','get')->>'path'=:'file'
 AND (SELECT count(*)=1 FROM storage.objects WHERE name=:'file'),'related reviewer can read only the exact pending object');
SELECT data->>'objectId' AS object,data->>'uploadedAt' AS uploaded
 FROM public.p6one_finance_expense_line_evidence(:'tenant',:'line','get') data \gset
SELECT pg_temp.assert_eq(public.p6one_finance_expense_line_evidence(:'tenant',:'line','get')->>'canReview'='true','the authorized reviewer sees decision controls');
SELECT pg_temp.assert_throws(format('select public.p6one_finance_expense_line_evidence(%L,%L,%L,%L,%L,%L,%L)',
 :'tenant',:'line','approve',:'review',:'version',:'object','2000-01-01'),'PT409','a stale preview cannot approve the object');
SET fixture.ged_veto='yes';
SELECT pg_temp.assert_eq((SELECT count(*)=0 FROM storage.objects WHERE name=:'file'),'explicit GED denial overrides the related reviewer');
SET fixture.ged_veto='no';
SELECT data->>'auditId' AS review_audit
 FROM public.p6one_finance_expense_line_evidence(:'tenant',:'line','approve',:'review',:'version',:'object',:'uploaded') data \gset
SELECT pg_temp.assert_eq(public.p6one_finance_expense_line_evidence(:'tenant',:'line','approve',:'review',:'version',:'object',:'uploaded')->>'auditId'=:'review_audit',
 'decision replay preserves audit');
RESET ROLE;
SELECT pg_temp.assert_eq(EXISTS(SELECT FROM public.finance_expense_items WHERE id=:'line' AND receipt_status='verified' AND receipt_url IS NULL)
 AND EXISTS(SELECT FROM public.finance_expense_reports WHERE id=:'report' AND status='submitted' AND total_amount=12)
 AND EXISTS(SELECT FROM public.canonical_audit_events WHERE id=:'review_audit' AND metadata->>'versionId'=:'version'),
 'review binds the version and changes only receipt status with audit');
\set ON_ERROR_STOP off
\ir finance-expense-line-evidence-storage-rollback.sql
\ir finance-expense-line-evidence-rollback.sql
\set ON_ERROR_STOP on
SELECT pg_temp.assert_eq(to_regclass('p6one_finance_expense.line_evidence') IS NOT NULL AND
 position('p6one_finance_expense.line_evidence_storage_verdict(' IN
 pg_get_functiondef('p6one_demo_ged.object_allowed(text,boolean)'::regprocedure))>0,'unsafe rollbacks refused and protect the private evidence');
SELECT 'FINANCE_EXPENSE_EXACT_PRIVATE_EVIDENCE_PASS';
