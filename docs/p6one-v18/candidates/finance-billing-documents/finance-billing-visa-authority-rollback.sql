BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL check_function_bodies=on;
DO $guard$
BEGIN
 IF EXISTS(SELECT FROM public.canonical_access_grants WHERE module_key='finance' AND scope_key='finance.billing'
   AND permission_key='APPROVE' AND effect='allow' AND revoked_at IS NULL AND (ends_at IS NULL OR ends_at>statement_timestamp()))
 THEN RAISE EXCEPTION 'FINANCE_VISA_REVOKE_ACTIVE_DELEGATIONS_FIRST'; END IF;
END
$guard$;
DO $patch$
DECLARE
 v_fn regprocedure;
 v_before text;
 v_after text;
 v_from text;
 v_to text;
 v_patch record;
 v_definitions jsonb:='{}'::jsonb;
BEGIN
 FOR v_patch IN SELECT * FROM (VALUES
 ('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)',
   $old$ IF p_action='read' THEN
  RETURN jsonb_build_object('id',p_id,'reference',v_reference,'version',v_version,'history',v_history,'available',to_jsonb(v_allowed));$old$,
   $new$ IF p_action='read' THEN
  IF NOT v_ordinary THEN v_history:=jsonb_strip_nulls(jsonb_build_object('visa',v_history->'visa')); END IF;
  RETURN jsonb_build_object('id',p_id,'reference',v_reference,'version',v_version,'history',v_history,'available',to_jsonb(v_allowed))
   ||CASE WHEN v_exact_visa AND NOT v_ordinary THEN jsonb_build_object('preview',jsonb_build_object(
     'customer',v_snapshot->'customerName','currency',v_snapshot->'currency',
     'lines',(SELECT jsonb_agg(jsonb_build_object('description',l.value->'description','quantity',l.value->'quantity',
       'totalCents',l.value->'totalCents','projectCode',l.value->'projectCode') ORDER BY l.position)
       FROM jsonb_array_elements(v_snapshot->'lines') WITH ORDINALITY AS l(value,position))))
    ELSE '{}'::jsonb END;$new$),
 ('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)',
   $old$   AND p6one_billing_drafts.billing_action_allowed(p_tenant,CASE WHEN action IN ('visa','cancel') THEN 'approve' ELSE 'edit' END) IS TRUE
   AND p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,
     CASE WHEN action IN ('visa','cancel') THEN 'APPROVE' ELSE 'WRITE' END) IS TRUE$old$,
   $new$   AND ((action='visa' AND v_exact_visa) OR (
      v_ordinary AND p6one_billing_drafts.billing_action_allowed(p_tenant,CASE WHEN action IN ('visa','cancel') THEN 'approve' ELSE 'edit' END) IS TRUE
      AND p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,
        CASE WHEN action IN ('visa','cancel') THEN 'APPROVE' ELSE 'WRITE' END) IS TRUE))$new$),
 ('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)',
   $old$   OR (p_action='transmit' AND public.p6one_authorize(p_tenant,'finance','SHARE','finance.billing',p_id) IS NOT TRUE)$old$,
   $new$   OR (p_action='transmit' AND public.p6one_authorize(p_tenant,'finance','SHARE','finance.billing',p_id) IS NOT TRUE))$new$),
 ('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)',
   $old$  IF p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,'READ') IS NOT TRUE
   OR p6one_billing_drafts.billing_action_allowed(p_tenant,$old$,
   $new$  v_exact_visa:=p_action='visa' AND p6one_billing_drafts.issued_visa_allowed(p_tenant,p_id,v_creator,v_snapshot);
  IF NOT v_exact_visa AND (NOT v_ordinary
   OR p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,'READ') IS NOT TRUE
   OR p6one_billing_drafts.billing_action_allowed(p_tenant,$new$),
 ('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)',
   $old$ IF NOT FOUND OR p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,'READ') IS NOT TRUE
 THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_DENIED' USING ERRCODE='42501'; END IF;$old$,
   $new$ IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_DENIED' USING ERRCODE='42501'; END IF;
 v_ordinary:=(p6one_billing_drafts.billing_action_allowed(p_tenant,'view') IS TRUE
   OR p6one_billing_drafts.billing_action_allowed(p_tenant,'read_draft') IS TRUE)
   AND p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,'READ') IS TRUE;
 v_exact_visa:=p_action IN ('read','visa') AND p6one_billing_drafts.issued_visa_allowed(p_tenant,p_id,v_creator,v_snapshot);
 IF NOT (v_ordinary OR v_exact_visa) THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_DENIED' USING ERRCODE='42501'; END IF;$new$),
 ('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)',
   $old$ OR public.is_organization_member(p_tenant) IS NOT TRUE
  OR (p6one_billing_drafts.billing_action_allowed(p_tenant,'view') IS NOT TRUE
   AND p6one_billing_drafts.billing_action_allowed(p_tenant,'read_draft') IS NOT TRUE)$old$,
   $new$ OR public.is_organization_member(p_tenant) IS NOT TRUE$new$),
 ('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)',
   $old$ v_allowed text[];$old$,
   $new$ v_allowed text[];
 v_ordinary boolean;
 v_exact_visa boolean;$new$),
 ('p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)',
   $old$ IF v_contract.object_type='issued_billing_bl' THEN$old$,
   $new$ IF v_contract.object_type='issued_billing_visa' AND (
   (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR
   public.p6one_authorize(p_tenant,'finance','APPROVE',p_scope,p_scope_id) IS NOT TRUE OR
   p6one_billing_drafts.issued_visa_offer_allowed(p_tenant,p_recipient,p_scope_id) IS NOT TRUE
 ) THEN RETURN NULL; END IF;
 IF v_contract.object_type='issued_billing_bl' THEN$new$),
 ('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)',
   $old$p_type='issued_billing_bl' THEN p6one_admin_access_delegation.billing_bl_review_finance_veto(p_tenant,p_user)$old$,
   $new$p_type IN ('issued_billing_bl','issued_billing_visa') THEN p6one_admin_access_delegation.billing_bl_review_finance_veto(p_tenant,p_user)$new$),
 ('p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)',
   $old$ WHEN 'issued_billing_bl' THEN$old$,
   $new$ WHEN 'issued_billing_visa' THEN
  PERFORM FROM p6one_billing_drafts.issued_references r JOIN p6one_billing_drafts.issued_snapshots s USING (organization_id,reference)
    WHERE r.organization_id=p_tenant AND r.draft_id=p_object AND r.document_type IN ('bl','bdf') FOR SHARE OF r,s;
 WHEN 'issued_billing_bl' THEN$new$),
 ('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)',
   $old$ WHEN p_type='issued_billing_bl' THEN EXISTS ($old$,
   $new$ WHEN p_type='issued_billing_visa' THEN EXISTS (
  SELECT FROM p6one_billing_drafts.issued_references r
  JOIN p6one_billing_drafts.issued_snapshots s USING (organization_id,reference)
  WHERE r.organization_id=p_tenant AND r.draft_id=p_object AND r.document_type IN ('bl','bdf')
 )
 WHEN p_type='issued_billing_bl' THEN EXISTS ($new$),
 ('p6one_admin_access_delegation.business_object_contracts()',
   $old$('document','finance','READ','issued_billing_bl',interval '2 hours',ARRAY['manager','member','user']),$old$,
   $new$('document','finance','READ','issued_billing_bl',interval '2 hours',ARRAY['manager','member','user']),
       ('finance.billing','finance','APPROVE','issued_billing_visa',interval '2 hours',ARRAY['manager']),$new$)
 ) changes(signature,prior,next_body)
 LOOP
   v_fn:=v_patch.signature::regprocedure;
   v_before:=coalesce(v_definitions->>v_fn::text,replace(pg_get_functiondef(v_fn),chr(13),''));
   v_from:=replace(v_patch.next_body,chr(13),'');
   v_to:=replace(v_patch.prior,chr(13),'');
   IF (length(v_before)-length(replace(v_before,v_from,'')))<>length(v_from)
   THEN RAISE EXCEPTION 'FINANCE_VISA_UNEXPECTED_DEFINITION %',v_fn; END IF;
   v_definitions:=v_definitions||jsonb_build_object(v_fn::text,replace(v_before,v_from,v_to));
 END LOOP;
 -- Validate and install each complete function, never an intermediate edit.
 FOR v_after IN SELECT value FROM jsonb_each_text(v_definitions) LOOP
   EXECUTE v_after;
 END LOOP;
END
$patch$;
DROP FUNCTION public.p6one_billing_document_visa_queue(uuid,text);
DROP FUNCTION p6one_billing_drafts.issued_visa_offer_allowed(uuid,uuid,uuid);
DROP FUNCTION p6one_billing_drafts.issued_visa_allowed(uuid,uuid,uuid,jsonb);
DELETE FROM public.canonical_scope_registry registry WHERE registry.scope_key='finance.billing'
 AND registry.fr_label='Visa du document de facturation émis'
 AND NOT EXISTS(SELECT FROM public.canonical_access_grants WHERE scope_key=registry.scope_key);
COMMIT;
