-- Bounded, canonical published order source for the billing draft editor.
BEGIN;
DO $precondition$
BEGIN
 IF to_regprocedure('p6one_delivery.guard(uuid,text,text,text,uuid)') IS NULL
  OR to_regprocedure('p6one_billing_drafts.billing_action_allowed(uuid,text)') IS NULL
  OR to_regprocedure('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)') IS NULL
  OR to_regprocedure('public.p6_commerce_party_visible(uuid,uuid,text[])') IS NULL
  OR to_regclass('p6one_delivery.order_versions') IS NULL
  OR to_regclass('p6one_delivery.costing_versions') IS NULL
 THEN RAISE EXCEPTION 'BILLING_ORDER_SOURCE_DEPENDENCY_MISSING'; END IF;
END
$precondition$;

CREATE FUNCTION p6one_billing_drafts.read_order_source(p_tenant uuid,p_client uuid,p_currency text,p_order uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_actor uuid:=auth.uid();
 v_rows jsonb;
 v_selected jsonb;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_client IS NULL OR p_currency IS NULL OR p_currency !~ '^[A-Z]{3}$'
 THEN RAISE EXCEPTION 'BILLING_ORDER_SOURCE_INVALID' USING ERRCODE='22023'; END IF;
 IF v_actor IS NULL OR p_tenant IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
  OR public.is_organization_member(p_tenant) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'finance','READ','tenant',NULL) IS NOT TRUE
  OR p6one_billing_drafts.billing_action_allowed(p_tenant,'read_draft') IS NOT TRUE
  OR p6one_admin_access_delegation.business_object_veto(p_tenant,'published_sales_order',v_actor) IS NOT FALSE
  OR NOT EXISTS (SELECT FROM public.external_organizations c WHERE c.organization_id=p_tenant AND c.id=p_client
    AND c.status='ACTIVE' AND 'client'=ANY(c.roles) AND public.p6_commerce_party_visible(c.organization_id,c.id,c.roles))
 THEN RAISE EXCEPTION 'BILLING_ORDER_SOURCE_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_delivery.guard(p_tenant,'commerce','READ');

 SELECT coalesce(jsonb_agg(to_jsonb(choice) ORDER BY choice.reference,choice.id),'[]'::jsonb) INTO v_rows
 FROM (
  SELECT o.id,o.reference,o.title,v.id AS "versionId",p.id AS "projectId",
    CASE WHEN p_order IS NOT NULL THEN v.lines END AS lines
  FROM public.commercial_documents o
  JOIN LATERAL (SELECT version.id,version.published_at,costing.currency,version.lines
    FROM p6one_delivery.order_versions version
    JOIN p6one_delivery.costing_versions costing ON costing.organization_id=version.organization_id
      AND costing.id=version.costing_version_id
    WHERE version.organization_id=o.organization_id AND version.order_id=o.id AND version.status='PUBLISHED'
    ORDER BY version.version DESC LIMIT 1) v ON v.published_at IS NOT NULL AND v.currency=p_currency
  -- Follow the recorded order version, as the canonical line-project save does.
  LEFT JOIN public.project_projects p ON p.organization_id=o.organization_id AND p.archived_at IS NULL
    AND EXISTS (SELECT FROM p6one_delivery.order_versions linked
      WHERE linked.organization_id=o.organization_id AND linked.order_id=o.id
        AND linked.id::text=p.source_snapshot->>'order_version_id')
  WHERE o.organization_id=p_tenant AND o.third_party_id=p_client AND o.document_type='order'
    AND o.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED','CANCELLED') AND (p_order IS NULL OR o.id=p_order)
    AND public.p6one_authorize(p_tenant,'commerce','READ','contract',o.id) IS TRUE
    AND NOT EXISTS (SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_tenant AND g.user_id=v_actor
      AND g.module_key='commerce' AND g.permission_key='READ' AND g.effect='deny' AND g.revoked_at IS NULL
      AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
      AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
       OR (g.scope_key='contract' AND (g.scope_id IS NULL OR g.scope_id=o.id))))
    AND (p.id IS NULL OR (p.currency=p_currency AND p.source_snapshot->>'third_party_id'=p_client::text
      AND p.source_snapshot->>'order_version_id'=v.id::text
      AND public.p6one_authorize(p_tenant,'projects','READ','project',p.id) IS TRUE))
  ORDER BY o.reference,o.id LIMIT 1001
 ) choice;
 IF p_order IS NULL THEN
  IF jsonb_array_length(v_rows)>1000 THEN RAISE EXCEPTION 'BILLING_ORDER_SOURCE_LIMIT' USING ERRCODE='54000'; END IF;
  RETURN jsonb_build_object('organizationId',p_tenant,'clientId',p_client,'currency',p_currency,
    'orders',(SELECT coalesce(jsonb_agg(item - 'lines' ORDER BY ord),'[]'::jsonb) FROM jsonb_array_elements(v_rows) WITH ORDINALITY AS source(item,ord)));
 END IF;
 IF jsonb_array_length(v_rows)<>1 THEN RAISE EXCEPTION 'BILLING_ORDER_SOURCE_DENIED' USING ERRCODE='42501'; END IF;
 v_selected:=v_rows->0;
 IF jsonb_typeof(v_selected->'lines') IS DISTINCT FROM 'array' OR jsonb_array_length(v_selected->'lines') NOT BETWEEN 1 AND 200
 THEN RAISE EXCEPTION 'BILLING_ORDER_SOURCE_INVALID' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('order',jsonb_build_object('id',p_order,'organization_id',p_tenant,'third_party_id',p_client),
  'versionsTotal',1,'versions',jsonb_build_array(jsonb_build_object('id',v_selected->'versionId','order_id',p_order,
    'status','PUBLISHED','totals',jsonb_build_object('currency',p_currency),'lines',(
      SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',item->'id','lot',item->'lot',
       'designation',item->'designation','unitPrice',item->'unitPrice','unit',item->'unit','status',item->'status')) ORDER BY ord),'[]'::jsonb)
      FROM jsonb_array_elements(v_selected->'lines') WITH ORDINALITY AS source(item,ord)
      WHERE coalesce(item->>'status','PENDING')<>'CANCELLED'))),
  'handover',CASE WHEN v_selected->>'projectId' IS NOT NULL
      THEN jsonb_build_object('projectId',v_selected->'projectId','versionId',v_selected->'versionId') END);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.read_order_source(uuid,uuid,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.read_order_source(uuid,uuid,text,uuid) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_order_source(p_tenant uuid,p_client uuid,p_currency text,p_order uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.read_order_source(p_tenant,p_client,p_currency,p_order)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_order_source(uuid,uuid,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_order_source(uuid,uuid,text,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
