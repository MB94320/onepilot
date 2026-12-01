-- Local candidate. Requires line-projects and numbering candidates first.
-- This command issues a BL. A BdF needs a separate allocation against accepted
-- BL lines so it cannot consume a billable quantity twice.
BEGIN;

CREATE TABLE p6one_billing_drafts.issued_snapshots (
  organization_id uuid NOT NULL,
  reference text NOT NULL,
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot)='object'),
  PRIMARY KEY (organization_id,reference),
  FOREIGN KEY (organization_id,reference)
    REFERENCES p6one_billing_drafts.issued_references(organization_id,reference)
);
ALTER TABLE p6one_billing_drafts.issued_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_billing_drafts.issued_snapshots FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER p6one_keep_issued_billing_snapshot
BEFORE UPDATE OR DELETE ON p6one_billing_drafts.issued_snapshots
FOR EACH ROW EXECUTE FUNCTION p6one_billing_drafts.keep_issued_reference();

-- Existing clients update the draft header before replacing the lines. This
-- guard also applies to the rollback build and never releases issued numbers.
CREATE FUNCTION p6one_billing_drafts.prevent_issued_draft_change()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
BEGIN
 IF EXISTS (SELECT FROM p6one_billing_drafts.issued_references
    WHERE organization_id=OLD.organization_id AND draft_id=OLD.id) THEN
   RAISE EXCEPTION 'BILLING_DRAFT_ALREADY_ISSUED' USING ERRCODE='PT409';
 END IF;
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.prevent_issued_draft_change() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER p6one_issued_billing_draft_immutable
BEFORE UPDATE OR DELETE ON public.finance_billing_document_drafts
FOR EACH ROW EXECUTE FUNCTION p6one_billing_drafts.prevent_issued_draft_change();

