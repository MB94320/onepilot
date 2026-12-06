-- Lifecycle attestations append to the canonical command and audit journals.
-- The issued reference, frozen version, lines and GED proofs stay unchanged.
BEGIN;

CREATE INDEX billing_document_lifecycle_target ON p6one_delivery.commands(organization_id,(payload->>'target'),created_at)
 WHERE operation='BILLING_DOCUMENT_LIFECYCLE';

CREATE FUNCTION p6one_billing_drafts.billing_lifecycle_cancelled(p_tenant uuid,p_reference text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT EXISTS(
  SELECT FROM p6one_billing_drafts.issued_references r
  JOIN p6one_delivery.commands c ON c.organization_id=r.organization_id AND c.payload->>'target'=r.draft_id::text
  WHERE r.organization_id=p_tenant AND r.reference=p_reference
   AND c.operation='BILLING_DOCUMENT_LIFECYCLE' AND c.payload->>'action'='cancel'
 );
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.billing_lifecycle_cancelled(uuid,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_billing_drafts.billing_lifecycle_status(p_tenant uuid,p_id uuid)
RETURNS text LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT CASE WHEN bool_or(payload->>'action'='archive') THEN 'archived'
             WHEN bool_or(payload->>'action'='cancel') THEN 'cancelled' END
 FROM p6one_delivery.commands
 WHERE organization_id=p_tenant AND operation='BILLING_DOCUMENT_LIFECYCLE' AND payload->>'target'=p_id::text;
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.billing_lifecycle_status(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_billing_drafts.billing_lifecycle_authority(p_tenant uuid,p_draft uuid,p_snapshot jsonb,p_permission text)
RETURNS boolean LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
DECLARE v_projects uuid[]; v_orders uuid[];
BEGIN
 IF public.p6one_authorize(p_tenant,'finance',p_permission) IS NOT TRUE THEN RETURN false; END IF;
 IF p6one_billing_drafts.is_founder_tenant_mode(p_tenant) THEN
  RETURN p6one_billing_drafts.billing_objects_allowed(p_tenant,p_draft,p_permission);
 END IF;
 SELECT coalesce(array_agg(DISTINCT target.project_id) FILTER (WHERE target.project_id IS NOT NULL),ARRAY[]::uuid[]),
  coalesce(array_agg(DISTINCT target.order_id) FILTER (WHERE target.order_id IS NOT NULL),ARRAY[]::uuid[])
 INTO v_projects,v_orders
 FROM (SELECT coalesce((line->>'projectId')::uuid,
            CASE WHEN (p_snapshot->>'lineProjectsStored')::boolean IS NOT TRUE THEN (p_snapshot->>'projectId')::uuid END) project_id,
           (line->>'orderId')::uuid order_id
       FROM jsonb_array_elements(p_snapshot->'lines') line) target;
 RETURN p6one_billing_drafts.finance_billing_objects_allowed(p_tenant,p_permission,
   (p_snapshot->>'clientId')::uuid,v_projects,v_orders);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.billing_lifecycle_authority(uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_billing_document_lifecycle(
 p_tenant uuid,p_id uuid,p_action text DEFAULT 'read',p_command uuid DEFAULT NULL,
 p_evidence text DEFAULT NULL,p_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_actor uuid:=auth.uid();
 v_reference text;
 v_kind text;
 v_version integer;
 v_creator uuid;
 v_snapshot jsonb;
 v_history jsonb;
 v_allowed text[];
 v_payload jsonb;
 v_result jsonb;
 v_prior p6one_delivery.commands%ROWTYPE;
 v_evidence text:=nullif(btrim(p_evidence),'');
 v_reason text:=nullif(btrim(p_reason),'');
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR p_id IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR v_actor IS NULL
  OR public.is_organization_member(p_tenant) IS NOT TRUE
  OR (p6one_billing_drafts.billing_action_allowed(p_tenant,'view') IS NOT TRUE
   AND p6one_billing_drafts.billing_action_allowed(p_tenant,'read_draft') IS NOT TRUE)
 THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('read','visa','sign','transmit','cancel','archive')
  OR (p_action='read' AND num_nonnulls(p_command,p_evidence,p_reason)<>0)
  OR (p_action<>'read' AND (p_command IS NULL OR v_reason IS NULL OR length(v_reason)>500 OR v_reason~'[[:cntrl:]]'))
  OR (p_action IN ('visa','sign','transmit') AND (v_evidence IS NULL OR length(v_evidence)>145 OR v_evidence~'[[:cntrl:]]'))
  OR (p_action IN ('cancel','archive') AND p_evidence IS NOT NULL)
 THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_INVALID' USING ERRCODE='22023'; END IF;
 SELECT r.reference,r.document_type,r.draft_version,d.created_by,s.snapshot
 INTO v_reference,v_kind,v_version,v_creator,v_snapshot
 FROM p6one_billing_drafts.issued_references r
 JOIN p6one_billing_drafts.issued_snapshots s USING (organization_id,reference)
 JOIN public.finance_billing_document_drafts d ON (d.organization_id,d.id)=(r.organization_id,r.draft_id)
 WHERE r.organization_id=p_tenant AND r.draft_id=p_id;
 IF NOT FOUND OR p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,'READ') IS NOT TRUE
 THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action<>'read' THEN
  IF current_setting('transaction_isolation')='repeatable read'
  THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_REQUIRES_CURRENT_STATE' USING ERRCODE='0A000'; END IF;
  PERFORM p6one_finance_closure.reserve_journal_tenant(p_tenant);
  -- Match the allocation lock order. Cancellations release balances by
  -- projecting out the cancelled request, keeping its allocation rows.
  IF p_action='cancel' AND v_kind='bdf' THEN
   PERFORM FROM p6one_billing_drafts.issued_references source
   WHERE source.organization_id=p_tenant AND source.document_type='bl'
    AND source.reference IN (SELECT bl_reference FROM p6one_billing_drafts.bdf_line_allocations
      WHERE organization_id=p_tenant AND bdf_reference=v_reference)
   ORDER BY source.reference FOR UPDATE;
  END IF;
  PERFORM FROM p6one_billing_drafts.issued_references
   WHERE organization_id=p_tenant AND draft_id=p_id FOR UPDATE;
  PERFORM pg_advisory_xact_lock(hashtextextended('billing-lifecycle:'||p_tenant::text||':'||v_actor::text||':'||p_command::text,0));
  IF p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,'READ') IS NOT TRUE
   OR p6one_billing_drafts.billing_action_allowed(p_tenant,
     CASE WHEN p_action IN ('visa','cancel') THEN 'approve' ELSE 'edit' END) IS NOT TRUE
   OR p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,
     CASE WHEN p_action IN ('visa','cancel') THEN 'APPROVE' ELSE 'WRITE' END) IS NOT TRUE
   OR (p_action='visa' AND (v_actor=v_creator OR public.p6one_authorize(p_tenant,'documents','APPROVE') IS NOT TRUE))
   OR (p_action='transmit' AND public.p6one_authorize(p_tenant,'finance','SHARE','finance.billing',p_id) IS NOT TRUE)
  THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_DENIED' USING ERRCODE='42501'; END IF;
  v_payload:=jsonb_build_object('target',p_id,'reference',v_reference,'version',v_version,
   'action',p_action,'evidence',v_evidence,'reason',v_reason);
  SELECT * INTO v_prior FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=v_actor AND request_id=p_command;
  IF FOUND THEN
   IF v_prior.operation<>'BILLING_DOCUMENT_LIFECYCLE' OR v_prior.payload IS DISTINCT FROM v_payload
   THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_REPLAY_CONFLICT' USING ERRCODE='PT409'; END IF;
   RETURN v_prior.result;
  END IF;
 END IF;

 SELECT coalesce(jsonb_object_agg(c.payload->>'action',c.result),'{}'::jsonb) INTO v_history
 FROM p6one_delivery.commands c WHERE c.organization_id=p_tenant AND c.operation='BILLING_DOCUMENT_LIFECYCLE'
  AND c.payload->>'target'=p_id::text;

 v_allowed:=ARRAY(
  SELECT action FROM (VALUES
   ('visa',NOT(v_history?'visa') AND v_actor<>v_creator AND public.p6one_authorize(p_tenant,'documents','APPROVE') IS TRUE),
   ('sign',v_history?'visa' AND NOT(v_history?'sign')),
   ('transmit',v_history?'sign' AND NOT(v_history?'transmit')
     AND public.p6one_authorize(p_tenant,'finance','SHARE','finance.billing',p_id) IS TRUE),
   ('cancel',NOT(v_history?'cancel') AND
     CASE WHEN v_kind='bl' THEN NOT EXISTS (SELECT FROM p6one_billing_drafts.bl_acceptances
       WHERE organization_id=p_tenant AND bl_reference=v_reference)
       AND NOT EXISTS (SELECT FROM p6one_billing_drafts.bdf_line_allocations
       WHERE organization_id=p_tenant AND bl_reference=v_reference)
     ELSE NOT EXISTS (SELECT FROM p6one_billing_drafts.issued_invoices
       WHERE organization_id=p_tenant AND bdf_reference=v_reference) END),
   ('archive',v_history?'cancel' OR v_history?'transmit' OR (v_kind='bl' AND EXISTS (
      SELECT FROM p6one_billing_drafts.bl_acceptances WHERE organization_id=p_tenant AND bl_reference=v_reference)))
  ) choices(action,valid_state)
  WHERE valid_state AND NOT(v_history?'archive') AND (action='archive' OR NOT(v_history?'cancel'))
   AND p6one_billing_drafts.billing_action_allowed(p_tenant,CASE WHEN action IN ('visa','cancel') THEN 'approve' ELSE 'edit' END) IS TRUE
   AND p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,
     CASE WHEN action IN ('visa','cancel') THEN 'APPROVE' ELSE 'WRITE' END) IS TRUE
 );
 IF p_action='read' THEN
  RETURN jsonb_build_object('id',p_id,'reference',v_reference,'version',v_version,'history',v_history,'available',to_jsonb(v_allowed));
 END IF;
 IF NOT(p_action=ANY(v_allowed)) THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_INVALID_STATE' USING ERRCODE='PT409'; END IF;
 IF p_action='cancel' THEN
  PERFORM p6one_finance_closure.assert_project_period_open(p_tenant,current_date,current_date);
  PERFORM p6one_finance_closure.assert_project_period_open(p_tenant,(v_snapshot->>'periodStart')::date,
   (v_snapshot->>'periodEnd')::date);
 END IF;

 v_result:=jsonb_build_object('id',p_id,'reference',v_reference,'version',v_version,'action',p_action,
  'evidence',v_evidence,'reason',v_reason,'recordedAt',statement_timestamp());
 INSERT INTO p6one_delivery.commands(organization_id,actor_id,request_id,operation,payload,result)
 VALUES(p_tenant,v_actor,p_command,'BILLING_DOCUMENT_LIFECYCLE',v_payload,v_result);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(v_actor,p_tenant,'billing_document.'||p_action,'finance_billing_document_draft',p_id,'success',
  jsonb_build_object('reference',v_reference,'version',v_version,'evidence',v_evidence,'reason',v_reason));
 RETURN v_result;
END
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text) TO authenticated;

