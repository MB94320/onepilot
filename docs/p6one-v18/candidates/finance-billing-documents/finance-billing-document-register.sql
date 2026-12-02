-- Local read-only candidate for BL/BdF register pages. Requires the active
-- line-projects/issuance schema. Calls the current public exact access routes
-- so future object restrictions on those routes also govern the list.
BEGIN;

CREATE INDEX p6one_billing_drafts_register_seek
 ON public.finance_billing_document_drafts (organization_id,created_by,kind,created_at DESC,id DESC);

CREATE FUNCTION p6one_billing_drafts.read_register(
 p_tenant uuid,p_kind text,p_after uuid,p_limit integer
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_actor uuid;
 v_draft jsonb;
 v_issue jsonb;
 v_issue_route regprocedure;
 v_anchor timestamptz;
 v_row record;
 v_rows jsonb:='[]'::jsonb;
 v_total_cents text;
 v_after uuid;
 v_scanned integer:=0;
 v_has_more boolean:=false;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 v_actor:=auth.uid();
 IF v_actor IS NULL OR p_tenant IS NULL OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR NOT has_function_privilege('authenticated','public.p6one_billing_document_draft_get(uuid,uuid)','EXECUTE') THEN
   RAISE EXCEPTION 'BILLING_REGISTER_READ_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('bl','bdf') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN
   RAISE EXCEPTION 'BILLING_REGISTER_INVALID_REQUEST' USING ERRCODE='22023';
 END IF;

 -- Even the empty register requires the current canonical draft-read gate.
 -- A known absent ID gives no_data_found after that gate has run.
 BEGIN
   PERFORM public.p6one_billing_document_draft_get(p_tenant,'00000000-0000-0000-0000-000000000000');
 EXCEPTION WHEN no_data_found THEN NULL;
 END;
 IF p_after IS NOT NULL THEN
   BEGIN
     v_draft:=public.p6one_billing_document_draft_get(p_tenant,p_after);
   EXCEPTION WHEN no_data_found OR insufficient_privilege THEN
     RAISE EXCEPTION 'BILLING_REGISTER_INVALID_CURSOR' USING ERRCODE='22023';
   END;
   SELECT created_at INTO v_anchor FROM public.finance_billing_document_drafts
    WHERE organization_id=p_tenant AND id=p_after AND created_by=v_actor AND kind=p_kind;
   IF NOT FOUND OR v_draft->>'kind' IS DISTINCT FROM p_kind THEN
     RAISE EXCEPTION 'BILLING_REGISTER_INVALID_CURSOR' USING ERRCODE='22023';
   END IF;
 END IF;

 v_issue_route:=CASE p_kind
    WHEN 'bl' THEN to_regprocedure('public.p6one_billing_document_bl_issue_state(uuid,uuid)')
    ELSE to_regprocedure('public.p6one_billing_document_bdf_issue_state(uuid,uuid)')
 END;
 FOR v_row IN
   SELECT d.id,d.created_at FROM public.finance_billing_document_drafts d
    WHERE d.organization_id=p_tenant AND d.created_by=v_actor AND d.kind=p_kind
      AND (p_after IS NULL OR (d.created_at,d.id)<(v_anchor,p_after))
    ORDER BY d.created_at DESC,d.id DESC LIMIT 251
 LOOP
   v_scanned:=v_scanned+1;
   IF v_scanned>250 THEN
     -- Do not return an inaccessible row's cursor or a partial final page.
     RAISE EXCEPTION 'BILLING_REGISTER_SCAN_LIMIT' USING ERRCODE='54000';
   END IF;
   BEGIN
     v_draft:=public.p6one_billing_document_draft_get(p_tenant,v_row.id);
   EXCEPTION WHEN no_data_found OR insufficient_privilege THEN CONTINUE;
   END;
   IF jsonb_array_length(v_rows)=p_limit THEN
     v_has_more:=true;
     EXIT;
   END IF;

   v_issue:=NULL;
   IF v_issue_route IS NOT NULL
      AND has_function_privilege('authenticated',v_issue_route,'EXECUTE') THEN
     BEGIN
       IF p_kind='bl' THEN
         v_issue:=public.p6one_billing_document_bl_issue_state(p_tenant,v_row.id);
       ELSE
         -- The BdF state route may legitimately be absent until its own lot.
         EXECUTE 'SELECT public.p6one_billing_document_bdf_issue_state($1,$2)'
           INTO v_issue USING p_tenant,v_row.id;
       END IF;
     EXCEPTION WHEN no_data_found OR insufficient_privilege THEN v_issue:=NULL;
     END;
   END IF;

   SELECT sum((line->>'totalCents')::numeric)::text INTO v_total_cents
   FROM jsonb_array_elements(v_draft->'lines') line;
   v_rows:=v_rows||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
     'id',v_draft->'id','kind',v_draft->'kind','version',v_draft->'version','clientId',v_draft->'clientId',
     'projectId',v_draft->'projectId','currency',v_draft->'currency',
     'createdAt',v_row.created_at,'periodStart',v_draft->'periodStart','periodEnd',v_draft->'periodEnd',
     'observations',v_draft->'observations','totalCents',v_total_cents,
     'status',CASE WHEN v_issue->>'reference' IS NOT NULL THEN 'issued'
       WHEN v_issue IS NULL THEN 'unavailable' ELSE 'draft' END,
     'reference',v_issue->'reference','issuedAt',v_issue->'issuedAt',
     'lines',(SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
       'lineNumber',line->'lineNumber','projectId',line->'projectId','orderId',line->'orderId',
       'lotLabel',line->'lotLabel','totalCents',line->>'totalCents'
     )) ORDER BY (line->>'lineNumber')::integer),'[]'::jsonb) FROM jsonb_array_elements(v_draft->'lines') line)
   )));
   v_after:=v_row.id;
 END LOOP;
 RETURN jsonb_build_object('rows',v_rows,'nextCursor',CASE WHEN v_has_more THEN v_after END);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.read_register(uuid,text,uuid,integer)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.read_register(uuid,text,uuid,integer) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_register(
 p_tenant uuid,p_kind text,p_after uuid DEFAULT NULL,p_limit integer DEFAULT 25
)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.read_register(p_tenant,p_kind,p_after,p_limit)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_register(uuid,text,uuid,integer)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_register(uuid,text,uuid,integer) TO authenticated;
COMMIT;
