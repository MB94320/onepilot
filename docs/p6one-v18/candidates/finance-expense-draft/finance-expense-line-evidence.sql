BEGIN;

DO $check$
BEGIN
 IF to_regprocedure('p6one_finance_expense.workflow_manager_allowed(uuid)') IS NULL
 OR to_regprocedure('p6one_demo_ged.object_allowed(text,boolean)') IS NULL
 OR to_regprocedure('p6one_demo_ged.managed_version_veto(uuid,uuid,uuid)') IS NULL
 OR to_regprocedure('p6one_delivery.next_number(uuid,text)') IS NULL
 OR NOT EXISTS (SELECT FROM storage.buckets WHERE id='p6one-demo360-private' AND public IS FALSE)
 OR EXISTS (SELECT FROM pg_class WHERE oid IN ('public.platform_document_catalog'::regclass,'public.document_versions'::regclass,
   'storage.objects'::regclass,'public.finance_expense_items'::regclass) AND NOT relrowsecurity)
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_PREREQUISITES'; END IF;
END
$check$;

CREATE TABLE p6one_finance_expense.line_evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 report_id uuid NOT NULL REFERENCES public.finance_expense_reports(id),
 line_id uuid NOT NULL REFERENCES public.finance_expense_items(id),
 document_id uuid NOT NULL UNIQUE,
 version_id uuid NOT NULL UNIQUE,
 path text NOT NULL UNIQUE,
 reserved_by uuid NOT NULL,
 reservation_command uuid NOT NULL,
 expires_at timestamptz NOT NULL,
 abandoned_at timestamptz,
 review_action text CHECK (review_action IN ('approve','reject')),
 reviewed_by uuid,
 reviewed_at timestamptz,
 review_command uuid,
 object_id uuid,
 object_updated_at timestamptz,
 audit_id bigint REFERENCES public.canonical_audit_events(id),
 UNIQUE (organization_id,reserved_by,reservation_command),
 CHECK ((review_action IS NULL AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_command IS NULL AND object_id IS NULL AND object_updated_at IS NULL)
 OR (review_action IS NOT NULL AND reviewed_by IS NOT NULL AND reviewed_by<>reserved_by AND reviewed_at IS NOT NULL
    AND review_command IS NOT NULL AND object_id IS NOT NULL AND object_updated_at IS NOT NULL))
);
CREATE UNIQUE INDEX finance_expense_line_evidence_current
 ON p6one_finance_expense.line_evidence(organization_id,line_id)
 WHERE review_action IS DISTINCT FROM 'reject' AND abandoned_at IS NULL;
ALTER TABLE p6one_finance_expense.line_evidence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE p6one_finance_expense.line_evidence FROM PUBLIC,anon,authenticated,service_role;

-- Scope is anchored to the canonical line, report, employee and manager.
CREATE FUNCTION p6one_finance_expense.line_evidence_actor(p_tenant uuid,p_line uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $actor$
DECLARE
 v_actor uuid:=auth.uid();
 v_employee uuid;
 v_subject uuid;
 v_manager uuid;
 v_subject_user uuid;
BEGIN
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
   OR public.is_organization_member(p_tenant) IS NOT TRUE THEN RETURN NULL; END IF;
 SELECT e.id INTO v_employee
 FROM public.hr_employees e JOIN public.organization_members m ON (m.organization_id,m.user_id)=(e.organization_id,e.user_id)
 WHERE e.id=public.current_hr_employee_id(p_tenant) AND e.organization_id=p_tenant AND e.user_id=v_actor AND e.is_active
   AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL AND m.starts_at<=statement_timestamp()
   AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp());
 IF v_employee IS NULL THEN RETURN NULL; END IF;
 SELECT e.id,e.manager_employee_id,e.user_id INTO v_subject,v_manager,v_subject_user
 FROM public.finance_expense_items i JOIN public.finance_expense_reports r
  ON r.organization_id=i.organization_id AND r.id=i.report_id
 JOIN public.hr_employees e ON e.organization_id=i.organization_id AND e.id=r.employee_id AND e.is_active
 WHERE i.organization_id=p_tenant AND i.id=p_line AND i.archived_at IS NULL AND r.archived_at IS NULL
   AND r.status IN ('submitted','manager_approved','finance_approved','paid')
   AND p6one_finance_expense.project_visible(p_tenant,r.project_id) IS TRUE
   AND p6one_finance_expense.project_visible(p_tenant,i.project_id) IS TRUE;
 IF NOT FOUND OR v_subject_user IS NULL THEN RETURN NULL; END IF;
 IF v_subject=v_employee AND v_subject_user=v_actor AND p6one_finance_expense.allowed(p_tenant,'READ') IS TRUE THEN RETURN 'owner'; END IF;
 IF v_subject_user<>v_actor AND (
   (v_manager=v_employee AND p6one_finance_expense.workflow_manager_allowed(p_tenant) IS TRUE
     AND public.p6one_authorize(p_tenant,'finance','VALIDATE','tenant',NULL) IS TRUE)
   OR (p6one_finance_expense.allowed(p_tenant,'READ') IS TRUE AND p6one_finance_expense.allowed(p_tenant,'VALIDATE') IS TRUE)
 ) THEN RETURN 'reviewer'; END IF;
 RETURN NULL;
