\set ON_ERROR_STOP on
\ir finance-billing-invoice-register.test.pg.sql
RESET ROLE;
ALTER TABLE public.project_financial_periods ADD COLUMN id uuid,ADD COLUMN project_id uuid,
 ADD COLUMN archived_at timestamptz,ADD COLUMN invoice_date date,ADD COLUMN collected_amount numeric,
 ADD COLUMN invoiced_amount numeric,ADD COLUMN collection_status text;
CREATE TABLE public.project_projects(organization_id uuid,id uuid,currency text,archived_at timestamptz);
ALTER TABLE public.platform_document_catalog ADD COLUMN code text,ADD COLUMN title text,ADD COLUMN phase text,ADD COLUMN file_format text,
 ADD COLUMN version text,ADD COLUMN updated_at timestamptz;
ALTER TABLE public.document_versions ADD COLUMN version_number integer;
ALTER TABLE storage.objects ADD COLUMN owner_id text,ADD COLUMN id uuid,ADD COLUMN updated_at timestamptz;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('fixture.actor',true),''),'30000000-0000-4000-8000-000000000001')::uuid
$$;
CREATE OR REPLACE FUNCTION p6one_demo_ged.managed_version_path(uuid,uuid,uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT concat($1,'/',$2,'/',$3,'/bank-attestation.pdf')
$$;
CREATE OR REPLACE FUNCTION p6one_demo_ged.object_allowed(text,boolean) RETURNS boolean LANGUAGE sql STABLE
 AS $$SELECT true /* p6one_finance_period.bank_evidence_storage( is wired in DEMO */$$;
CREATE OR REPLACE FUNCTION p6one_finance_period.bank_evidence_scope(p_tenant uuid, p_project uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
   AND p6one_session_read.require_active(true) IS NOT NULL AND public.is_organization_member(p_tenant)
   AND public.p6one_authorize(p_tenant,'finance','READ','tenant',NULL)
   AND public.p6one_authorize(p_tenant,'finance','READ','finance.collections',NULL)
   AND public.p6one_authorize(p_tenant,'projects','READ','project',p_project)
   AND public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL)
$function$;
CREATE OR REPLACE FUNCTION p6one_finance_period.bank_evidence_can_review(p_tenant uuid, p_author uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT p_author IS NOT NULL AND auth.uid() IS NOT NULL AND auth.uid()<>p_author
   AND public.p6one_authorize(p_tenant,'finance','VALIDATE','tenant',NULL)
   AND public.p6one_authorize(p_tenant,'finance','VALIDATE','finance.collections',NULL)
   AND public.p6one_authorize(p_tenant,'documents','APPROVE','tenant',NULL)
$function$;
CREATE OR REPLACE FUNCTION public.p6one_finance_bank_evidence_row(p_tenant uuid, p_document uuid, p_write boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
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
$function$;
CREATE OR REPLACE FUNCTION public.p6one_finance_bank_evidence(p_tenant uuid, p_project uuid, p_period uuid, p_action text, p_reference text, p_amount numeric DEFAULT NULL::numeric, p_booked_on date DEFAULT NULL::date, p_command uuid DEFAULT NULL::uuid, p_version uuid DEFAULT NULL::uuid, p_object uuid DEFAULT NULL::uuid, p_uploaded_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_synthetic boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET "TimeZone" TO 'UTC'
AS $function$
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
$function$;
REVOKE ALL ON FUNCTION public.p6one_finance_bank_evidence(uuid,uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.p6one_finance_bank_evidence(uuid,uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean) TO authenticated;
\ir finance-billing-invoice-bank-evidence.sql
\set old_period '91000000-0000-4000-8000-000000000001'
\set old_project '91000000-0000-4000-8000-000000000002'
\set prepare '91000000-0000-4000-8000-000000000003'
\set approve '91000000-0000-4000-8000-000000000004'
\set storage_id '91000000-0000-4000-8000-000000000005'
INSERT INTO public.project_projects VALUES (:'org',:'old_project','EUR',NULL);
UPDATE public.project_financial_periods SET id=:'old_period',project_id=:'old_project',invoice_date=current_date,
 collected_amount=0,invoiced_amount=45,collection_status='not_due' WHERE organization_id=:'org';
SET ROLE authenticated;
SET fixture.scope='yes';
SET fixture.aal='aal2';
SET fixture.approver='yes';
SELECT pg_temp.ok(public.p6one_finance_bank_evidence(:'org',:'old_project',:'old_period','get','legacy-statement')->>'state'='missing',
 'historical public signature still works');
SELECT pg_temp.ok(public.p6one_finance_invoice_bank_evidence(:'org',:'deposit_id','get','official-statement')->>'state'='missing',
 'official receipt query before deposit');
SELECT p->>'versionId' AS proof_version,p->>'documentId' AS proof_master,p->>'path' AS proof_path
 FROM public.p6one_finance_invoice_bank_evidence(:'org',:'deposit_id','reserve','official-statement',12,current_date,
  :'prepare',NULL,NULL,NULL,true) p \gset
SELECT pg_temp.ok(p->'facts'->>'invoiceId'=:'deposit_id' AND p->'facts'->>'invoiceReference'=:'deposit_ref'
 AND p->'facts'->>'periodId' IS NULL AND (p->>'canUpload')::boolean,'exact invoice binding and author resume')
 FROM public.p6one_finance_invoice_bank_evidence(:'org',:'deposit_id','get','official-statement') p;
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_finance_bank_evidence(%L,%L,%L,%L,%L)',
 :'org',:'old_project',:'old_period','get','official-statement'),'42501'),'same bank reference cannot be moved to a historical period');
RESET ROLE;
INSERT INTO storage.objects VALUES('p6one-demo360-private',:'proof_path','{"mimetype":"application/pdf","size":250}',
 '30000000-0000-4000-8000-000000000001',:'storage_id',statement_timestamp());
SELECT updated_at::text AS uploaded_at FROM storage.objects WHERE id=:'storage_id' \gset
SET ROLE authenticated;
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_finance_invoice_bank_evidence(%L,%L,%L,%L,NULL,NULL,%L,%L,%L,%L)',
 :'org',:'deposit_id','approve','official-statement',:'approve',:'proof_version',:'storage_id',:'uploaded_at'),'42501'),'author cannot approve own bank upload');