DO $guards$
DECLARE v_before text; v_after text;
BEGIN
 v_before:=pg_get_functiondef('p6one_billing_drafts.read_accepted_bl_source_impl(uuid,text,boolean,boolean)'::regprocedure);
 IF md5(v_before)<>'95e317e8242e3f35335a9703cf2b628c' THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_BL_PRECONDITION'; END IF;
 v_after:=replace(v_before,$old$ RETURN v_snapshot;$old$,$new$ IF p6one_billing_drafts.billing_lifecycle_cancelled(p_tenant,p_reference) THEN
  RAISE EXCEPTION 'BILLING_LIFECYCLE_CANCELLED' USING ERRCODE='PT409';
 END IF;
 RETURN v_snapshot;$new$);
 IF v_after=v_before THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_BL_PRECONDITION'; END IF;
 EXECUTE v_after;

 v_before:=pg_get_functiondef('p6one_billing_drafts.attest_bl_acceptance(uuid,text,uuid,uuid,date,text)'::regprocedure);
 IF md5(v_before)<>'be1174c48fbb164d4fde9b40b0bc264a' THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_ATTESTATION_PRECONDITION'; END IF;
 v_after:=replace(v_before,$old$ PERFORM 1 FROM p6one_billing_drafts.issued_references WHERE organization_id=p_tenant AND reference=p_reference FOR UPDATE;$old$,
 $new$ PERFORM 1 FROM p6one_billing_drafts.issued_references WHERE organization_id=p_tenant AND reference=p_reference FOR UPDATE;
 IF p6one_billing_drafts.billing_lifecycle_cancelled(p_tenant,p_reference) THEN
  RAISE EXCEPTION 'BILLING_LIFECYCLE_CANCELLED' USING ERRCODE='PT409';
 END IF;$new$);
 IF v_after=v_before THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_ATTESTATION_PRECONDITION'; END IF;
 EXECUTE v_after;

 v_before:=pg_get_functiondef('p6one_billing_drafts.bl_availability(uuid,text)'::regprocedure);
 IF md5(v_before)<>'7ec534f1bf80bba22135ba9196ffcbc7' THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_ALLOCATION_PRECONDITION'; END IF;
 v_after:=replace(v_before,$old$AND a.bl_line_number=line.ordinal$old$,
 $new$AND a.bl_line_number=line.ordinal
    AND NOT p6one_billing_drafts.billing_lifecycle_cancelled(p_tenant,a.bdf_reference)$new$);
 IF v_after=v_before THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_ALLOCATION_PRECONDITION'; END IF;
 EXECUTE v_after;

 v_before:=pg_get_functiondef('p6one_billing_drafts.invoice_bdf_source(uuid,text,text,text)'::regprocedure);
 v_after:=replace(v_before,$old$ -- Source lines remain tied to an issued, allocated contract.$old$,
 $new$ IF p6one_billing_drafts.billing_lifecycle_cancelled(p_tenant,p_bdf) THEN
  RAISE EXCEPTION 'BILLING_LIFECYCLE_CANCELLED' USING ERRCODE='PT409';
 END IF;
 -- Source lines remain tied to an issued, allocated contract.$new$);
 IF v_after=v_before THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_INVOICE_PRECONDITION'; END IF;
 EXECUTE v_after;

 v_before:=pg_get_functiondef('p6one_billing_drafts.read_register(uuid,text,uuid,integer)'::regprocedure);
 IF md5(v_before)<>'6988c4a5e72faf4cc50788fa343da439' THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_REGISTER_PRECONDITION'; END IF;
 v_after:=replace(v_before,$old$     'reference',v_issue->'reference','issuedAt',v_issue->'issuedAt',$old$,
 $new$     'reference',v_issue->'reference','issuedAt',v_issue->'issuedAt',
     'lifecycleStatus',CASE WHEN v_issue->>'reference' IS NOT NULL
       THEN p6one_billing_drafts.billing_lifecycle_status(p_tenant,(v_draft->>'id')::uuid) END,$new$);
 IF v_after=v_before THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_REGISTER_PRECONDITION'; END IF;
 EXECUTE v_after;

 v_before:=pg_get_functiondef('p6one_billing_drafts.read_supervision_register(uuid,text,uuid,integer)'::regprocedure);
 IF md5(v_before)<>'5115c0aa1cd97614dc3fcc5e589b0862' THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_SUPERVISION_PRECONDITION'; END IF;
 v_after:=replace(v_before,$old$     'reference',v_row.reference,'issuedAt',v_row.issued_at,$old$,
 $new$     'reference',v_row.reference,'issuedAt',v_row.issued_at,
     'lifecycleStatus',p6one_billing_drafts.billing_lifecycle_status(p_tenant,v_row.draft_id),$new$);
 IF v_after=v_before THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_SUPERVISION_PRECONDITION'; END IF;
 EXECUTE v_after;
END
$guards$;

NOTIFY pgrst,'reload schema';
COMMIT;
