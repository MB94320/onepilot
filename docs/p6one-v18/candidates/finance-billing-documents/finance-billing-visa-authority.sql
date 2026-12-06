-- Give an existing independent reviewer a dated visa capability for one issued BL/BdF.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL check_function_bodies=on;
DO $preflight$
BEGIN
 IF md5(pg_get_functiondef('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)'::regprocedure)) IS DISTINCT FROM '5a165ec2d9843b3d82a07d8523cd9d0f'
 OR md5(pg_get_functiondef('p6one_billing_drafts.billing_lifecycle_authority(uuid,uuid,jsonb,text)'::regprocedure)) IS DISTINCT FROM 'a51456ab61668e380584fe6f06ff10dc'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.business_object_contracts()'::regprocedure)) IS DISTINCT FROM '992dc8f526dd44ef01833e8a92fbec62'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)'::regprocedure)) IS DISTINCT FROM 'a227b3afbc09296178a4b021bd2ab099'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)'::regprocedure)) IS DISTINCT FROM 'c0264822ec671af2323ad0a299ecefb6'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)'::regprocedure)) IS DISTINCT FROM 'cb53625af515e03d27b2595d588ec787'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)'::regprocedure)) IS DISTINCT FROM '2f75c162503d505b8a0efbca9baa4a79'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure))
    NOT IN ('b8d85c17f0fb1fc73a8a9a44c494cb6c','667368b53229b1d8438e57e2964c9319')
 OR EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key='finance.billing' AND NOT resource_bound)
 THEN RAISE EXCEPTION 'FINANCE_VISA_AUTHORITY_DEPENDENCIES_CHANGED'; END IF;
END
$preflight$;

INSERT INTO public.canonical_scope_registry(scope_key,fr_label,resource_bound)
VALUES ('finance.billing','Visa du document de facturation émis',true)
ON CONFLICT(scope_key) DO NOTHING;

