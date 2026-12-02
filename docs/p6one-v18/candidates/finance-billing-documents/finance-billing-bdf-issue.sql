-- Local candidate. Requires the issued BL, acceptance and allocation candidates.
-- Issues a BdF tied to accepted BL lines. Other billing models keep their
-- existing draft workflow. This command never generates a statutory invoice.
BEGIN;

CREATE FUNCTION p6one_billing_drafts.bdf_authorized_customer(p_tenant uuid,p_draft jsonb)
RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT party.legal_name FROM public.external_organizations party
 WHERE party.organization_id=p_tenant AND party.id=(p_draft->>'clientId')::uuid
   AND public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin','manager','member')
   AND public.p6_commerce_party_visible(p_tenant,party.id,party.roles)
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.bdf_authorized_customer(uuid,jsonb) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_billing_drafts.issue_bdf(p_tenant uuid,p_id uuid,p_expected_version integer,p_allocations jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_draft public.finance_billing_document_drafts%ROWTYPE;
 v_source jsonb;
 v_lines jsonb;
 v_client text;
 v_issue p6one_billing_drafts.issued_references%ROWTYPE;
 v_snapshot jsonb;
 v_mapping record;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR p_id IS NULL OR p_expected_version IS NULL OR p_expected_version<1
    OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','WRITE') IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','APPROVE') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS NOT TRUE
 THEN RAISE EXCEPTION 'BDF_ISSUE_DENIED' USING ERRCODE='42501'; END IF;

 IF jsonb_typeof(p_allocations) IS DISTINCT FROM 'array' OR octet_length(p_allocations::text)>24000
 THEN RAISE EXCEPTION 'BDF_ALLOCATION_PAYLOAD_INVALID' USING ERRCODE='22023'; END IF;

 SELECT * INTO v_draft FROM public.finance_billing_document_drafts
 WHERE organization_id=p_tenant AND id=p_id AND created_by=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_DRAFT_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF v_draft.kind<>'bdf' THEN RAISE EXCEPTION 'BDF_ISSUE_DRAFT_REQUIRED' USING ERRCODE='22023'; END IF;
 IF v_draft.version<>p_expected_version THEN RAISE EXCEPTION 'BILLING_DRAFT_CONFLICT' USING ERRCODE='PT409'; END IF;

 v_source:=p6one_billing_drafts.get_draft(p_tenant,p_id);
 v_client:=p6one_billing_drafts.bdf_authorized_customer(p_tenant,v_source);
 IF v_client IS NULL THEN RAISE EXCEPTION 'BDF_ISSUE_CUSTOMER_DENIED' USING ERRCODE='42501'; END IF;
 IF jsonb_array_length(p_allocations)<>jsonb_array_length(v_source->'lines')
   OR EXISTS (SELECT FROM jsonb_array_elements(p_allocations) item WHERE jsonb_typeof(item)<>'object')
 THEN RAISE EXCEPTION 'BDF_ALLOCATION_LINE_COVERAGE_REQUIRED' USING ERRCODE='22023'; END IF;
 IF EXISTS (SELECT FROM jsonb_array_elements(p_allocations) item
   WHERE jsonb_typeof(item->'blReference') IS DISTINCT FROM 'string' OR jsonb_typeof(item->'blLineNumber') IS DISTINCT FROM 'number'
     OR (item->>'blReference') !~ '^BL-[1-9][0-9]{3}-(?!000)[0-9]{3}$'
     OR (item->>'blLineNumber') !~ '^([1-9][0-9]?|1[0-9]{2}|200)$'
     OR EXISTS(SELECT FROM jsonb_object_keys(item) key WHERE key NOT IN ('blReference','blLineNumber')))
 THEN RAISE EXCEPTION 'BDF_ALLOCATION_PAYLOAD_INVALID' USING ERRCODE='22023'; END IF;

 SELECT * INTO v_issue FROM p6one_billing_drafts.issued_references WHERE organization_id=p_tenant AND draft_id=p_id;
 IF FOUND THEN
   SELECT snapshot INTO STRICT v_snapshot FROM p6one_billing_drafts.issued_snapshots
    WHERE organization_id=p_tenant AND reference=v_issue.reference;
   IF v_snapshot->'blAllocations' IS DISTINCT FROM p_allocations
   THEN RAISE EXCEPTION 'BDF_ISSUE_ALLOCATION_CHANGED' USING ERRCODE='PT409'; END IF;
 ELSE
   -- All issuers acquire source locks in the same order. Allocation checks and
   -- official numbering share the draft transaction and either all commit or none do.
   PERFORM 1 FROM p6one_billing_drafts.issued_references
    WHERE organization_id=p_tenant AND document_type='bl'
       AND reference IN (SELECT item->>'blReference' FROM jsonb_array_elements(p_allocations) item)
    ORDER BY reference FOR UPDATE;

   SELECT jsonb_agg(item.value || jsonb_strip_nulls(jsonb_build_object(
      'projectCode',project.code,'orderReference',order_doc.reference)) ORDER BY item.ordinal)
   INTO v_lines
   FROM jsonb_array_elements(v_source->'lines') WITH ORDINALITY AS item(value,ordinal)
   LEFT JOIN public.project_projects project
     ON project.organization_id=p_tenant
    AND project.id=coalesce((item.value->>'projectId')::uuid,
         CASE WHEN (v_source->>'lineProjectsStored')::boolean IS NOT TRUE THEN v_draft.project_id END)
   LEFT JOIN public.commercial_documents order_doc
     ON order_doc.organization_id=p_tenant AND order_doc.id=(item.value->>'orderId')::uuid;
   IF v_lines IS NULL THEN RAISE EXCEPTION 'BDF_ISSUE_NO_LINES' USING ERRCODE='22023'; END IF;

   INSERT INTO p6one_billing_drafts.issued_references(organization_id,draft_id,draft_version,document_type,reference)
    VALUES(p_tenant,p_id,p_expected_version,'bdf',p6one_delivery.next_number(p_tenant,'bdf'))
    RETURNING * INTO v_issue;
   v_snapshot:=v_source || jsonb_build_object('lines',v_lines,'customerName',v_client,'blAllocations',p_allocations);
   INSERT INTO p6one_billing_drafts.issued_snapshots(organization_id,reference,snapshot)
    VALUES(p_tenant,v_issue.reference,v_snapshot);
   FOR v_mapping IN
    SELECT item.value->>'blReference' AS bl_reference,(item.value->>'blLineNumber')::integer AS bl_line,
      item.ordinal::integer AS bdf_line
    FROM jsonb_array_elements(p_allocations) WITH ORDINALITY AS item(value,ordinal)
    ORDER BY bl_reference,bl_line,bdf_line
   LOOP
    PERFORM p6one_billing_drafts.reserve_bdf_line(p_tenant,v_mapping.bl_reference,v_mapping.bl_line,
      v_issue.reference,v_mapping.bdf_line);
   END LOOP;
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
    VALUES(auth.uid(),p_tenant,'billing_draft.issue','finance_billing_document_draft',p_id,'success',
     jsonb_build_object('reference',v_issue.reference,'version',v_issue.draft_version,'kind','bdf',
       'allocatedLines',jsonb_array_length(p_allocations)));
 END IF;
 RETURN jsonb_build_object('id',p_id,'version',v_issue.draft_version,'reference',v_issue.reference,'issuedAt',v_issue.issued_at);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.issue_bdf(uuid,uuid,integer,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.issue_bdf(uuid,uuid,integer,jsonb) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_issue_bdf(p_tenant uuid,p_id uuid,p_expected_version integer,p_allocations jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.issue_bdf(p_tenant,p_id,p_expected_version,p_allocations)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_issue_bdf(uuid,uuid,integer,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_issue_bdf(uuid,uuid,integer,jsonb) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.bdf_issue_state(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_draft jsonb;
 v_issue p6one_billing_drafts.issued_references%ROWTYPE;
BEGIN
 v_draft:=p6one_billing_drafts.get_draft(p_tenant,p_id);
 IF v_draft->>'kind'<>'bdf' THEN RAISE EXCEPTION 'BDF_ISSUE_DRAFT_REQUIRED' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_issue FROM p6one_billing_drafts.issued_references WHERE organization_id=p_tenant AND draft_id=p_id;
 IF FOUND THEN
   RETURN jsonb_build_object('canIssue',false,'id',p_id,'version',v_issue.draft_version,
      'reference',v_issue.reference,'issuedAt',v_issue.issued_at);
 END IF;
 RETURN jsonb_build_object('canIssue',
   public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE
   AND public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE
   AND p6one_billing_drafts.bdf_authorized_customer(p_tenant,v_draft) IS NOT NULL
   AND p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.bdf_issue_state(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.bdf_issue_state(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_bdf_issue_state(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.bdf_issue_state(p_tenant,p_id)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_bdf_issue_state(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_bdf_issue_state(uuid,uuid) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.read_bdf_snapshot(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_draft jsonb;
 v_result jsonb;
BEGIN
 v_draft:=p6one_billing_drafts.get_draft(p_tenant,p_id);
 IF public.p6one_authorize(p_tenant,'finance','EXPORT') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.billing','export') IS NOT TRUE
    OR p6one_billing_drafts.bdf_authorized_customer(p_tenant,v_draft) IS NULL
 THEN RAISE EXCEPTION 'BDF_ISSUE_EXPORT_DENIED' USING ERRCODE='42501'; END IF;

 SELECT snap.snapshot || jsonb_build_object('reference',receipt.reference,'issuedAt',receipt.issued_at) INTO v_result
 FROM p6one_billing_drafts.issued_references receipt
 JOIN p6one_billing_drafts.issued_snapshots snap USING (organization_id,reference)
 WHERE receipt.organization_id=p_tenant AND receipt.draft_id=p_id AND receipt.document_type='bdf';
 IF NOT FOUND THEN RAISE EXCEPTION 'BDF_ISSUE_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 RETURN v_result;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.read_bdf_snapshot(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.read_bdf_snapshot(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_bdf_snapshot(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.read_bdf_snapshot(p_tenant,p_id)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_bdf_snapshot(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_bdf_snapshot(uuid,uuid) TO authenticated;
COMMIT;