SET fixture.actor='30000000-0000-4000-8000-000000000002';
SELECT pg_temp.ok(p->>'state'='approved' AND p->'facts'->>'invoiceId'=:'deposit_id','independent approval seals exact invoice proof')
 FROM public.p6one_finance_invoice_bank_evidence(:'org',:'deposit_id','approve','official-statement',NULL,NULL,
  :'approve',:'proof_version',:'storage_id',:'uploaded_at') p;
-- Earlier fixture rollback closed the operator. Restore the grant here only
-- to qualify the full integrated path on the disposable database.
RESET ROLE;
GRANT EXECUTE ON FUNCTION public.p6one_finance_collection_allocation(uuid,uuid,uuid,numeric,date,text,uuid) TO authenticated;
SET ROLE authenticated;
SELECT pg_temp.ok(p->>'collectedCents'='2200' AND p->>'outstandingCents'='2120','approved evidence enters the same collection ledger')
 FROM public.p6one_finance_collection_allocation(:'org',:'deposit_id',gen_random_uuid(),12,current_date,'official-statement',:'proof_version') p;
RESET ROLE;
\ir finance-billing-invoice-bank-evidence-rollback.sql
SET ROLE authenticated;
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_finance_invoice_bank_evidence(%L,%L,%L,%L)',:'org',:'deposit_id',
 'get','official-statement'),'42501'),'rollback closes only invoice intake');
SELECT pg_temp.ok(public.p6one_finance_bank_evidence(:'org',:'old_project',:'old_period','get','legacy-statement')->>'state'='missing',
 'historical entry point stays available after rollback');
\echo P6ONE_TEST_PASS invoice banking intake, independent review, exact proof and historical compatibility
