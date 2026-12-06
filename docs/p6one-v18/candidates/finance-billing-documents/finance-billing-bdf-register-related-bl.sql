-- Project only authorized BL references linked by immutable BdF allocations.
BEGIN;
DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_billing_drafts.read_register(uuid,text,uuid,integer)');
 v_definition text;
 v_patch record;
BEGIN
 IF to_regclass('p6one_billing_drafts.bdf_line_allocations') IS NULL
    OR to_regprocedure('p6one_billing_drafts.read_accepted_bl_source(uuid,text,boolean)') IS NULL
 THEN RAISE EXCEPTION 'BDF_RELATED_BL_SOURCE_MISSING'; END IF;
 IF v_target IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=v_target AND md5(prosrc)='d0086fd17418f3152f34f8d5e7d480bd')
 THEN RAISE EXCEPTION 'BDF_RELATED_BL_REGISTER_CHANGED'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 FOR v_patch IN SELECT * FROM (VALUES
  (1,$old$ v_total_cents text;$old$,$new$ v_total_cents text;
 v_bl_reference text;
 v_bl_references jsonb;$new$),
  (2,$old$   SELECT sum((line->>'totalCents')::numeric)::text INTO v_total_cents$old$,$new$   v_bl_references:=NULL;
   IF p_kind='bdf' AND v_issue->>'reference' IS NOT NULL THEN
     v_bl_references:='[]'::jsonb;
     FOR v_bl_reference IN
       SELECT DISTINCT a.bl_reference
       FROM p6one_billing_drafts.bdf_line_allocations a
       WHERE a.organization_id=p_tenant AND a.bdf_reference=v_issue->>'reference'
       ORDER BY a.bl_reference
     LOOP
       BEGIN
         PERFORM p6one_billing_drafts.read_accepted_bl_source(p_tenant,v_bl_reference,false);
         v_bl_references:=v_bl_references||jsonb_build_array(v_bl_reference);
       EXCEPTION WHEN insufficient_privilege OR no_data_found THEN NULL;
       END;
     END LOOP;
     v_bl_references:=NULLIF(v_bl_references,'[]'::jsonb);
   END IF;

   SELECT sum((line->>'totalCents')::numeric)::text INTO v_total_cents$new$),
  (3,$old$     'reference',v_issue->'reference','issuedAt',v_issue->'issuedAt',$old$,$new$     'reference',v_issue->'reference','issuedAt',v_issue->'issuedAt',
     'relatedDeliveryReferences',v_bl_references,$new$)
 ) AS patch(step,before_text,after_text) ORDER BY step ASC
 LOOP
  IF strpos(v_definition,v_patch.before_text)=0 THEN RAISE EXCEPTION 'BDF_RELATED_BL_REGISTER_CHANGED'; END IF;
  v_definition:=replace(v_definition,v_patch.before_text,v_patch.after_text);
 END LOOP;
 EXECUTE v_definition;
 END
$patch$;
COMMIT;
