BEGIN;

DO $check$
BEGIN
 IF to_regprocedure('public.p6one_finance_collection_allocation(uuid,uuid,uuid,text,uuid,timestamptz,numeric,date,text,uuid)') IS NULL
  OR to_regprocedure('p6one_delivery.next_number(uuid,text)') IS NULL
  OR to_regprocedure('p6one_demo_ged.managed_version_veto(uuid,uuid,uuid)') IS NULL
  OR NOT EXISTS (SELECT FROM storage.buckets WHERE id='p6one-demo360-private' AND public IS FALSE)
  OR EXISTS (SELECT FROM pg_class WHERE oid IN ('public.platform_document_catalog'::regclass,'public.document_versions'::regclass,
   'storage.objects'::regclass) AND NOT relrowsecurity)
 THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_PRECONDITIONS'; END IF;
END
$check$;

CREATE INDEX finance_bank_evidence_reference ON public.platform_document_catalog(organization_id,source_reference)
 WHERE category='bank_statement' AND module_key='finance' AND archived_at IS NULL;

CREATE FUNCTION p6one_finance_period.bank_evidence_scope(p_tenant uuid,p_project uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $scope$
 SELECT auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
   AND p6one_session_read.require_active(true) IS NOT NULL AND public.is_organization_member(p_tenant)
   AND public.p6one_authorize(p_tenant,'finance','READ','tenant',NULL)
   AND public.p6one_authorize(p_tenant,'finance','READ','finance.collections',NULL)
   AND public.p6one_authorize(p_tenant,'projects','READ','project',p_project)
   AND public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL)