-- Verify the frozen source, independent reviewer and exact delegated authority.
-- The review does not add the issued document to either existing register.
CREATE FUNCTION p6one_billing_drafts.issued_visa_allowed(
 p_tenant uuid,p_id uuid,p_creator uuid,p_snapshot jsonb
) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT coalesce(
  auth.uid() IS NOT NULL AND auth.uid()<>p_creator
  AND (auth.jwt()->>'aal')='aal2'
  AND public.is_organization_member(p_tenant)
  AND public.p6one_authorize(p_tenant,'finance','READ','tenant',NULL)
  AND public.p6one_authorize(p_tenant,'finance','APPROVE','tenant',NULL)
  AND public.p6one_authorize(p_tenant,'finance','APPROVE','finance.billing',p_id)
  AND public.p6one_authorize(p_tenant,'documents','APPROVE')
  AND p6one_admin_access_delegation.billing_bl_review_finance_veto(p_tenant,auth.uid()) IS FALSE
  AND NOT EXISTS (
   SELECT FROM public.platform_access_grants d
   WHERE d.organization_id=p_tenant AND d.module_key='finance' AND d.effect='deny' AND d.status='active'
    AND (d.user_id=auth.uid() OR d.employee_id=public.current_hr_employee_id(p_tenant))
    AND d.suspended_at IS NULL AND d.archived_at IS NULL
    AND d.starts_at<=statement_timestamp() AND (d.ends_at IS NULL OR d.ends_at>statement_timestamp())
    AND (coalesce(cardinality(d.submodule_keys),0)=0 OR EXISTS (
       SELECT FROM unnest(d.submodule_keys) k WHERE lower(btrim(k))='finance.billing'))
    AND EXISTS (SELECT FROM unnest(d.action_keys) k WHERE lower(btrim(k)) IN ('approve','issue'))
  )
  AND EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=auth.uid() AND g.module_key='finance'
    AND g.permission_key='APPROVE' AND g.scope_key='finance.billing' AND g.scope_id=p_id
    AND g.effect='allow' AND g.created_by<>auth.uid() AND g.revoked_at IS NULL
    AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp()
    AND p6one_admin_access_delegation.approval_membership(p_tenant,g.id,g.user_id)
  )
  AND EXISTS (
   SELECT FROM public.external_organizations party
   WHERE party.organization_id=p_tenant AND party.id=(p_snapshot->>'clientId')::uuid
    AND 'client'=ANY(party.roles) AND public.p6_commerce_party_visible(p_tenant,party.id,party.roles)
  )
  AND CASE WHEN jsonb_typeof(p_snapshot->'lines')='array'
    THEN jsonb_array_length(p_snapshot->'lines') BETWEEN 1 AND 200 ELSE false END
  AND NOT EXISTS (
   SELECT FROM jsonb_array_elements(p_snapshot->'lines') line
   CROSS JOIN LATERAL (
     SELECT coalesce((line->>'projectId')::uuid,
            CASE WHEN (p_snapshot->>'lineProjectsStored')::boolean IS NOT TRUE THEN (p_snapshot->>'projectId')::uuid END) project_id,
           (line->>'orderId')::uuid order_id
   ) bound
   WHERE bound.project_id IS NOT NULL AND (
     public.p6one_authorize(p_tenant,'projects','READ','project',bound.project_id) IS NOT TRUE
     OR NOT EXISTS(SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=bound.project_id
       AND p.archived_at IS NULL AND p.source_snapshot->>'third_party_id'=p_snapshot->>'clientId'))
   OR bound.order_id IS NOT NULL AND (
     public.p6one_authorize(p_tenant,'commerce','READ','contract',bound.order_id) IS NOT TRUE
     OR NOT EXISTS(SELECT FROM public.commercial_documents o WHERE o.organization_id=p_tenant AND o.id=bound.order_id
       AND o.document_type='order' AND o.third_party_id=(p_snapshot->>'clientId')::uuid))
   OR EXISTS(
     SELECT FROM public.canonical_access_grants d
     WHERE d.organization_id=p_tenant AND d.user_id=auth.uid() AND d.module_key='finance'
      AND d.permission_key IN ('READ','APPROVE') AND d.effect='deny' AND d.revoked_at IS NULL
      AND d.starts_at<=statement_timestamp() AND (d.ends_at IS NULL OR d.ends_at>statement_timestamp())
      AND ((d.scope_key='tenant' AND (d.scope_id IS NULL OR d.scope_id=p_tenant))
        OR (d.scope_key IN ('document','finance.billing') AND (d.scope_id IS NULL OR d.scope_id=p_id))
        OR (d.scope_key='client' AND (d.scope_id IS NULL OR d.scope_id=(p_snapshot->>'clientId')::uuid))
        OR (bound.project_id IS NOT NULL AND d.scope_key='project' AND (d.scope_id IS NULL OR d.scope_id=bound.project_id))
        OR (bound.order_id IS NOT NULL AND d.scope_key='contract' AND (d.scope_id IS NULL OR d.scope_id=bound.order_id)))
   )
  ),false)
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.issued_visa_allowed(uuid,uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_billing_drafts.issued_visa_offer_allowed(p_tenant uuid,p_recipient uuid,p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT EXISTS(
  SELECT FROM p6one_billing_drafts.issued_references r
  JOIN public.finance_billing_document_drafts d ON (d.organization_id,d.id)=(r.organization_id,r.draft_id)
  JOIN public.organization_members m ON m.organization_id=r.organization_id AND m.user_id=p_recipient
  WHERE r.organization_id=p_tenant AND r.draft_id=p_id AND r.document_type IN ('bl','bdf')
   AND d.created_by<>p_recipient
   AND p6one_commercial.feature_entitled(p_tenant,'module.documents')
   AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,'documents')
   AND EXISTS(SELECT FROM public.canonical_role_permissions rp
    WHERE rp.role_key=m.role AND rp.permission_key='APPROVE' AND rp.module_key='documents')
   AND EXISTS(SELECT FROM public.canonical_role_permissions rp
    WHERE rp.role_key=m.role AND rp.permission_key='APPROVE' AND rp.module_key='finance')
 )
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.issued_visa_offer_allowed(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_billing_document_visa_queue(p_tenant uuid,p_kind text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE v_actor uuid:=auth.uid();
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR p_kind IS NULL OR p_kind NOT IN ('bl','bdf') OR v_actor IS NULL
    OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR public.is_organization_member(p_tenant) IS NOT TRUE
 THEN RAISE EXCEPTION 'BILLING_LIFECYCLE_DENIED' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.reference,row.id),'[]'::jsonb) FROM (
   SELECT DISTINCT r.draft_id AS id,r.reference,r.draft_version AS version
   FROM public.canonical_access_grants g
   JOIN p6one_billing_drafts.issued_references r ON r.organization_id=g.organization_id AND r.draft_id=g.scope_id
   JOIN p6one_billing_drafts.issued_snapshots s ON s.organization_id=r.organization_id AND s.reference=r.reference
   JOIN public.finance_billing_document_drafts d ON (d.organization_id,d.id)=(r.organization_id,r.draft_id)
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='finance'
    AND g.permission_key='APPROVE' AND g.scope_key='finance.billing' AND g.effect='allow'
    AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp()
    AND r.document_type=p_kind AND p6one_billing_drafts.issued_visa_allowed(p_tenant,r.draft_id,d.created_by,s.snapshot)
   ORDER BY r.reference,r.draft_id,r.draft_version LIMIT 25
 ) row);
