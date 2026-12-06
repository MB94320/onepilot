-- Restore associated published order numbers on author pages using the existing Commerce boundary.
BEGIN;
DO $patch$
DECLARE
 v_target regprocedure;
 v_definition text;
BEGIN
 v_target:=to_regprocedure('p6one_billing_drafts.read_order_source(uuid,uuid,text,uuid)');
 IF v_target IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=v_target AND md5(prosrc)='a9072618f5aca25e75db95130827699a')
 THEN RAISE EXCEPTION 'BILLING_REGISTER_ORDER_REFERENCE_DEPENDENCY_CHANGED'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 v_definition:=replace(v_definition,$old$ RETURN jsonb_build_object('order',jsonb_build_object('id',p_order,'organization_id',p_tenant,'third_party_id',p_client),$old$,$new$ RETURN jsonb_build_object('order',jsonb_build_object('id',p_order,'organization_id',p_tenant,'third_party_id',p_client,
  'reference',v_selected->'reference'),$new$);
 EXECUTE v_definition;
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=v_target AND md5(prosrc)='0af0abfcf73c7d3a2f00a3062f8b507f')
 THEN RAISE EXCEPTION 'BILLING_REGISTER_ORDER_REFERENCE_PATCH_INVALID'; END IF;

 v_target:=to_regprocedure('p6one_billing_drafts.read_register(uuid,text,uuid,integer)');
 IF v_target IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=v_target AND md5(prosrc)='0a8939f134578dea1a60a5d3ff3db433')
 THEN RAISE EXCEPTION 'BILLING_REGISTER_ORDER_REFERENCE_DEPENDENCY_CHANGED'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 v_definition:=replace(v_definition,$old$ v_total_cents text;$old$,$new$ v_total_cents text;
 v_order_id uuid;
 v_order_reference text;
 v_order_references text[];$new$);
 v_definition:=replace(v_definition,$old$   SELECT sum((line->>'totalCents')::numeric)::text INTO v_total_cents$old$,$new$   v_order_references:=ARRAY[]::text[];
   FOR v_order_id IN
     SELECT DISTINCT (line->>'orderId')::uuid
     FROM jsonb_array_elements(v_draft->'lines') line
     WHERE line->>'orderId' IS NOT NULL
   LOOP
     BEGIN
       v_order_reference:=p6one_billing_drafts.read_order_source(
         p_tenant,(v_draft->>'clientId')::uuid,v_draft->>'currency',v_order_id
       )#>>'{order,reference}';
       IF nullif(btrim(v_order_reference),'') IS NOT NULL THEN
         v_order_references:=array_append(v_order_references,v_order_reference);
       END IF;
     EXCEPTION WHEN insufficient_privilege OR no_data_found THEN NULL;
     END;
   END LOOP;

   SELECT sum((line->>'totalCents')::numeric)::text INTO v_total_cents$new$);
 v_definition:=replace(v_definition,$old$     'relatedDeliveryReferences',v_bl_references,$old$,$new$     'relatedDeliveryReferences',v_bl_references,
     'relatedOrderReferences',(SELECT jsonb_agg(DISTINCT reference ORDER BY reference) FROM unnest(v_order_references) AS item(reference)),$new$);
 EXECUTE v_definition;
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=v_target AND md5(prosrc)='a77239cc9c4851cffaa1687738e3c91b')
 THEN RAISE EXCEPTION 'BILLING_REGISTER_ORDER_REFERENCE_PATCH_INVALID'; END IF;
END
$patch$;
COMMIT;