CREATE FUNCTION p6one_billing_drafts.issue_bl(p_tenant uuid,p_id uuid,p_expected_version integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_draft public.finance_billing_document_drafts%ROWTYPE;
 v_source jsonb;
 v_lines jsonb;
 v_client text;
 v_issue p6one_billing_drafts.issued_references%ROWTYPE;
 v_snapshot jsonb;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR p_id IS NULL OR p_expected_version IS NULL OR p_expected_version<1
    OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','WRITE') IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','APPROVE') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS NOT TRUE THEN
   RAISE EXCEPTION 'BILLING_ISSUE_DENIED' USING ERRCODE='42501';
 END IF;

 SELECT * INTO v_draft FROM public.finance_billing_document_drafts
 WHERE organization_id=p_tenant AND id=p_id AND created_by=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_DRAFT_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF v_draft.kind<>'bl' THEN RAISE EXCEPTION 'BILLING_ISSUE_BL_REQUIRED' USING ERRCODE='22023'; END IF;
 IF v_draft.version<>p_expected_version THEN RAISE EXCEPTION 'BILLING_DRAFT_CONFLICT' USING ERRCODE='PT409'; END IF;

 -- Check current permissions for all referenced projects and orders before
 -- returning or creating a receipt. A retry never reuses caller-supplied data.
 v_source := p6one_billing_drafts.get_draft(p_tenant,p_id);
 SELECT legal_name INTO v_client FROM public.external_organizations
 WHERE organization_id=p_tenant AND id=v_draft.client_id
   AND public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin','manager','member')
     AND public.p6_commerce_party_visible(p_tenant,id,roles);
 IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_ISSUE_CUSTOMER_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_issue FROM p6one_billing_drafts.issued_references
 WHERE organization_id=p_tenant AND draft_id=p_id;
 IF FOUND THEN
   SELECT snapshot INTO STRICT v_snapshot FROM p6one_billing_drafts.issued_snapshots
   WHERE organization_id=p_tenant AND reference=v_issue.reference;
 ELSE
   SELECT jsonb_agg(item.value || jsonb_strip_nulls(jsonb_build_object(
      'projectCode',project.code,'orderReference',order_doc.reference)) ORDER BY item.ordinal)
   INTO v_lines
   FROM jsonb_array_elements(v_source->'lines') WITH ORDINALITY AS item(value,ordinal)
   LEFT JOIN public.project_projects project
     ON project.organization_id=p_tenant AND project.id=coalesce((item.value->>'projectId')::uuid,v_draft.project_id)
   LEFT JOIN public.commercial_documents order_doc
     ON order_doc.organization_id=p_tenant AND order_doc.id=(item.value->>'orderId')::uuid;
   IF v_lines IS NULL THEN RAISE EXCEPTION 'BILLING_ISSUE_NO_LINES' USING ERRCODE='22023'; END IF;
   INSERT INTO p6one_billing_drafts.issued_references(organization_id,draft_id,draft_version,document_type,reference)
    VALUES(p_tenant,p_id,p_expected_version,'bl',p6one_delivery.next_number(p_tenant,'bl'))
    RETURNING * INTO v_issue;
   v_snapshot := v_source || jsonb_build_object('lines',v_lines,'customerName',v_client);
   INSERT INTO p6one_billing_drafts.issued_snapshots(organization_id,reference,snapshot)
    VALUES(p_tenant,v_issue.reference,v_snapshot);
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
    VALUES(auth.uid(),p_tenant,'billing_draft.issue','finance_billing_document_draft',p_id,'success',
     jsonb_build_object('reference',v_issue.reference,'version',v_issue.draft_version,'kind','bl'));
 END IF;
 -- Return metadata only. The frozen snapshot is reserved for the subsequent PDF
 -- and GED command, which will authorize its own read and export scopes.
 RETURN jsonb_build_object('id',p_id,'version',v_issue.draft_version,
   'reference',v_issue.reference,'issuedAt',v_issue.issued_at);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.issue_bl(uuid,uuid,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.issue_bl(uuid,uuid,integer) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_issue_bl(p_tenant uuid,p_id uuid,p_expected_version integer)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.issue_bl(p_tenant,p_id,p_expected_version)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_issue_bl(uuid,uuid,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_issue_bl(uuid,uuid,integer) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.read_bl_snapshot(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_draft jsonb;
 v_result jsonb;
BEGIN
 v_draft := p6one_billing_drafts.get_draft(p_tenant,p_id);
 IF public.p6one_authorize(p_tenant,'finance','EXPORT') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.billing','export') IS NOT TRUE
    OR NOT EXISTS (SELECT FROM public.external_organizations
      WHERE organization_id=p_tenant AND id=(v_draft->>'clientId')::uuid
        AND public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin','manager','member')
        AND public.p6_commerce_party_visible(p_tenant,id,roles)) THEN
   RAISE EXCEPTION 'BILLING_ISSUE_EXPORT_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT snap.snapshot || jsonb_build_object('reference',receipt.reference,'issuedAt',receipt.issued_at)
   INTO v_result
 FROM p6one_billing_drafts.issued_references receipt
 JOIN p6one_billing_drafts.issued_snapshots snap USING (organization_id,reference)
 WHERE receipt.organization_id=p_tenant AND receipt.draft_id=p_id AND receipt.document_type='bl';
 IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_ISSUE_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 RETURN v_result;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.read_bl_snapshot(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.read_bl_snapshot(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_bl_snapshot(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.read_bl_snapshot(p_tenant,p_id)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_bl_snapshot(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_bl_snapshot(uuid,uuid) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.bl_issue_state(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_draft jsonb;
 v_issue p6one_billing_drafts.issued_references%ROWTYPE;
BEGIN
 v_draft := p6one_billing_drafts.get_draft(p_tenant,p_id);
 IF v_draft->>'kind'<>'bl' THEN RAISE EXCEPTION 'BILLING_ISSUE_BL_REQUIRED' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_issue FROM p6one_billing_drafts.issued_references WHERE organization_id=p_tenant AND draft_id=p_id;
 IF FOUND THEN
   RETURN jsonb_build_object('canIssue',false,'id',p_id,'version',v_issue.draft_version,
      'reference',v_issue.reference,'issuedAt',v_issue.issued_at);
 END IF;
 RETURN jsonb_build_object('canIssue',
   public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE
   AND public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE
   AND EXISTS (SELECT FROM public.external_organizations
      WHERE organization_id=p_tenant AND id=(v_draft->>'clientId')::uuid
        AND public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin','manager','member')
     AND public.p6_commerce_party_visible(p_tenant,id,roles))
   AND p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.bl_issue_state(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.bl_issue_state(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_bl_issue_state(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.bl_issue_state(p_tenant,p_id)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_bl_issue_state(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_bl_issue_state(uuid,uuid) TO authenticated;

COMMIT;