EXCEPTION WHEN insufficient_privilege THEN RETURN NULL;
END
$actor$;
REVOKE ALL ON FUNCTION p6one_finance_expense.line_evidence_actor(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_expense.line_evidence_ged_allowed(p_tenant uuid,p_document uuid,p_version uuid,p_action text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $capability$
 SELECT public.p6one_authorize(p_tenant,'documents',p_action,'tenant',NULL) IS TRUE
 AND NOT EXISTS (
   SELECT FROM unnest(ARRAY[p_document,p_version]) scoped(id)
   CROSS JOIN LATERAL public.p6one_authorization_decision(p_tenant,'documents',p_action,'document',scoped.id) decision
   WHERE NOT coalesce(decision->>'allowed'='true' OR decision->>'source'='scope',false)
 )
$capability$;
REVOKE ALL ON FUNCTION p6one_finance_expense.line_evidence_ged_allowed(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;

-- Called exclusively from the existing GED validator. NULL means ordinary GED.
CREATE FUNCTION p6one_finance_expense.line_evidence_storage_verdict(p_name text,p_write boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $storage$
DECLARE
 v_link p6one_finance_expense.line_evidence%ROWTYPE;
 v_identity text;
BEGIN
 SELECT * INTO v_link FROM p6one_finance_expense.line_evidence WHERE path=p_name;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF v_link.abandoned_at IS NOT NULL OR NOT EXISTS (
   SELECT FROM public.platform_document_catalog d JOIN public.document_versions v
     ON (v.organization_id,v.document_id)=(d.organization_id,d.id)
   WHERE d.id=v_link.document_id AND d.organization_id=v_link.organization_id AND v.id=v_link.version_id
     AND d.module_key='finance' AND d.category='expense_receipt' AND d.source_reference=v_link.line_id::text
     AND d.archived_at IS NULL AND upper(v.classification)='INTERNAL'
     AND v.metadata->>'privateFileReference'='storage://p6one-demo360-private/'||v_link.path
     AND ((v_link.review_action IS NULL AND d.status='draft' AND v.status='PENDING')
       OR (v_link.review_action='approve' AND d.status='approved' AND v.status='ACTIVE')
       OR (v_link.review_action='reject' AND d.status='rejected' AND v.status='ARCHIVED'))
 ) THEN RETURN false; END IF;
 v_identity:=p6one_finance_expense.line_evidence_actor(v_link.organization_id,v_link.line_id);
 IF p_write THEN
  RETURN coalesce(v_identity='owner' AND auth.uid()=v_link.reserved_by AND v_link.review_action IS NULL
   AND v_link.expires_at>statement_timestamp() AND p6one_finance_expense.allowed(v_link.organization_id,'WRITE') IS TRUE
   AND EXISTS (SELECT FROM public.finance_expense_reports r WHERE r.organization_id=v_link.organization_id AND r.id=v_link.report_id
     AND r.archived_at IS NULL AND r.status IN ('submitted','manager_approved'))
   AND p6one_finance_expense.line_evidence_ged_allowed(v_link.organization_id,v_link.document_id,v_link.version_id,'WRITE') IS TRUE,false);
 END IF;
 RETURN coalesce(v_identity IN ('owner','reviewer')
   AND p6one_demo_ged.managed_version_veto(v_link.organization_id,v_link.version_id,auth.uid()) IS FALSE
   AND p6one_finance_expense.line_evidence_ged_allowed(v_link.organization_id,v_link.document_id,v_link.version_id,'READ') IS TRUE,false);
END
$storage$;
REVOKE ALL ON FUNCTION p6one_finance_expense.line_evidence_storage_verdict(text,boolean) FROM PUBLIC,anon,authenticated,service_role;

-- Keep sensitive evidence out of all broader catalogue and version projections.
CREATE FUNCTION public.p6one_finance_expense_ged_row_allowed(p_tenant uuid,p_document uuid,p_version uuid DEFAULT NULL,p_write boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $catalogue$
 SELECT NOT EXISTS (
   SELECT FROM p6one_finance_expense.line_evidence l WHERE l.document_id=p_document
    AND (p_write IS TRUE OR l.organization_id IS DISTINCT FROM p_tenant OR (p_version IS NOT NULL AND p_version IS DISTINCT FROM l.version_id)
      OR p6one_finance_expense.line_evidence_storage_verdict(l.path,false) IS NOT TRUE)
 )
$catalogue$;
REVOKE ALL ON FUNCTION public.p6one_finance_expense_ged_row_allowed(uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_expense_ged_row_allowed(uuid,uuid,uuid,boolean) TO authenticated;
CREATE POLICY p6one_expense_ged_catalogue_scope ON public.platform_document_catalog AS RESTRICTIVE FOR SELECT TO authenticated
 USING (public.p6one_finance_expense_ged_row_allowed(organization_id,id,NULL));
CREATE POLICY p6one_expense_ged_version_scope ON public.document_versions AS RESTRICTIVE FOR SELECT TO authenticated
 USING (public.p6one_finance_expense_ged_row_allowed(organization_id,document_id,id));
CREATE POLICY p6one_expense_ged_catalogue_insert ON public.platform_document_catalog AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (public.p6one_finance_expense_ged_row_allowed(organization_id,id,NULL,true));
CREATE POLICY p6one_expense_ged_catalogue_update ON public.platform_document_catalog AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (public.p6one_finance_expense_ged_row_allowed(organization_id,id,NULL,true))
 WITH CHECK (public.p6one_finance_expense_ged_row_allowed(organization_id,id,NULL,true));
CREATE POLICY p6one_expense_ged_catalogue_delete ON public.platform_document_catalog AS RESTRICTIVE FOR DELETE TO authenticated
 USING (public.p6one_finance_expense_ged_row_allowed(organization_id,id,NULL,true));
CREATE POLICY p6one_expense_ged_version_insert ON public.document_versions AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (public.p6one_finance_expense_ged_row_allowed(organization_id,document_id,id,true));
CREATE POLICY p6one_expense_ged_version_update ON public.document_versions AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (public.p6one_finance_expense_ged_row_allowed(organization_id,document_id,id,true))
 WITH CHECK (public.p6one_finance_expense_ged_row_allowed(organization_id,document_id,id,true));
CREATE POLICY p6one_expense_ged_version_delete ON public.document_versions AS RESTRICTIVE FOR DELETE TO authenticated
 USING (public.p6one_finance_expense_ged_row_allowed(organization_id,document_id,id,true));

-- Expose the line identifier only through the already scoped workflow projection.
DO $bridge$
DECLARE
 v_target regprocedure:=to_regprocedure('public.p6one_finance_expense_workflow(uuid,uuid,text,uuid,timestamptz,text)');
 v_source text:=replace(pg_get_functiondef(v_target),chr(13),'');
 v_anchor text:=$anchor$jsonb_agg(jsonb_build_object('date',i.expense_date$anchor$;
BEGIN
 IF v_source IS NULL OR md5(v_source)<>'03f4c82b769f366eb13f500260fc4b4e'
 OR length(v_source)-length(replace(v_source,v_anchor,''))<>length(v_anchor)
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_PROJECTION_CHANGED'; END IF;
 EXECUTE replace(v_source,v_anchor,$new$jsonb_agg(jsonb_build_object('id',i.id,'date',i.expense_date$new$);
END
$bridge$;

CREATE FUNCTION public.p6one_finance_expense_line_evidence(
 p_tenant uuid,p_line uuid,p_action text,p_command uuid DEFAULT NULL,p_version uuid DEFAULT NULL,
 p_object uuid DEFAULT NULL,p_uploaded_at timestamptz DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $evidence$
DECLARE
 v_actor uuid:=auth.uid();
 v_kind text;
 v_report public.finance_expense_reports%ROWTYPE;
 v_link p6one_finance_expense.line_evidence%ROWTYPE;
 v_document uuid;
 v_version uuid;
 v_path text;
 v_object uuid;
 v_object_updated timestamptz;
 v_audit bigint;
 v_state text;
 v_mutable boolean;
 v_can_reserve boolean;
 v_can_review boolean;
BEGIN
 IF p_tenant IS NULL OR p_line IS NULL OR p_action IS NULL OR p_action NOT IN ('get','reserve','approve','reject')
  OR (p_action='get' AND (p_command IS NOT NULL OR p_version IS NOT NULL))
  OR (p_action='reserve' AND (p_command IS NULL OR p_version IS NOT NULL))
  OR (p_action IN ('approve','reject') AND (p_command IS NULL OR p_version IS NULL OR p_object IS NULL
    OR p_uploaded_at IS NULL OR NOT isfinite(p_uploaded_at)))
  OR (p_action NOT IN ('approve','reject') AND (p_object IS NOT NULL OR p_uploaded_at IS NOT NULL))
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_INVALID' USING ERRCODE='22023'; END IF;
 v_kind:=p6one_finance_expense.line_evidence_actor(p_tenant,p_line);
 IF v_kind IS NULL OR public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS NOT TRUE
  OR (p_action='reserve' AND (v_kind<>'owner' OR p6one_finance_expense.allowed(p_tenant,'WRITE') IS NOT TRUE
     OR public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS NOT TRUE))
  OR (p_action IN ('approve','reject') AND v_kind<>'reviewer')
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action<>'get' THEN
  SELECT r.* INTO v_report FROM public.finance_expense_reports r
  JOIN public.finance_expense_items i ON i.report_id=r.id AND i.organization_id=r.organization_id
  WHERE r.organization_id=p_tenant AND i.id=p_line AND i.archived_at IS NULL AND r.archived_at IS NULL
  FOR UPDATE OF r;
  IF NOT FOUND OR v_report.status NOT IN ('submitted','manager_approved')
  THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_CONFLICT' USING ERRCODE='PT409'; END IF;
 END IF;

 SELECT EXISTS (SELECT FROM public.finance_expense_items i JOIN public.finance_expense_reports r
  ON r.organization_id=i.organization_id AND r.id=i.report_id WHERE i.organization_id=p_tenant AND i.id=p_line
  AND i.archived_at IS NULL AND r.archived_at IS NULL AND r.status IN ('submitted','manager_approved')) INTO v_mutable;
 v_can_reserve:=v_mutable AND v_kind='owner' AND p6one_finance_expense.allowed(p_tenant,'WRITE') IS TRUE
   AND public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS TRUE
   AND position('p6one_finance_expense.line_evidence_storage_verdict(' IN
     pg_get_functiondef('p6one_demo_ged.object_allowed(text,boolean)'::regprocedure))>0;

 IF p_action='reserve' THEN
  IF position('p6one_finance_expense.line_evidence_storage_verdict(' IN
    pg_get_functiondef('p6one_demo_ged.object_allowed(text,boolean)'::regprocedure))=0
  THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_STORAGE_UNAVAILABLE' USING ERRCODE='PT503'; END IF;
  SELECT * INTO v_link FROM p6one_finance_expense.line_evidence
   WHERE organization_id=p_tenant AND reserved_by=v_actor AND reservation_command=p_command;
  IF FOUND AND v_link.line_id IS DISTINCT FROM p_line THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_CONFLICT' USING ERRCODE='PT409'; END IF;
  IF NOT FOUND THEN
   UPDATE p6one_finance_expense.line_evidence l SET abandoned_at=clock_timestamp()
   WHERE l.organization_id=p_tenant AND l.line_id=p_line AND l.review_action IS NULL AND l.abandoned_at IS NULL
     AND l.expires_at<=clock_timestamp()
     AND NOT EXISTS (SELECT FROM storage.objects f WHERE f.bucket_id='p6one-demo360-private' AND f.name=l.path);
   IF EXISTS (SELECT FROM p6one_finance_expense.line_evidence
     WHERE organization_id=p_tenant AND line_id=p_line AND review_action IS DISTINCT FROM 'reject' AND abandoned_at IS NULL)
   THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_CONFLICT' USING ERRCODE='PT409'; END IF;
   v_document:=gen_random_uuid(); v_version:=gen_random_uuid();
   v_path:=concat(p_tenant,'/',v_document,'/',v_version,'/expense-supporting.pdf');
   INSERT INTO p6one_finance_expense.line_evidence(organization_id,report_id,line_id,document_id,version_id,path,
     reserved_by,reservation_command,expires_at)
   VALUES(p_tenant,v_report.id,p_line,v_document,v_version,v_path,v_actor,p_command,clock_timestamp()+interval '1 hour')
   RETURNING * INTO v_link;
   INSERT INTO public.platform_document_catalog(id,organization_id,code,title,module_key,phase,category,file_format,version,status,source_reference)
   VALUES(v_document,p_tenant,p6one_delivery.next_number(p_tenant,'document'),'Justificatif de note de frais','finance','expenses','expense_receipt','PDF','1','draft',p_line::text);
   INSERT INTO public.document_versions(id,organization_id,document_id,version_number,metadata,classification,status)
   VALUES(v_version,p_tenant,v_document,1,
     jsonb_build_object('privateFileReference','storage://p6one-demo360-private/'||v_path),'internal','PENDING');
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
   VALUES(v_actor,p_tenant,'finance.expense.evidence.reserve','finance_expense_item',p_line,'success',
     jsonb_build_object('commandId',p_command,'reportId',v_report.id,'documentId',v_document,'versionId',v_version));
  END IF;
 ELSIF p_action IN ('approve','reject') THEN
  SELECT * INTO v_link FROM p6one_finance_expense.line_evidence
   WHERE organization_id=p_tenant AND line_id=p_line AND version_id=p_version AND abandoned_at IS NULL FOR UPDATE;
  IF NOT FOUND OR v_link.reserved_by=v_actor OR
   p6one_finance_expense.line_evidence_ged_allowed(p_tenant,v_link.document_id,v_link.version_id,'APPROVE') IS NOT TRUE
  THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
  IF v_link.review_action IS NOT NULL AND (v_link.review_action<>p_action OR v_link.review_command<>p_command OR v_link.reviewed_by<>v_actor
    OR v_link.object_id<>p_object OR v_link.object_updated_at<>p_uploaded_at)
   THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_CONFLICT' USING ERRCODE='PT409'; END IF;
  IF v_link.review_action IS NULL THEN
   SELECT f.id,f.updated_at INTO v_object,v_object_updated
    FROM public.platform_document_catalog d JOIN public.document_versions v
     ON (v.organization_id,v.document_id)=(d.organization_id,d.id)
    JOIN storage.buckets b ON b.id='p6one-demo360-private' AND NOT b.public
    JOIN storage.objects f ON f.bucket_id=b.id AND f.name=v_link.path AND f.owner_id=v_link.reserved_by::text
    WHERE d.id=v_link.document_id AND d.organization_id=p_tenant AND v.id=v_link.version_id
      AND d.module_key='finance' AND d.category='expense_receipt' AND d.source_reference=p_line::text
      AND d.status='draft' AND d.archived_at IS NULL AND v.status='PENDING' AND upper(v.classification)='INTERNAL'
      AND v.metadata->>'privateFileReference'='storage://'||f.bucket_id||'/'||f.name
      AND f.metadata->>'mimetype'='application/pdf'
      AND CASE WHEN f.metadata->>'size' ~ '^[0-9]{1,8}$'
        THEN (f.metadata->>'size')::integer BETWEEN 8 AND 10485760 ELSE false END
    FOR UPDATE OF d,v FOR SHARE OF b,f;
   IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_FILE_REQUIRED' USING ERRCODE='PT409'; END IF;
   IF v_object IS DISTINCT FROM p_object OR v_object_updated IS DISTINCT FROM p_uploaded_at
   THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_OBJECT_CHANGED' USING ERRCODE='PT409'; END IF;
   UPDATE public.document_versions SET status=CASE WHEN p_action='approve' THEN 'ACTIVE' ELSE 'ARCHIVED' END
    WHERE organization_id=p_tenant AND id=v_link.version_id AND document_id=v_link.document_id;
   UPDATE public.platform_document_catalog SET status=CASE WHEN p_action='approve' THEN 'approved' ELSE 'rejected' END,updated_at=clock_timestamp()
    WHERE organization_id=p_tenant AND id=v_link.document_id;
   UPDATE public.finance_expense_items SET receipt_status=CASE WHEN p_action='approve' THEN 'verified' ELSE 'rejected' END
    WHERE organization_id=p_tenant AND id=p_line AND report_id=v_link.report_id AND archived_at IS NULL;
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
   VALUES(v_actor,p_tenant,'finance.expense.evidence.'||p_action,'finance_expense_item',p_line,'success',
     jsonb_build_object('commandId',p_command,'reportId',v_link.report_id,'documentId',v_link.document_id,
       'versionId',v_link.version_id,'objectId',v_object,'objectUpdatedAt',v_object_updated))
   RETURNING id INTO v_audit;
   UPDATE p6one_finance_expense.line_evidence SET review_action=p_action, reviewed_by=v_actor,
    reviewed_at=clock_timestamp(),review_command=p_command,object_id=v_object,object_updated_at=v_object_updated,audit_id=v_audit
    WHERE id=v_link.id RETURNING * INTO v_link;
  END IF;
 ELSE
  SELECT * INTO v_link FROM p6one_finance_expense.line_evidence
   WHERE organization_id=p_tenant AND line_id=p_line ORDER BY (abandoned_at IS NULL AND review_action IS DISTINCT FROM 'reject') DESC,expires_at DESC LIMIT 1;
 END IF;
 IF v_link.id IS NULL THEN
  RETURN jsonb_build_object('organizationId',p_tenant,'lineId',p_line,'state','missing',
    'canReserve',v_can_reserve,'canReview',false);
 END IF;
 IF p6one_finance_expense.line_evidence_ged_allowed(p_tenant,v_link.document_id,v_link.version_id,'READ') IS NOT TRUE
  THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT f.id,f.updated_at INTO v_object,v_object_updated FROM storage.objects f
 WHERE f.bucket_id='p6one-demo360-private' AND f.name=v_link.path AND f.owner_id=v_link.reserved_by::text;
 v_state:=coalesce(v_link.review_action,CASE WHEN v_object IS NOT NULL THEN 'uploaded_unverified'
   WHEN v_link.expires_at<=clock_timestamp() OR v_link.abandoned_at IS NOT NULL THEN 'expired' ELSE 'reserved' END);
 v_can_review:=v_mutable AND v_kind='reviewer' AND v_link.reserved_by<>v_actor AND v_state='uploaded_unverified'
   AND p6one_finance_expense.line_evidence_ged_allowed(p_tenant,v_link.document_id,v_link.version_id,'APPROVE') IS TRUE
   AND p6one_finance_expense.line_evidence_storage_verdict(v_link.path,false) IS TRUE;
 RETURN jsonb_build_object('organizationId',p_tenant,'lineId',p_line,'documentId',v_link.document_id,'versionId',v_link.version_id,
   'auditId',v_link.audit_id::text,'expiresAt',v_link.expires_at,'state',v_state,
   'canReserve',v_can_reserve AND (v_state IN ('expired','reject') OR (v_state='reserved' AND v_link.reserved_by=v_actor)),
   'reservationCommand',CASE WHEN v_kind='owner' AND v_link.reserved_by=v_actor AND v_state='reserved' THEN v_link.reservation_command END,
   'canReview',v_can_review)
  || CASE WHEN p_action='reserve' AND v_link.abandoned_at IS NULL AND v_link.expires_at>clock_timestamp() AND v_link.review_action IS NULL
       OR p_action='get' AND v_object IS NOT NULL AND p6one_finance_expense.line_evidence_storage_verdict(v_link.path,false) IS TRUE
     THEN jsonb_build_object('bucket','p6one-demo360-private','path',v_link.path,'objectId',v_object,'uploadedAt',v_object_updated)
     ELSE '{}'::jsonb END;
END
$evidence$;
REVOKE ALL ON FUNCTION public.p6one_finance_expense_line_evidence(uuid,uuid,text,uuid,uuid,uuid,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_expense_line_evidence(uuid,uuid,text,uuid,uuid,uuid,timestamptz) TO authenticated;

COMMIT;
