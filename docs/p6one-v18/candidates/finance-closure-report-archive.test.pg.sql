\set ON_ERROR_STOP on
\ir finance-closure-management-checklist.test.pg.sql
CREATE SCHEMA p6one_delivery;
CREATE SCHEMA p6one_demo_ged;
CREATE FUNCTION p6one_delivery.next_number(p_tenant uuid,p_entity text) RETURNS text LANGUAGE sql
 AS $$ SELECT 'DOCUMENT-2026-099' $$;
CREATE FUNCTION p6one_demo_ged.object_allowed(p_name text,p_write boolean) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT p_name='legacy-fixture.pdf' AND NOT p_write $$;
GRANT USAGE ON SCHEMA auth,storage,p6one_demo_ged TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects,public.platform_document_catalog,public.document_versions TO authenticated;
ALTER TABLE storage.objects ADD COLUMN owner_id text, ADD COLUMN metadata jsonb;
INSERT INTO storage.buckets VALUES ('p6one-demo360-private',false);
INSERT INTO storage.objects(bucket_id,name) VALUES ('p6one-demo360-private','legacy-fixture.pdf');
ALTER TABLE public.platform_document_catalog ADD COLUMN code text,ADD COLUMN title text,ADD COLUMN module_key text,
 ADD COLUMN phase text,ADD COLUMN category text,ADD COLUMN file_format text,ADD COLUMN version text,ADD COLUMN status text,ADD COLUMN source_reference text;
ALTER TABLE public.document_versions ADD COLUMN version_number integer,ADD COLUMN classification text;
CREATE TABLE public.canonical_audit_events(actor_user_id uuid,organization_id uuid,action_key text,target_type text,target_id uuid,result text,metadata jsonb);
ALTER TABLE public.platform_document_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE POLICY archive_test_legacy_catalogue ON public.platform_document_catalog FOR ALL TO authenticated USING (true) WITH CHECK(true);
CREATE POLICY archive_test_legacy_version ON public.document_versions FOR ALL TO authenticated USING (true) WITH CHECK(true);
CREATE POLICY archive_test_legacy_storage ON storage.objects FOR ALL TO authenticated USING (true) WITH CHECK(true);
CREATE POLICY p6one_demo_ged_read_only_bound ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
 USING (bucket_id<>'p6one-demo360-private' OR p6one_demo_ged.object_allowed(name,false));
CREATE POLICY p6one_demo_ged_insert_only_bound ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (bucket_id<>'p6one-demo360-private' OR p6one_demo_ged.object_allowed(name,true));

CREATE OR REPLACE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_permission text,p_scope text,p_object uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant) AND p_module='documents' AND
  (p_permission='READ' AND p_scope='document' AND p_object IS NOT NULL AND current_setting('fixture.ged',true)='visible'
   OR p_permission='WRITE' AND p_scope='tenant' AND p_object IS NULL AND current_setting('fixture.ged_write',true)='allowed')
$$;
\ir finance-closure-report-archive.sql
SET ROLE authenticated;
SELECT set_config('fixture.scope','allowed',false),set_config('fixture.ged','visible',false),set_config('fixture.ged_write','allowed',false),
 set_config('fixture.actor','00000000-0000-0000-0000-000000000011',false),set_config('fixture.aal','aal2',false),set_config('fixture.readonly','no',false);
SELECT public.p6one_finance_closure_report_archive('00000000-0000-0000-0000-000000000001','month','2026-03-01',6,'FR','reserve','9c34d3c21d54095459f9630cf2eec845') AS reservation \gset
SELECT set_config('fixture.reservation',:'reservation',false);
DO $checks$
DECLARE r jsonb:=current_setting('fixture.reservation')::jsonb;
 t uuid:='00000000-0000-0000-0000-000000000001';
 p date:='2026-03-01';