$scope$;
REVOKE ALL ON FUNCTION p6one_finance_period.bank_evidence_scope(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_period.bank_evidence_can_review(p_tenant uuid,p_author uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $permission$
 SELECT p_author IS NOT NULL AND auth.uid() IS NOT NULL AND auth.uid()<>p_author
   AND public.p6one_authorize(p_tenant,'finance','VALIDATE','tenant',NULL)
   AND public.p6one_authorize(p_tenant,'finance','VALIDATE','finance.collections',NULL)
   AND public.p6one_authorize(p_tenant,'documents','APPROVE','tenant',NULL)
$permission$;
REVOKE ALL ON FUNCTION p6one_finance_period.bank_evidence_can_review(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_finance_bank_evidence_row(p_tenant uuid,p_document uuid,p_write boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $rows$
DECLARE v_receipt jsonb; v_pending jsonb; v_version uuid; v_status text;
BEGIN
 SELECT d.status,v.id,v.metadata->'bankReceipt',v.metadata->'bankEvidence'
 INTO v_status,v_version,v_receipt,v_pending
 FROM public.platform_document_catalog d LEFT JOIN public.document_versions v
   ON (d.organization_id,d.id)=(v.organization_id,v.document_id) AND v.version_number=1
 WHERE d.organization_id=p_tenant AND d.id=p_document AND d.category='bank_statement' AND d.module_key='finance';
 IF NOT FOUND THEN RETURN true; END IF;
 IF p_write OR v_receipt IS NULL OR v_pending IS NULL THEN RETURN false; END IF;
 RETURN coalesce(p6one_finance_period.bank_evidence_scope(p_tenant,(v_receipt->>'projectId')::uuid)
  AND p6one_demo_ged.managed_version_veto(p_tenant,v_version,auth.uid()) IS FALSE
  AND (v_status='approved' OR auth.uid()=(v_pending->>'author')::uuid
   OR p6one_finance_period.bank_evidence_can_review(p_tenant,(v_pending->>'author')::uuid)),false);
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$rows$;
REVOKE ALL ON FUNCTION public.p6one_finance_bank_evidence_row(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_bank_evidence_row(uuid,uuid,boolean) TO authenticated;

CREATE POLICY finance_bank_catalogue_read ON public.platform_document_catalog AS RESTRICTIVE FOR SELECT TO authenticated
 USING (public.p6one_finance_bank_evidence_row(organization_id,id,false));
CREATE POLICY finance_bank_catalogue_insert ON public.platform_document_catalog AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (category IS DISTINCT FROM 'bank_statement');
CREATE POLICY finance_bank_catalogue_update ON public.platform_document_catalog AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (category IS DISTINCT FROM 'bank_statement') WITH CHECK (category IS DISTINCT FROM 'bank_statement');
CREATE POLICY finance_bank_catalogue_delete ON public.platform_document_catalog AS RESTRICTIVE FOR DELETE TO authenticated
 USING (category IS DISTINCT FROM 'bank_statement');

CREATE POLICY finance_bank_version_read ON public.document_versions AS RESTRICTIVE FOR SELECT TO authenticated
 USING (public.p6one_finance_bank_evidence_row(organization_id,document_id,false));
CREATE POLICY finance_bank_version_insert ON public.document_versions AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (public.p6one_finance_bank_evidence_row(organization_id,document_id,true) AND NOT coalesce(metadata ? 'bankEvidence',false));
CREATE POLICY finance_bank_version_update ON public.document_versions AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (public.p6one_finance_bank_evidence_row(organization_id,document_id,true))
 WITH CHECK (public.p6one_finance_bank_evidence_row(organization_id,document_id,true) AND NOT coalesce(metadata ? 'bankEvidence',false));
CREATE POLICY finance_bank_version_delete ON public.document_versions AS RESTRICTIVE FOR DELETE TO authenticated
 USING (public.p6one_finance_bank_evidence_row(organization_id,document_id,true));

-- Called only by the existing GED Storage boundary. Approved content still requires normal GED Storage authority.
CREATE FUNCTION p6one_finance_period.bank_evidence_storage(p_tenant uuid,p_document uuid,p_version uuid,p_path text,p_write boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $storage$
DECLARE v_version public.document_versions%ROWTYPE; v_status text; v_author uuid; v_actor uuid:=auth.uid();
BEGIN
 IF NOT EXISTS (SELECT FROM public.platform_document_catalog WHERE id=p_document AND organization_id=p_tenant
   AND category='bank_statement' AND module_key='finance') THEN RETURN NULL; END IF;
 IF NOT public.p6one_finance_bank_evidence_row(p_tenant,p_document,false) THEN RETURN false; END IF;
 SELECT v.* INTO v_version FROM public.document_versions v JOIN public.platform_document_catalog d
   ON (d.organization_id,d.id)=(v.organization_id,v.document_id)
 WHERE v.organization_id=p_tenant AND v.document_id=p_document AND v.id=p_version
   AND d.category='bank_statement' AND d.module_key='finance' AND d.archived_at IS NULL
   AND v.classification='internal'
   AND v.metadata->>'privateFileReference'='storage://p6one-demo360-private/'||p_path;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT status INTO v_status FROM public.platform_document_catalog WHERE id=p_document AND organization_id=p_tenant;
 v_author:=(v_version.metadata#>>'{bankEvidence,author}')::uuid;
 IF v_version.status='ACTIVE' AND v_status='approved' THEN
  IF p_write THEN RETURN false; ELSE RETURN NULL; END IF;
 END IF;
 IF v_version.status<>'PENDING' OR v_status<>'draft' THEN RETURN false; END IF;
 IF p_write THEN
  RETURN to_regprocedure('public.p6one_finance_bank_evidence(uuid,uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean)') IS NOT NULL
    AND v_actor=v_author AND (v_version.metadata#>>'{bankEvidence,expiresAt}')::timestamptz>statement_timestamp()
    AND public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL)
    AND public.p6one_authorize(p_tenant,'finance','WRITE','finance.collections',NULL);
 END IF;
 RETURN v_actor=v_author OR p6one_finance_period.bank_evidence_can_review(p_tenant,v_author);
END
$storage$;
REVOKE ALL ON FUNCTION p6one_finance_period.bank_evidence_storage(uuid,uuid,uuid,text,boolean) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_finance_bank_evidence(
 p_tenant uuid,p_project uuid,p_period uuid,p_action text,p_reference text,
 p_amount numeric DEFAULT NULL,p_booked_on date DEFAULT NULL,p_command uuid DEFAULT NULL,
 p_version uuid DEFAULT NULL,p_object uuid DEFAULT NULL,p_uploaded_at timestamptz DEFAULT NULL,
 p_synthetic boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET TimeZone='UTC'
AS $bank$
DECLARE
 v_actor uuid:=auth.uid(); v_reference text:=nullif(btrim(p_reference),'');
 v_period public.project_financial_periods%ROWTYPE; v_currency text;
 v_version public.document_versions%ROWTYPE; v_document uuid; v_id uuid;
 v_object storage.objects%ROWTYPE; v_expected jsonb; v_request jsonb; v_path text; v_author uuid;
 v_now timestamptz:=clock_timestamp(); v_audit bigint; v_review boolean;
BEGIN
 IF p_tenant IS NULL OR p_project IS NULL OR p_period IS NULL OR
   p6one_finance_period.bank_evidence_scope(p_tenant,p_project) IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('get','reserve','approve','reject')
  OR v_reference IS NULL OR v_reference !~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{1,119}$'
  OR (p_action='get' AND num_nonnulls(p_amount,p_booked_on,p_command,p_version,p_object,p_uploaded_at)<>0)
  OR (p_action='reserve' AND (p_amount IS NULL OR p_amount<=0 OR p_amount>=1000000000000 OR scale(p_amount)>2
     OR p_booked_on IS NULL OR p_booked_on>CURRENT_DATE OR p_command IS NULL OR p_synthetic IS NULL
     OR num_nonnulls(p_version,p_object,p_uploaded_at)<>0))
  OR (p_action IN ('approve','reject') AND (num_nonnulls(p_command,p_version,p_object,p_uploaded_at)<>4
     OR num_nonnulls(p_amount,p_booked_on)<>0))
 THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_INVALID' USING ERRCODE='22023'; END IF;
 IF p_action<>'get' THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||':'||v_reference,0));
  PERFORM 1 FROM public.project_financial_periods f WHERE f.organization_id=p_tenant AND f.project_id=p_project
   AND f.id=p_period AND f.archived_at IS NULL FOR SHARE;
 END IF;
 SELECT f.* INTO v_period
 FROM public.project_financial_periods f JOIN public.project_projects p
   ON (p.organization_id,p.id)=(f.organization_id,f.project_id)
 WHERE f.organization_id=p_tenant AND f.project_id=p_project AND f.id=p_period AND f.archived_at IS NULL AND p.archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT c.currency INTO v_currency FROM public.project_projects c WHERE c.organization_id=p_tenant AND c.id=p_project;
 IF p_action='reserve' THEN
  IF position('p6one_finance_period.bank_evidence_storage(' IN
    pg_get_functiondef('p6one_demo_ged.object_allowed(text,boolean)'::regprocedure))=0
  THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_STORAGE_UNAVAILABLE' USING ERRCODE='PT503'; END IF;
  IF public.p6one_authorize(p_tenant,'finance','WRITE','finance.collections',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS NOT TRUE
   OR nullif(btrim(v_period.invoice_reference),'') IS NULL OR coalesce(v_currency,'') !~ '^[A-Z]{3}$'
   OR v_period.invoice_date IS NULL OR p_booked_on<v_period.invoice_date
   OR v_period.collected_amount IS NULL OR v_period.collected_amount<0 OR coalesce(v_period.invoiced_amount,0)<=0
   OR v_period.collection_status='written_off' OR p_amount>v_period.invoiced_amount-v_period.collected_amount
  THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
  v_expected:=jsonb_build_object('projectId',p_project,'periodId',p_period,'invoiceReference',v_period.invoice_reference,
   'bookedOn',p_booked_on,'amount',p_amount,'currency',v_currency);
 END IF;
 SELECT v.* INTO v_version FROM public.platform_document_catalog d JOIN public.document_versions v
  ON (d.organization_id,d.id)=(v.organization_id,v.document_id)
 WHERE d.organization_id=p_tenant AND d.category='bank_statement' AND d.module_key='finance'
  AND d.source_reference=v_reference AND d.archived_at IS NULL
  AND (p_version IS NULL OR v.id=p_version)
 ORDER BY CASE d.status WHEN 'approved' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END,v.id LIMIT 1;
 IF FOUND THEN
  v_request:=v_version.metadata->'bankEvidence';
  v_author:=(v_request->>'author')::uuid;
  v_document:=v_version.document_id;
  v_id:=v_version.id;
  IF v_version.metadata#>>'{bankReceipt,periodId}' IS DISTINCT FROM p_period::text
   OR v_version.metadata#>>'{bankReceipt,projectId}' IS DISTINCT FROM p_project::text
   OR public.p6one_finance_bank_evidence_row(p_tenant,v_document,false) IS NOT TRUE
  THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
  IF p_action='reserve' AND (
   v_author IS DISTINCT FROM v_actor OR v_request->>'commandId' IS DISTINCT FROM p_command::text
   OR v_version.metadata->'bankReceipt' IS DISTINCT FROM v_expected
   OR v_request->>'synthetic' IS DISTINCT FROM p_synthetic::text)
  THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_CONFLICT' USING ERRCODE='PT409'; END IF;
 ELSE
  IF p_action='get' THEN RETURN jsonb_build_object('state','missing'); END IF;
  IF p_action<>'reserve' THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
  v_document:=gen_random_uuid(); v_id:=gen_random_uuid();
  v_path:=concat(p_tenant,'/',v_document,'/',v_id,'/bank-attestation.pdf');
  v_request:=jsonb_build_object('author',v_actor,'expiresAt',v_now+interval '1 hour','commandId',p_command,'synthetic',p_synthetic);
  INSERT INTO public.platform_document_catalog(id,organization_id,code,title,module_key,phase,category,file_format,version,status,source_reference)
  VALUES(v_document,p_tenant,p6one_delivery.next_number(p_tenant,'document'),
   CASE WHEN p_synthetic THEN 'Recette synthétique — attestation bancaire' ELSE 'Attestation bancaire' END,
   'finance','collections','bank_statement','PDF','1','draft',v_reference);
  INSERT INTO public.document_versions(id,organization_id,document_id,version_number,metadata,classification,status)
  VALUES(v_id,p_tenant,v_document,1,jsonb_build_object('privateFileReference','storage://p6one-demo360-private/'||v_path,
   'bankReceipt',v_expected,'bankEvidence',v_request),'internal','PENDING') RETURNING * INTO v_version;
  v_author:=v_actor;
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
  VALUES(v_actor,p_tenant,'finance.collection.evidence.reserve','project_financial_period',p_period,'success',
   jsonb_build_object('commandId',p_command,'versionId',v_id,'documentId',v_document,'synthetic',p_synthetic));
 END IF;
 v_path:=concat(p_tenant,'/',v_document,'/',v_id,'/bank-attestation.pdf');
 v_review:=p6one_finance_period.bank_evidence_can_review(p_tenant,v_author) IS TRUE
   AND p6one_demo_ged.managed_version_veto(p_tenant,v_id,v_actor) IS FALSE;
 SELECT * INTO v_object FROM storage.objects o
 WHERE o.bucket_id='p6one-demo360-private' AND o.name=v_path AND o.owner_id=v_author::text
  AND o.metadata->>'mimetype'='application/pdf'
  AND CASE WHEN o.metadata->>'size' ~ '^[0-9]{1,8}$' THEN (o.metadata->>'size')::integer BETWEEN 1 AND 10485760 ELSE false END;
 IF p_action IN ('approve','reject') THEN
  IF NOT v_review THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
  IF v_version.status<>'PENDING' THEN
   IF (v_request->>'reviewCommand',v_request->>'reviewAction',v_request->>'reviewer',
     v_request->>'objectId',(v_request->>'uploadedAt')::timestamptz)
    IS DISTINCT FROM (p_command::text,p_action,v_actor::text,p_object::text,p_uploaded_at)
   THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_CONFLICT' USING ERRCODE='PT409'; END IF;
  ELSE
   IF v_object.id IS DISTINCT FROM p_object OR v_object.updated_at IS DISTINCT FROM p_uploaded_at
    OR p6one_demo_ged.object_allowed(v_path,false) IS NOT TRUE
    OR v_version.metadata#>>'{bankReceipt,invoiceReference}' IS DISTINCT FROM v_period.invoice_reference
    OR v_version.metadata#>>'{bankReceipt,currency}' IS DISTINCT FROM v_currency
    OR v_period.invoice_date IS NULL OR (v_version.metadata#>>'{bankReceipt,bookedOn}')::date<v_period.invoice_date
   THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_CONFLICT' USING ERRCODE='PT409'; END IF;
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
   VALUES(v_actor,p_tenant,'finance.collection.evidence.'||p_action,'project_financial_period',p_period,'success',
     jsonb_build_object('commandId',p_command,'versionId',v_id,'documentId',v_document,'objectId',p_object,
      'uploadedAt',p_uploaded_at,'synthetic',v_request->'synthetic')) RETURNING id INTO v_audit;
   v_request:=v_request||jsonb_build_object('reviewCommand',p_command,'reviewAction',p_action,'reviewer',v_actor,
     'objectId',p_object,'uploadedAt',p_uploaded_at,'auditId',v_audit::text);
   UPDATE public.document_versions SET metadata=jsonb_set(metadata,'{bankEvidence}',v_request),
    status=CASE WHEN p_action='approve' THEN 'ACTIVE' ELSE 'ARCHIVED' END
   WHERE id=v_id AND organization_id=p_tenant RETURNING * INTO STRICT v_version;
   UPDATE public.platform_document_catalog SET status=CASE WHEN p_action='approve' THEN 'approved' ELSE 'rejected' END,
     updated_at=v_now WHERE id=v_document AND organization_id=p_tenant;
  END IF;
 END IF;

 RETURN jsonb_build_object('state',CASE v_version.status WHEN 'ACTIVE' THEN 'approved' WHEN 'ARCHIVED' THEN 'rejected'
   ELSE CASE WHEN v_object.id IS NOT NULL THEN 'uploaded' WHEN (v_request->>'expiresAt')::timestamptz<=v_now THEN 'expired' ELSE 'reserved' END END,
   'organizationId',p_tenant,'projectId',p_project,'periodId',p_period,'documentId',v_document,'versionId',v_id,
   'auditId',v_request->'auditId','synthetic',v_request->'synthetic','facts',v_version.metadata->'bankReceipt',
   'reservationCommand',CASE WHEN v_author=v_actor AND v_version.status='PENDING' THEN v_request->'commandId' END,
   'canUpload',v_author=v_actor AND v_version.status='PENDING' AND v_object.id IS NULL AND (v_request->>'expiresAt')::timestamptz>v_now,
   'canReview',v_review AND v_version.status='PENDING' AND v_object.id IS NOT NULL)
   || CASE WHEN v_version.status='PENDING' AND (v_author=v_actor OR v_review)
    THEN jsonb_build_object('bucket','p6one-demo360-private','path',v_path,'objectId',v_object.id,'uploadedAt',v_object.updated_at)
    ELSE '{}'::jsonb END;
END
$bank$;
REVOKE ALL ON FUNCTION public.p6one_finance_bank_evidence(uuid,uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_bank_evidence(uuid,uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean)
 TO authenticated;
COMMIT;
