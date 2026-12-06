-- Intake of a private Finance source through the existing GED catalogue and version workflow.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $check$
BEGIN
 IF to_regprocedure('p6one_finance_closure.purchase_project_access(uuid,uuid,uuid,text)') IS NULL
 OR to_regprocedure('p6one_finance_closure.checklist_evidence_visible(uuid,uuid,uuid)') IS NULL
 OR to_regprocedure('p6one_delivery.next_number(uuid,text)') IS NULL
 OR NOT EXISTS(SELECT FROM storage.buckets WHERE id='p6one-demo360-private' AND public IS FALSE)
 OR EXISTS(SELECT FROM pg_class WHERE oid IN ('public.platform_document_catalog'::regclass,
  'public.document_versions'::regclass,'storage.objects'::regclass) AND relrowsecurity IS NOT TRUE)
 THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_PREREQUISITES'; END IF;
END
$check$;

CREATE TABLE p6one_finance_closure.source_evidence (
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 command_id uuid NOT NULL,
 document_id uuid NOT NULL UNIQUE REFERENCES public.platform_document_catalog(id),
 version_id uuid NOT NULL UNIQUE REFERENCES public.document_versions(id),
 path text NOT NULL UNIQUE,
 category text NOT NULL CHECK(category IN ('operating_statement','purchase_extract','purchase_receipt','supplier_invoice','supplier_credit')),
 closing_month date NOT NULL,
 source_date date NOT NULL,
 currency text NOT NULL,
 source_reference text NOT NULL,
 project_id uuid REFERENCES public.project_projects(id),
 supplier_id uuid REFERENCES public.external_organizations(id),
 uploader uuid NOT NULL,
 expires_at timestamptz NOT NULL,
 reviewer uuid,
 reviewed_at timestamptz,
 approval boolean,
 PRIMARY KEY (organization_id,command_id),
 CHECK ((reviewer IS NULL)=(reviewed_at IS NULL) AND (reviewer IS NULL)=(approval IS NULL)
  AND reviewer IS DISTINCT FROM uploader)
);
CREATE INDEX finance_source_evidence_period ON p6one_finance_closure.source_evidence(organization_id,category,closing_month);
ALTER TABLE p6one_finance_closure.source_evidence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_closure.source_evidence FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.source_evidence_enabled() RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION p6one_finance_closure.source_evidence_enabled() FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.source_evidence_right(p_tenant uuid,p_project uuid,p_supplier uuid,p_permission text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 OR public.is_organization_member(p_tenant) IS NOT TRUE
 OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
 OR public.p6one_authorize(p_tenant,'finance',p_permission) IS NOT TRUE
 OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins',CASE WHEN p_permission='READ' THEN 'view' ELSE 'edit' END) IS NOT TRUE
 THEN RETURN false; END IF;
 PERFORM p6one_session_read.require_active(true);
 RETURN (p_project IS NULL AND p_supplier IS NULL)
  OR (p_project IS NOT NULL AND p_supplier IS NOT NULL
       AND p6one_finance_closure.purchase_project_access(p_tenant,p_project,p_supplier,p_permission) IS TRUE);
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.source_evidence_right(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.source_evidence_slot(p_tenant uuid,p_id uuid,p_path text,p_operation text,p_owner text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE s p6one_finance_closure.source_evidence%ROWTYPE;
BEGIN
 SELECT * INTO s FROM p6one_finance_closure.source_evidence
 WHERE (p_path IS NOT NULL AND path=p_path) OR (p_id IS NOT NULL AND p_id IN (document_id,version_id));
 IF NOT FOUND THEN RETURN coalesce(p_path,'') NOT LIKE '%/finance-source-evidence.pdf' AND p_operation='unmanaged'; END IF;
 IF (p_tenant IS NOT NULL AND s.organization_id IS DISTINCT FROM p_tenant) OR p_operation='unmanaged'
 THEN RETURN false; END IF;
 IF p_operation='deposit' THEN
  RETURN p6one_finance_closure.source_evidence_enabled() AND s.reviewed_at IS NULL
   AND s.expires_at>statement_timestamp() AND s.uploader=auth.uid() AND p_owner=s.uploader::text
   AND p6one_finance_closure.source_evidence_right(s.organization_id,s.project_id,s.supplier_id,'WRITE')
   AND public.p6one_authorize(s.organization_id,'documents','WRITE','tenant',NULL) IS TRUE;
 END IF;
 IF p_operation NOT IN ('view','download') OR
  public.p6one_authorize(s.organization_id,'documents','READ','document',s.document_id) IS NOT TRUE OR
  public.p6one_authorize(s.organization_id,'documents','READ','document',s.version_id) IS NOT TRUE
 THEN RETURN false; END IF;
 IF s.approval IS TRUE THEN
  RETURN p6one_finance_closure.source_evidence_right(s.organization_id,s.project_id,s.supplier_id,'READ');
 END IF;
 IF s.approval IS FALSE THEN
  RETURN p_operation='view' AND auth.uid() IN (s.uploader,s.reviewer)
   AND p6one_finance_closure.source_evidence_right(s.organization_id,s.project_id,s.supplier_id,'READ');
 END IF;
 RETURN p6one_finance_closure.source_evidence_enabled() AND s.reviewed_at IS NULL
  AND (s.uploader=auth.uid() AND p6one_finance_closure.source_evidence_right(s.organization_id,s.project_id,s.supplier_id,'WRITE')
    OR s.uploader<>auth.uid() AND p6one_finance_closure.source_evidence_right(s.organization_id,s.project_id,s.supplier_id,'APPROVE'));
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.source_evidence_slot(uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_closure.source_evidence_slot(uuid,uuid,text,text,text) TO authenticated;

CREATE FUNCTION p6one_finance_closure.source_evidence_etag(p_path text,p_uploader uuid)
RETURNS text LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT trim(both '"' from lower(o.metadata->>'eTag'))
 FROM storage.objects o JOIN storage.buckets b ON b.id=o.bucket_id
 WHERE o.bucket_id='p6one-demo360-private' AND b.public IS FALSE AND o.name=p_path AND o.owner_id::text=p_uploader::text
  AND lower(o.metadata->>'eTag') ~ '^"?[0-9a-f]{32}"?$' AND o.metadata->>'mimetype'='application/pdf'
  AND CASE WHEN o.metadata->>'size' ~ '^[0-9]{1,8}$' THEN (o.metadata->>'size')::integer BETWEEN 8 AND 10485760 ELSE false END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.source_evidence_etag(text,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.source_evidence_view(p_row p6one_finance_closure.source_evidence) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT jsonb_build_object('organizationId',p_row.organization_id,'commandId',p_row.command_id,'category',p_row.category,
  'period',p_row.closing_month,'sourceDate',p_row.source_date,'reference',p_row.source_reference,'currency',p_row.currency,'projectId',p_row.project_id,
  'supplierId',p_row.supplier_id,'documentId',p_row.document_id,'versionId',p_row.version_id,
  'bucket','p6one-demo360-private','path',p_row.path,'etag',file.etag,
  'state',CASE WHEN p_row.approval IS TRUE THEN 'approved' WHEN p_row.approval IS FALSE THEN 'rejected'
   WHEN file.etag IS NOT NULL THEN 'uploaded' WHEN p_row.expires_at<=statement_timestamp() THEN 'expired' ELSE 'reserved' END,
  'canUpload',file.etag IS NULL AND p6one_finance_closure.source_evidence_slot(NULL,NULL,p_row.path,'deposit',auth.uid()::text),
  'canReview',file.etag IS NOT NULL AND p_row.reviewed_at IS NULL AND p_row.uploader<>auth.uid()
    AND p6one_finance_closure.source_evidence_enabled()
    AND p6one_finance_closure.source_evidence_right(p_row.organization_id,p_row.project_id,p_row.supplier_id,'APPROVE')
    AND p6one_finance_closure.source_evidence_slot(p_row.organization_id,p_row.document_id,NULL,'view'))
 FROM (SELECT p6one_finance_closure.source_evidence_etag(p_row.path,p_row.uploader) AS etag) file
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.source_evidence_view(p6one_finance_closure.source_evidence) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_finance_source_evidence(
 p_tenant uuid,p_action text,p_category text,p_period date,p_command uuid DEFAULT NULL,
 p_input jsonb DEFAULT NULL,p_etag text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE s p6one_finance_closure.source_evidence%ROWTYPE; v_actor uuid:=auth.uid();
 v_project uuid; v_supplier uuid; v_document uuid; v_version uuid; v_path text; v_reference text; v_currency text; v_date date;
 v_ebitda boolean:=p_category='operating_statement'; v_permission text; v_metadata jsonb; v_result jsonb;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('list','reserve','approve','reject') OR p_tenant IS NULL
 OR p_category IS NULL OR p_category NOT IN ('operating_statement','purchase_extract','purchase_receipt','supplier_invoice','supplier_credit')
 OR p_period IS NULL OR p_period<DATE '1900-01-01' OR p_period>DATE '2199-12-01'
 OR p_period<>date_trunc('month',p_period)::date OR p_period>=date_trunc('month',current_date)::date
 OR (p_action='list' AND (p_command IS NOT NULL OR p_input IS NOT NULL OR p_etag IS NOT NULL))
 OR (p_action<>'list' AND p_command IS NULL)
 OR (p_action='reserve' AND p_etag IS NOT NULL)
 OR (p_action IN ('approve','reject') AND (p_input IS NOT NULL OR p_etag IS NULL OR p_etag !~ '^[0-9a-f]{32}$'))
 THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_INVALID' USING ERRCODE='22023'; END IF;

 IF p6one_finance_closure.source_evidence_right(p_tenant,NULL,NULL,'READ') IS NOT TRUE
 OR (p_action<>'list' AND NOT p6one_finance_closure.source_evidence_enabled())
 THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action='list' THEN
  SELECT coalesce(jsonb_agg(p6one_finance_closure.source_evidence_view(e)), '[]'::jsonb) INTO v_result
  FROM (SELECT row.* FROM p6one_finance_closure.source_evidence row
   WHERE row.organization_id=p_tenant AND row.category=p_category AND row.closing_month=p_period
    AND p6one_finance_closure.source_evidence_slot(p_tenant,row.document_id,NULL,'view')
   ORDER BY row.source_date DESC,row.command_id LIMIT 40) e;
  RETURN jsonb_build_object('canReserve',p6one_finance_closure.source_evidence_enabled()
    AND p6one_finance_closure.source_evidence_right(p_tenant,NULL,NULL,'WRITE')
    AND public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS TRUE,'documents',v_result);
 END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended(concat('finance-source-evidence:',p_tenant,':',p_command),0));
 SELECT * INTO s FROM p6one_finance_closure.source_evidence WHERE (organization_id,command_id)=(p_tenant,p_command);
 v_permission:=CASE WHEN p_action='reserve' THEN 'WRITE' ELSE 'APPROVE' END;
 IF p_action='reserve' THEN
  IF jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR octet_length(p_input::text)>2048
   OR (SELECT count(*) FROM jsonb_object_keys(p_input))<>(CASE WHEN v_ebitda THEN 2 ELSE 5 END)
   OR NOT (p_input ?& ARRAY['reference','currency'])
   OR (NOT v_ebitda AND NOT (p_input ?& ARRAY['projectId','supplierId','date']))
  THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_INVALID' USING ERRCODE='22023'; END IF;
  v_reference:=p_input->>'reference'; v_currency:=p_input->>'currency'; v_date:=p_period;
  IF v_reference IS NULL OR v_reference !~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$'
   OR v_currency IS NULL OR v_currency !~ '^[A-Z]{3}$'
  THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_INVALID' USING ERRCODE='22023'; END IF;
  IF NOT v_ebitda THEN
   IF NOT pg_input_is_valid(coalesce(p_input->>'projectId',''),'uuid')
    OR NOT pg_input_is_valid(coalesce(p_input->>'supplierId',''),'uuid')
    OR NOT pg_input_is_valid(coalesce(p_input->>'date',''),'date')
   THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_INVALID' USING ERRCODE='22023'; END IF;
   v_project:=(p_input->>'projectId')::uuid; v_supplier:=(p_input->>'supplierId')::uuid; v_date:=(p_input->>'date')::date;
   IF to_char(v_date,'YYYY-MM-DD')<>p_input->>'date' OR v_date<DATE '1900-01-01' OR v_date>=(p_period+interval '1 month')::date
   THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_INVALID' USING ERRCODE='22023'; END IF;
  END IF;
  IF p6one_finance_closure.source_evidence_right(p_tenant,v_project,v_supplier,v_permission) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS NOT TRUE
  THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
  IF s.command_id IS NOT NULL THEN
   IF (s.category,s.closing_month,s.source_date,s.currency,s.source_reference,s.project_id,s.supplier_id,s.uploader)
    IS DISTINCT FROM (p_category,p_period,v_date,v_currency,v_reference,v_project,v_supplier,v_actor)
   THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_CONFLICT' USING ERRCODE='PT409'; END IF;
   RETURN p6one_finance_closure.source_evidence_view(s);
  END IF;
  v_document:=gen_random_uuid(); v_version:=gen_random_uuid();
  v_path:=concat(p_tenant,'/',v_document,'/',v_version,'/finance-source-evidence.pdf');
  v_metadata:=jsonb_build_object('privateFileReference','storage://p6one-demo360-private/'||v_path);
  IF v_ebitda THEN
   v_metadata:=v_metadata||jsonb_build_object('operatingStatement',jsonb_build_object('month',p_period,'currency',v_currency));
  ELSE
   v_metadata:=v_metadata||jsonb_build_object('purchaseCutoff',jsonb_build_object('projectId',v_project,'supplierId',v_supplier,
    'reference',v_reference,'currency',v_currency,'date',v_date,'closingMonth',p_period));
  END IF;
  INSERT INTO public.platform_document_catalog(id,organization_id,code,title,module_key,phase,category,file_format,version,status,source_reference)
  VALUES(v_document,p_tenant,p6one_delivery.next_number(p_tenant,'document'),v_reference,'finance','closure',p_category,'PDF','1','draft',v_reference);
  INSERT INTO public.document_versions(id,organization_id,document_id,version_number,metadata,classification,status)
  VALUES(v_version,p_tenant,v_document,1,v_metadata,'INTERNAL','PENDING');
  INSERT INTO p6one_finance_closure.source_evidence(organization_id,command_id,document_id,version_id,path,category,closing_month,source_date,
   currency,source_reference,project_id,supplier_id,uploader,expires_at)
  VALUES(p_tenant,p_command,v_document,v_version,v_path,p_category,p_period,v_date,v_currency,v_reference,v_project,v_supplier,
   v_actor,clock_timestamp()+interval '20 minutes') RETURNING * INTO s;
 ELSE
  IF s.command_id IS NULL OR s.category<>p_category OR s.closing_month<>p_period
   OR s.uploader=v_actor OR p6one_finance_closure.source_evidence_right(p_tenant,s.project_id,s.supplier_id,v_permission) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','READ','document',s.document_id) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','READ','document',s.version_id) IS NOT TRUE
  THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
  IF p6one_finance_closure.source_evidence_etag(s.path,s.uploader) IS DISTINCT FROM p_etag
  THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_FILE_CHANGED' USING ERRCODE='PT409'; END IF;
  IF s.reviewed_at IS NOT NULL THEN
   IF s.reviewer<>v_actor OR s.approval IS DISTINCT FROM (p_action='approve')
   THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_CONFLICT' USING ERRCODE='PT409'; END IF;
   RETURN p6one_finance_closure.source_evidence_view(s);
  END IF;
  IF p_action='approve' THEN
   UPDATE public.document_versions SET status='ACTIVE' WHERE organization_id=p_tenant AND document_id=s.document_id
    AND id=s.version_id AND status='PENDING' AND classification='INTERNAL';
   IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_CONFLICT' USING ERRCODE='PT409'; END IF;
   UPDATE public.platform_document_catalog SET status='approved' WHERE organization_id=p_tenant AND id=s.document_id
    AND category=s.category AND module_key='finance' AND status='draft' AND archived_at IS NULL;
   IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_CONFLICT' USING ERRCODE='PT409'; END IF;
  END IF;
  UPDATE p6one_finance_closure.source_evidence SET reviewer=v_actor,reviewed_at=clock_timestamp(),approval=(p_action='approve')
   WHERE (organization_id,command_id)=(p_tenant,p_command) RETURNING * INTO s;
 END IF;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(v_actor,p_tenant,'finance.source_evidence.'||p_action,'document',s.document_id,'success',
  jsonb_build_object('category',p_category,'period',s.closing_month,'sourceDate',s.source_date,'versionId',s.version_id,'commandId',p_command,
   'projectId',s.project_id,'supplierId',s.supplier_id,'etag',p_etag));
 RETURN p6one_finance_closure.source_evidence_view(s);
END
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_source_evidence(uuid,text,text,date,uuid,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_source_evidence(uuid,text,text,date,uuid,jsonb,text) TO authenticated;


CREATE FUNCTION p6one_finance_closure.source_evidence_purchase_date(p_tenant uuid,p_month date,p_version uuid,p_date date)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT coalesce((SELECT s.organization_id=p_tenant AND s.closing_month=p_month AND s.approval IS TRUE
   AND (p_date IS NULL OR s.source_date=p_date)
  FROM p6one_finance_closure.source_evidence s WHERE s.version_id=p_version),true)
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.source_evidence_purchase_date(uuid,date,uuid,date)
 FROM PUBLIC,anon,authenticated,service_role;

-- The existing F12 consumer also binds newly ingested proofs to their independently reviewed dates.
DO $dates$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_finance_closure.purchase_amount(uuid,date,text,text,uuid,uuid,text,uuid,uuid,jsonb)');
 v_source text:=replace(pg_get_functiondef(v_target),chr(13),'');
 v_manifest text:=$a$OR NOT p6one_finance_closure.purchase_proof(p_tenant,p_manifest,p_manifest_version,'purchase_extract',p_project,p_supplier,p_reference,p_currency)$a$;
 v_piece text:=$a$IF NOT p6one_finance_closure.purchase_proof(p_tenant,(x->>'documentId')::uuid,(x->>'versionId')::uuid,$a$;
BEGIN
 IF md5(v_source) IS DISTINCT FROM '0333a8a0b732b07c8ca21b653da9c6c7'
 OR length(v_source)-length(replace(v_source,v_manifest,''))<>length(v_manifest)
 OR length(v_source)-length(replace(v_source,v_piece,''))<>length(v_piece)
 THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_PURCHASE_PREDECESSOR'; END IF;
 EXECUTE replace(replace(v_source,v_manifest,v_manifest||
   E'\n    OR NOT p6one_finance_closure.source_evidence_purchase_date(p_tenant,p_month,p_manifest_version,NULL)'),
  v_piece,E'IF NOT p6one_finance_closure.source_evidence_purchase_date(p_tenant,p_month,(x->>''versionId'')::uuid,v_on)\n    OR '||
  substr(v_piece,4));
END
$dates$;

CREATE POLICY finance_source_evidence_catalog_read ON public.platform_document_catalog AS RESTRICTIVE FOR SELECT TO authenticated
 USING (p6one_finance_closure.source_evidence_slot(organization_id,id,NULL,'unmanaged')
  OR p6one_finance_closure.source_evidence_slot(organization_id,id,NULL,'view'));
CREATE POLICY finance_source_evidence_version_read ON public.document_versions AS RESTRICTIVE FOR SELECT TO authenticated
 USING (p6one_finance_closure.source_evidence_slot(organization_id,id,NULL,'unmanaged')
  OR p6one_finance_closure.source_evidence_slot(organization_id,id,NULL,'view'));
CREATE POLICY finance_source_evidence_catalog_insert ON public.platform_document_catalog AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (p6one_finance_closure.source_evidence_slot(organization_id,id,NULL,'unmanaged')
  AND NOT coalesce(module_key='finance' AND category IN ('operating_statement','purchase_extract','purchase_receipt','supplier_invoice','supplier_credit'),false));
CREATE POLICY finance_source_evidence_catalog_update ON public.platform_document_catalog AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (p6one_finance_closure.source_evidence_slot(organization_id,id,NULL,'unmanaged'))
 WITH CHECK (p6one_finance_closure.source_evidence_slot(organization_id,id,NULL,'unmanaged')
  AND NOT coalesce(module_key='finance' AND category IN ('operating_statement','purchase_extract','purchase_receipt','supplier_invoice','supplier_credit'),false));
CREATE POLICY finance_source_evidence_catalog_delete ON public.platform_document_catalog AS RESTRICTIVE FOR DELETE TO authenticated
 USING (p6one_finance_closure.source_evidence_slot(organization_id,id,NULL,'unmanaged'));
CREATE POLICY finance_source_evidence_version_insert ON public.document_versions AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (p6one_finance_closure.source_evidence_slot(organization_id,id,NULL,'unmanaged')
  AND p6one_finance_closure.source_evidence_slot(organization_id,document_id,NULL,'unmanaged')
  AND NOT coalesce(metadata ?| ARRAY['operatingStatement','purchaseCutoff'],false));
CREATE POLICY finance_source_evidence_version_update ON public.document_versions AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (p6one_finance_closure.source_evidence_slot(organization_id,id,NULL,'unmanaged')
  AND p6one_finance_closure.source_evidence_slot(organization_id,document_id,NULL,'unmanaged'))
 WITH CHECK (p6one_finance_closure.source_evidence_slot(organization_id,id,NULL,'unmanaged')
  AND p6one_finance_closure.source_evidence_slot(organization_id,document_id,NULL,'unmanaged')
  AND NOT coalesce(metadata ?| ARRAY['operatingStatement','purchaseCutoff'],false));
CREATE POLICY finance_source_evidence_version_delete ON public.document_versions AS RESTRICTIVE FOR DELETE TO authenticated
 USING (p6one_finance_closure.source_evidence_slot(organization_id,id,NULL,'unmanaged')
  AND p6one_finance_closure.source_evidence_slot(organization_id,document_id,NULL,'unmanaged'));
CREATE POLICY finance_source_evidence_storage_read ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
 USING (bucket_id<>'p6one-demo360-private' OR name NOT LIKE '%/finance-source-evidence.pdf'
  OR p6one_finance_closure.source_evidence_slot(NULL,NULL,name,'download'));
CREATE POLICY finance_source_evidence_storage_insert ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (bucket_id<>'p6one-demo360-private' OR name NOT LIKE '%/finance-source-evidence.pdf'
  OR p6one_finance_closure.source_evidence_slot(NULL,NULL,name,'deposit',owner_id::text));
CREATE POLICY finance_source_evidence_storage_update ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (bucket_id<>'p6one-demo360-private' OR name NOT LIKE '%/finance-source-evidence.pdf')
 WITH CHECK (bucket_id<>'p6one-demo360-private' OR name NOT LIKE '%/finance-source-evidence.pdf');
CREATE POLICY finance_source_evidence_storage_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
 USING (bucket_id<>'p6one-demo360-private' OR name NOT LIKE '%/finance-source-evidence.pdf');
COMMIT;