BEGIN
 IF r->>'status' IS DISTINCT FROM 'reserved' OR EXISTS(SELECT FROM public.platform_document_catalog WHERE id=(r->>'documentId')::uuid)
 THEN RAISE EXCEPTION 'Reservation published metadata early'; END IF;
 BEGIN
  BEGIN
  PERFORM public.p6one_finance_closure_report_archive(t,'month',p,6,'FR','publish','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
  RAISE EXCEPTION 'Published with a different digest';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM public.p6one_finance_closure_report_archive(t,'month',p,6,'FR','publish','9c34d3c21d54095459f9630cf2eec845');
  RAISE EXCEPTION 'Published without file';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_report_archive(t,'month',p,5,'FR','reserve','9c34d3c21d54095459f9630cf2eec845');
  RAISE EXCEPTION 'Allowed stale revision';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_report_archive('00000000-0000-0000-0000-000000000002','month',p,6,'FR','reserve','9c34d3c21d54095459f9630cf2eec845');
  RAISE EXCEPTION 'Allowed another tenant';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000012',false);
 BEGIN
  INSERT INTO storage.objects VALUES ('p6one-demo360-private',r->>'path',auth.uid()::text,'{"mimetype":"application/pdf","size":17351,"eTag":"9c34d3c21d54095459f9630cf2eec845"}');
  RAISE EXCEPTION 'Allowed upload by another user';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',false);
 INSERT INTO storage.objects VALUES ('p6one-demo360-private',r->>'path',auth.uid()::text,'{"mimetype":"application/pdf","size":17351,"eTag":"9c34d3c21d54095459f9630cf2eec845"}');
 IF EXISTS(SELECT FROM storage.objects WHERE name=r->>'path') THEN RAISE EXCEPTION 'Pending upload exposed'; END IF;
 PERFORM public.p6one_finance_closure_report_archive(t,'month',p,6,'FR','publish','9c34d3c21d54095459f9630cf2eec845');
 IF public.p6one_finance_closure_report_archive(t,'month',p,6,'FR','publish','9c34d3c21d54095459f9630cf2eec845')->>'versionId' IS DISTINCT FROM r->>'versionId'
 THEN RAISE EXCEPTION 'Publication retry changed version'; END IF;
 IF public.p6one_finance_closure_report_archive_index(t)#>>'{0,versionId}' IS DISTINCT FROM r->>'versionId'
 OR NOT EXISTS(SELECT FROM public.platform_document_catalog WHERE id=(r->>'documentId')::uuid)
 OR NOT EXISTS(SELECT FROM public.document_versions WHERE id=(r->>'versionId')::uuid AND status='ACTIVE')
 OR NOT EXISTS(SELECT FROM storage.objects WHERE name=r->>'path')
 THEN RAISE EXCEPTION 'Archived version not readable'; END IF;
 DELETE FROM storage.objects WHERE name=r->>'path';
 IF FOUND THEN RAISE EXCEPTION 'Archived file deletable'; END IF;
 DELETE FROM public.document_versions WHERE id=(r->>'versionId')::uuid;
 IF FOUND THEN RAISE EXCEPTION 'Archived version deletable'; END IF;
 PERFORM set_config('fixture.scope','denied',false);
 IF public.p6one_finance_closure_report_archive_index(t) IS NOT NULL
 OR EXISTS(SELECT FROM public.platform_document_catalog WHERE id=(r->>'documentId')::uuid)
 OR EXISTS(SELECT FROM public.document_versions WHERE id=(r->>'versionId')::uuid)
 OR EXISTS(SELECT FROM storage.objects WHERE name=r->>'path')
 THEN RAISE EXCEPTION 'GED-only actor can read a Finance review'; END IF;
 PERFORM set_config('fixture.scope','allowed',false);
 PERFORM set_config('fixture.ged','hidden',false);
 IF public.p6one_finance_closure_report_archive_index(t) IS DISTINCT FROM '[]'::jsonb
 OR EXISTS(SELECT FROM storage.objects WHERE name=r->>'path') THEN RAISE EXCEPTION 'Finance-only reader received archive'; END IF;
 PERFORM set_config('fixture.ged','visible',false);
 PERFORM set_config('fixture.aal','aal1',false);
 IF EXISTS(SELECT FROM storage.objects WHERE name=r->>'path') THEN RAISE EXCEPTION 'AAL1 received bytes'; END IF;
 PERFORM set_config('fixture.aal','aal2',false);
 IF NOT EXISTS(SELECT FROM storage.objects WHERE name='legacy-fixture.pdf') THEN RAISE EXCEPTION 'Existing GED policy regressed'; END IF;
END
$checks$;
RESET ROLE;
DO $audit$
BEGIN
 IF (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='finance.closure.archive_report')<>1
 OR (SELECT max(revision) FROM p6one_finance_closure.revisions WHERE period_kind='month' AND period_start='2026-03-01')<>6
 THEN RAISE EXCEPTION 'Archive wrote audit twice or changed review'; END IF;
END
$audit$;
\ir finance-closure-report-archive-retry.sql
SET ROLE authenticated;
SELECT public.p6one_finance_closure_report_archive('00000000-0000-0000-0000-000000000001','month','2026-03-01',6,'EN','reserve','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa') AS retry_reservation \gset
SELECT set_config('fixture.retry_reservation',:'retry_reservation',false);
DO $retry_active$
BEGIN
 BEGIN
  PERFORM public.p6one_finance_closure_report_archive('00000000-0000-0000-0000-000000000001','month','2026-03-01',6,'EN','reserve','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
  RAISE EXCEPTION 'Changed bytes before the reservation expired';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END
$retry_active$;
RESET ROLE;
UPDATE p6one_finance_closure.report_archives SET expires_at=clock_timestamp()-interval '1 second' WHERE language='EN';
SET ROLE authenticated;
DO $retry_expired$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001';
 p date:='2026-03-01';
 original jsonb:=current_setting('fixture.retry_reservation')::jsonb;
 renewed jsonb;
BEGIN
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000012',false);
 BEGIN
  PERFORM public.p6one_finance_closure_report_archive(t,'month',p,6,'EN','reserve','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
  RAISE EXCEPTION 'Another actor changed the reserved digest';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',false);
 renewed:=public.p6one_finance_closure_report_archive(t,'month',p,6,'EN','reserve','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
 IF renewed IS DISTINCT FROM original THEN RAISE EXCEPTION 'Recovery changed the reserved version'; END IF;
 INSERT INTO storage.objects VALUES ('p6one-demo360-private',renewed->>'path',auth.uid()::text,
  '{"mimetype":"application/pdf","size":17351,"eTag":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}');
END
$retry_expired$;
RESET ROLE;
UPDATE p6one_finance_closure.report_archives SET expires_at=clock_timestamp()-interval '1 second' WHERE language='EN';
SET ROLE authenticated;
DO $retry_uploaded$
BEGIN
 BEGIN
  PERFORM public.p6one_finance_closure_report_archive('00000000-0000-0000-0000-000000000001','month','2026-03-01',6,'EN','reserve','cccccccccccccccccccccccccccccccc');
  RAISE EXCEPTION 'Recovery changed an uploaded digest';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END
$retry_uploaded$;
RESET ROLE;
\ir finance-closure-report-archive-retry-rollback.sql
\ir finance-closure-report-archive-disable.sql
SET ROLE authenticated;
DO $disable$
BEGIN
 IF has_function_privilege('authenticated','public.p6one_finance_closure_report_archive(uuid,text,date,integer,text,text,text)','EXECUTE') OR
 NOT EXISTS(SELECT FROM storage.objects WHERE name=(current_setting('fixture.reservation')::jsonb)->>'path')
 THEN RAISE EXCEPTION 'Disable must stop publication and retain private archive'; END IF;
END
$disable$;
RESET ROLE;
SELECT 'FINANCE_CLOSURE_ARCHIVE_EXACT_REVISION_STORAGE_AUDIENCE_OK';