END
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_visa_queue(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_visa_queue(uuid,text) TO authenticated;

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
 ('p6one_admin_access_delegation.business_object_contracts()',
   $old$('document','finance','READ','issued_billing_bl',interval '2 hours',ARRAY['manager','member','user']),$old$,
   $new$('document','finance','READ','issued_billing_bl',interval '2 hours',ARRAY['manager','member','user']),
       ('finance.billing','finance','APPROVE','issued_billing_visa',interval '2 hours',ARRAY['manager']),$new$),
 ('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)',
   $old$ WHEN p_type='issued_billing_bl' THEN EXISTS ($old$,
   $new$ WHEN p_type='issued_billing_visa' THEN EXISTS (
  SELECT FROM p6one_billing_drafts.issued_references r
  JOIN p6one_billing_drafts.issued_snapshots s USING (organization_id,reference)
  WHERE r.organization_id=p_tenant AND r.draft_id=p_object AND r.document_type IN ('bl','bdf')
 )
 WHEN p_type='issued_billing_bl' THEN EXISTS ($new$),
 ('p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)',
   $old$ WHEN 'issued_billing_bl' THEN$old$,
   $new$ WHEN 'issued_billing_visa' THEN
  PERFORM FROM p6one_billing_drafts.issued_references r JOIN p6one_billing_drafts.issued_snapshots s USING (organization_id,reference)
    WHERE r.organization_id=p_tenant AND r.draft_id=p_object AND r.document_type IN ('bl','bdf') FOR SHARE OF r,s;
 WHEN 'issued_billing_bl' THEN$new$),
 ('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)',
   $old$p_type='issued_billing_bl' THEN p6one_admin_access_delegation.billing_bl_review_finance_veto(p_tenant,p_user)$old$,
   $new$p_type IN ('issued_billing_bl','issued_billing_visa') THEN p6one_admin_access_delegation.billing_bl_review_finance_veto(p_tenant,p_user)$new$),
 ('p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)',
   $old$ IF v_contract.object_type='issued_billing_bl' THEN$old$,
   $new$ IF v_contract.object_type='issued_billing_visa' AND (
   (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR
   public.p6one_authorize(p_tenant,'finance','APPROVE',p_scope,p_scope_id) IS NOT TRUE OR
   p6one_billing_drafts.issued_visa_offer_allowed(p_tenant,p_recipient,p_scope_id) IS NOT TRUE
 ) THEN RETURN NULL; END IF;
 IF v_contract.object_type='issued_billing_bl' THEN$new$),
 ('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)',
   $old$ v_allowed text[];$old$,
   $new$ v_allowed text[];
 v_ordinary boolean;
 v_exact_visa boolean;$new$),
 ('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)',
   $old$ OR public.is_organization_member(p_tenant) IS NOT TRUE
  OR (p6one_billing_drafts.billing_action_allowed(p_tenant,'view') IS NOT TRUE
   AND p6one_billing_drafts.billing_action_allowed(p_tenant,'read_draft') IS NOT TRUE)$old$,
   $new$ OR public.is_organization_member(p_tenant) IS NOT TRUE$new$),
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
   $old$  IF p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,'READ') IS NOT TRUE
   OR p6one_billing_drafts.billing_action_allowed(p_tenant,$old$,
   $new$  v_exact_visa:=p_action='visa' AND p6one_billing_drafts.issued_visa_allowed(p_tenant,p_id,v_creator,v_snapshot);
  IF NOT v_exact_visa AND (NOT v_ordinary
   OR p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,'READ') IS NOT TRUE
   OR p6one_billing_drafts.billing_action_allowed(p_tenant,$new$),
 ('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)',
   $old$   OR (p_action='transmit' AND public.p6one_authorize(p_tenant,'finance','SHARE','finance.billing',p_id) IS NOT TRUE)$old$,
   $new$   OR (p_action='transmit' AND public.p6one_authorize(p_tenant,'finance','SHARE','finance.billing',p_id) IS NOT TRUE))$new$),
 ('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)',
   $old$   AND p6one_billing_drafts.billing_action_allowed(p_tenant,CASE WHEN action IN ('visa','cancel') THEN 'approve' ELSE 'edit' END) IS TRUE
   AND p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,
     CASE WHEN action IN ('visa','cancel') THEN 'APPROVE' ELSE 'WRITE' END) IS TRUE$old$,
   $new$   AND ((action='visa' AND v_exact_visa) OR (
      v_ordinary AND p6one_billing_drafts.billing_action_allowed(p_tenant,CASE WHEN action IN ('visa','cancel') THEN 'approve' ELSE 'edit' END) IS TRUE
      AND p6one_billing_drafts.billing_lifecycle_authority(p_tenant,p_id,v_snapshot,
        CASE WHEN action IN ('visa','cancel') THEN 'APPROVE' ELSE 'WRITE' END) IS TRUE))$new$),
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
    ELSE '{}'::jsonb END;$new$)
 ) changes(signature,prior,next_body)
 LOOP
   v_fn:=v_patch.signature::regprocedure;
   v_before:=coalesce(v_definitions->>v_fn::text,replace(pg_get_functiondef(v_fn),chr(13),''));
   v_from:=replace(v_patch.prior,chr(13),'');
   v_to:=replace(v_patch.next_body,chr(13),'');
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
COMMIT;
