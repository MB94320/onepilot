-- Freeze the existing Finance management-review PDF under its exact saved revision.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regprocedure('p6one_finance_closure.review(uuid,text,date,text,integer,text,text,date,text)') IS NULL
 OR to_regprocedure('p6one_finance_period.scope_allowed(uuid,text,text)') IS NULL
 OR to_regprocedure('p6one_delivery.next_number(uuid,text)') IS NULL
 OR NOT EXISTS (SELECT FROM storage.buckets WHERE id='p6one-demo360-private' AND public IS FALSE)
 OR EXISTS (SELECT FROM pg_class WHERE oid IN ('public.platform_document_catalog'::regclass,
    'public.document_versions'::regclass,'storage.objects'::regclass) AND relrowsecurity IS NOT TRUE)
 THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_PREREQUISITES'; END IF;
END
$preflight$;

CREATE TABLE p6one_finance_closure.report_archives (
 organization_id uuid NOT NULL,
 period_kind text NOT NULL,
 period_start date NOT NULL,
 revision integer NOT NULL,
 language text NOT NULL CHECK (language IN ('FR','EN')),
 document_id uuid NOT NULL UNIQUE,
 version_id uuid NOT NULL UNIQUE,
 object_path text NOT NULL UNIQUE,
 file_etag text NOT NULL CHECK (file_etag ~ '^[0-9a-f]{32}$'),
 uploader uuid NOT NULL,
 expires_at timestamptz NOT NULL,
 published_at timestamptz,
 PRIMARY KEY (organization_id,period_kind,period_start,revision,language),
 FOREIGN KEY (organization_id,period_kind,period_start,revision)
  REFERENCES p6one_finance_closure.revisions(organization_id,period_kind,period_start,revision)
);
ALTER TABLE p6one_finance_closure.report_archives ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_closure.report_archives FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.report_archive_right(p_tenant uuid,p_write boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
BEGIN
 IF auth.uid() IS NULL OR public.is_organization_member(p_tenant) IS NOT TRUE
 OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
 OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','view') IS NOT TRUE
 THEN RETURN false; END IF;
 PERFORM p6one_session_read.require_active(true);
 RETURN NOT p_write OR (
  public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE
  AND p6one_finance_period.scope_allowed(p_tenant,'finance.margins','edit') IS TRUE
  AND public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS TRUE
 );
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.report_archive_right(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.report_archive_policy(p_tenant uuid,p_identity uuid,p_path text,p_operation text,p_owner text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE a p6one_finance_closure.report_archives%ROWTYPE;
BEGIN
 SELECT * INTO a FROM p6one_finance_closure.report_archives
 WHERE (p_path IS NOT NULL AND object_path=p_path)
    OR (p_identity IS NOT NULL AND p_identity IN (document_id,version_id));
 IF NOT FOUND THEN
  -- The reserved suffix cannot be inserted outside a verified reservation.
  RETURN p_operation NOT IN ('deposit','download') AND
    (p_path IS NULL OR p_operation='view' OR p_path NOT LIKE '%/finance-closure-review.pdf');
 END IF;
 IF p_tenant IS NOT NULL AND p_tenant IS DISTINCT FROM a.organization_id THEN RETURN false; END IF;
 IF p_operation IN ('view','download') THEN
  RETURN a.published_at IS NOT NULL
    AND p6one_finance_closure.report_archive_right(a.organization_id,false)
    AND public.p6one_authorize(a.organization_id,'documents','READ','document',a.document_id) IS TRUE
    AND public.p6one_authorize(a.organization_id,'documents','READ','document',a.version_id) IS TRUE;
 ELSIF p_operation='deposit' THEN
  RETURN a.published_at IS NULL AND a.uploader=auth.uid() AND p_owner=a.uploader::text
    AND a.expires_at>statement_timestamp() AND p6one_finance_closure.report_archive_right(a.organization_id,true);
 END IF;
 RETURN false;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.report_archive_policy(uuid,uuid,text,text,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_closure.report_archive_policy(uuid,uuid,text,text,text) TO authenticated;

CREATE FUNCTION p6one_finance_closure.report_archive(
 p_tenant uuid,p_kind text,p_period date,p_revision integer,p_language text,p_operation text,p_etag text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE a p6one_finance_closure.report_archives%ROWTYPE; v_document uuid; v_version uuid; v_review jsonb; v_code text;
BEGIN
 IF p_operation IS NULL OR p_operation NOT IN ('get','reserve','publish') OR
    p_language IS NULL OR p_language NOT IN ('FR','EN') OR p_revision IS NULL OR p_revision<1
 OR (p_operation<>'get' AND (p_etag IS NULL OR p_etag !~ '^[0-9a-f]{32}$'))
 THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_INVALID' USING ERRCODE='22023'; END IF;
 IF NOT p6one_finance_closure.report_archive_right(p_tenant,p_operation<>'get')
 THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_operation<>'get' THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(concat('finance-closure-review:',p_tenant,':',p_kind,':',p_period),0));
 END IF;
 v_review:=p6one_finance_closure.review(p_tenant,p_kind,p_period,'get',NULL,NULL,NULL,NULL,NULL);
 SELECT * INTO a FROM p6one_finance_closure.report_archives
 WHERE (organization_id,period_kind,period_start,revision,language)=(p_tenant,p_kind,p_period,p_revision,p_language);
 IF a.published_at IS NOT NULL THEN
  IF NOT p6one_finance_closure.report_archive_policy(p_tenant,a.document_id,NULL,'view')
  THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_DENIED' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('documentId',a.document_id,'versionId',a.version_id,'revision',a.revision,'status','archived');
 END IF;
 IF p_operation='get' THEN RETURN NULL; END IF;
 IF (v_review#>>'{review,revision}')::integer IS DISTINCT FROM p_revision
 THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_STALE' USING ERRCODE='PT409'; END IF;
 IF a.document_id IS NULL THEN
  IF p_operation='publish' THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_NO_RESERVATION' USING ERRCODE='PT409'; END IF;
  v_document:=gen_random_uuid(); v_version:=gen_random_uuid();
  INSERT INTO p6one_finance_closure.report_archives(organization_id,period_kind,period_start,revision,language,
    document_id,version_id,object_path,file_etag,uploader,expires_at)
  VALUES(p_tenant,p_kind,p_period,p_revision,p_language,v_document,v_version,
    concat(p_tenant,'/',v_document,'/',v_version,'/finance-closure-review.pdf'),p_etag,auth.uid(),clock_timestamp()+interval '15 minutes')
  RETURNING * INTO a;
 ELSIF a.file_etag IS DISTINCT FROM p_etag THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_BYTES_CHANGED' USING ERRCODE='PT409';
 ELSIF a.uploader IS DISTINCT FROM auth.uid() AND (a.expires_at>clock_timestamp() OR p_operation<>'reserve')
 THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_RESERVED' USING ERRCODE='PT409';
 ELSIF p_operation='reserve' AND a.expires_at<=clock_timestamp() THEN
  -- Only renew without changing ownership when the exact immutable object was already written.
  IF a.uploader IS DISTINCT FROM auth.uid() AND EXISTS(SELECT FROM storage.objects o
       WHERE o.bucket_id='p6one-demo360-private' AND o.name=a.object_path)
  THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_RESERVED' USING ERRCODE='PT409'; END IF;
  UPDATE p6one_finance_closure.report_archives SET uploader=auth.uid(),expires_at=clock_timestamp()+interval '15 minutes'
  WHERE document_id=a.document_id RETURNING * INTO a;
 END IF;
 IF p_operation='reserve' THEN
  RETURN jsonb_build_object('documentId',a.document_id,'versionId',a.version_id,'revision',a.revision,'status','reserved',
   'bucket','p6one-demo360-private','path',a.object_path);
 END IF;
 IF NOT EXISTS(SELECT FROM storage.objects o JOIN storage.buckets b ON b.id=o.bucket_id
   WHERE o.bucket_id='p6one-demo360-private' AND b.public IS FALSE AND o.name=a.object_path AND o.owner_id::text=auth.uid()::text
   AND trim(both '"' from lower(o.metadata->>'eTag'))=a.file_etag
   AND o.metadata->>'mimetype'='application/pdf' AND CASE WHEN o.metadata->>'size' ~ '^[0-9]{1,8}$'
      THEN (o.metadata->>'size')::integer BETWEEN 8 AND 10485760 ELSE false END)
 THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_FILE_MISSING' USING ERRCODE='PT409'; END IF;

 v_code:=p6one_delivery.next_number(p_tenant,'document');
 INSERT INTO public.platform_document_catalog(id,organization_id,code,title,module_key,phase,category,file_format,version,status,source_reference)
  VALUES(a.document_id,p_tenant,v_code,concat('Finance · Revue ',to_char(p_period,CASE WHEN p_kind='year' THEN 'YYYY' ELSE 'YYYY-MM' END),
    ' · R',p_revision,' · ',p_language),'finance','closure','finance_review_archive','PDF','1','approved',
    concat('finance-close:',p_kind,':',p_period,':',p_revision,':',p_language));
 INSERT INTO public.document_versions(id,organization_id,document_id,version_number,metadata,classification,status)
  VALUES(a.version_id,p_tenant,a.document_id,1,jsonb_build_object('privateFileReference','storage://p6one-demo360-private/'||a.object_path,
   'reviewKind',p_kind,'reviewPeriod',p_period,'reviewRevision',p_revision,'language',p_language),'INTERNAL','ACTIVE');
 UPDATE p6one_finance_closure.report_archives SET published_at=clock_timestamp() WHERE document_id=a.document_id;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'finance.closure.archive_report','document',a.document_id,'success',
  jsonb_build_object('versionId',a.version_id,'periodKind',p_kind,'periodStart',p_period,'revision',p_revision,'language',p_language,'fileEtag',a.file_etag));
 RETURN jsonb_build_object('documentId',a.document_id,'versionId',a.version_id,'revision',a.revision,'status','archived');
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.report_archive(uuid,text,date,integer,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_closure.report_archive(uuid,text,date,integer,text,text,text) TO authenticated;

CREATE FUNCTION public.p6one_finance_closure_report_archive(p_tenant uuid,p_kind text,p_period date,p_revision integer,p_language text,p_operation text,p_etag text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $route$
 SELECT p6one_finance_closure.report_archive(p_tenant,p_kind,p_period,p_revision,p_language,p_operation,p_etag)
$route$;
REVOKE ALL ON FUNCTION public.p6one_finance_closure_report_archive(uuid,text,date,integer,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_closure_report_archive(uuid,text,date,integer,text,text,text) TO authenticated;


CREATE FUNCTION p6one_finance_closure.report_archive_index(p_tenant uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
 SELECT CASE WHEN p6one_finance_closure.report_archive_right(p_tenant,false) THEN coalesce((
  SELECT jsonb_agg(to_jsonb(row) ORDER BY row."periodStart" DESC,row.revision DESC,row.language)
  FROM (
   SELECT a.document_id AS "documentId",a.version_id AS "versionId",a.period_kind AS kind,
     a.period_start AS "periodStart",a.revision,a.language
   FROM p6one_finance_closure.report_archives a
   WHERE a.organization_id=p_tenant AND a.published_at IS NOT NULL
     AND p6one_finance_closure.report_archive_policy(p_tenant,a.document_id,NULL,'view')
   ORDER BY a.period_start DESC,a.revision DESC,a.language LIMIT 20
  ) row
 ),'[]'::jsonb) ELSE NULL END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.report_archive_index(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_closure.report_archive_index(uuid) TO authenticated;
CREATE FUNCTION public.p6one_finance_closure_report_archive_index(p_tenant uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $route$
 SELECT p6one_finance_closure.report_archive_index(p_tenant)
$route$;
REVOKE ALL ON FUNCTION public.p6one_finance_closure_report_archive_index(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_closure_report_archive_index(uuid) TO authenticated;

CREATE POLICY finance_review_report_catalog_read ON public.platform_document_catalog AS RESTRICTIVE FOR SELECT TO authenticated
 USING (p6one_finance_closure.report_archive_policy(organization_id,id,NULL,'view'));
CREATE POLICY finance_review_report_version_read ON public.document_versions AS RESTRICTIVE FOR SELECT TO authenticated
 USING (p6one_finance_closure.report_archive_policy(organization_id,id,NULL,'view'));
CREATE POLICY finance_review_report_catalog_immutable ON public.platform_document_catalog AS RESTRICTIVE FOR ALL TO authenticated
 USING (p6one_finance_closure.report_archive_policy(organization_id,id,NULL,'view'))
 WITH CHECK (p6one_finance_closure.report_archive_policy(organization_id,id,NULL,'change'));
CREATE POLICY finance_review_report_version_immutable ON public.document_versions AS RESTRICTIVE FOR ALL TO authenticated
 USING (p6one_finance_closure.report_archive_policy(organization_id,id,NULL,'view'))
 WITH CHECK (p6one_finance_closure.report_archive_policy(organization_id,id,NULL,'change'));
CREATE POLICY finance_review_report_catalog_no_delete ON public.platform_document_catalog AS RESTRICTIVE FOR DELETE TO authenticated
 USING (p6one_finance_closure.report_archive_policy(organization_id,id,NULL,'change'));
CREATE POLICY finance_review_report_version_no_delete ON public.document_versions AS RESTRICTIVE FOR DELETE TO authenticated
 USING (p6one_finance_closure.report_archive_policy(organization_id,id,NULL,'change'));

CREATE POLICY finance_review_report_storage_read ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
 USING (bucket_id<>'p6one-demo360-private' OR p6one_finance_closure.report_archive_policy(NULL,NULL,name,'view'));
CREATE POLICY finance_review_report_storage_deposit ON storage.objects FOR INSERT TO authenticated
 WITH CHECK (bucket_id='p6one-demo360-private' AND p6one_finance_closure.report_archive_policy(NULL,NULL,name,'deposit',owner_id::text));
-- Legacy INSERT routes may manage other names but cannot shadow an archive object.
CREATE POLICY finance_review_report_storage_exact ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (bucket_id<>'p6one-demo360-private' OR name NOT LIKE '%/finance-closure-review.pdf'
  OR p6one_finance_closure.report_archive_policy(NULL,NULL,name,'deposit',owner_id::text));
CREATE POLICY finance_review_report_storage_no_replace ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (bucket_id<>'p6one-demo360-private' OR p6one_finance_closure.report_archive_policy(NULL,NULL,name,'change'))
 WITH CHECK (bucket_id<>'p6one-demo360-private' OR p6one_finance_closure.report_archive_policy(NULL,NULL,name,'change'));
CREATE POLICY finance_review_report_storage_no_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
 USING (bucket_id<>'p6one-demo360-private' OR p6one_finance_closure.report_archive_policy(NULL,NULL,name,'change'));

CREATE POLICY finance_review_report_storage_allow_read ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id='p6one-demo360-private' AND p6one_finance_closure.report_archive_policy(NULL,NULL,name,'download'));

-- Retain all the installed legacy object predicates and add the exact archive only.
DO $storage$
DECLARE v_read text; v_insert text;
BEGIN
 SELECT qual INTO v_read FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
  AND policyname='p6one_demo_ged_read_only_bound' AND cmd='SELECT' AND permissive='RESTRICTIVE';
 SELECT with_check INTO v_insert FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
  AND policyname='p6one_demo_ged_insert_only_bound' AND cmd='INSERT' AND permissive='RESTRICTIVE';
 IF v_read IS NULL OR v_insert IS NULL OR strpos(v_read,'p6one_demo_ged.object_allowed')=0
    OR strpos(v_insert,'p6one_demo_ged.object_allowed')=0 OR strpos(v_read,'report_archive_policy')<>0
    OR strpos(v_insert,'report_archive_policy')<>0
 THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_STORAGE_PREDICATES'; END IF;
 EXECUTE format('ALTER POLICY p6one_demo_ged_read_only_bound ON storage.objects USING ((%s) OR
  (bucket_id=%L AND p6one_finance_closure.report_archive_policy(NULL,NULL,name,%L)))',v_read,'p6one-demo360-private','download');
 EXECUTE format('ALTER POLICY p6one_demo_ged_insert_only_bound ON storage.objects WITH CHECK ((%s) OR
  (bucket_id=%L AND p6one_finance_closure.report_archive_policy(NULL,NULL,name,%L,owner_id::text)))',
  v_insert,'p6one-demo360-private','deposit');
END
$storage$;
COMMIT;
