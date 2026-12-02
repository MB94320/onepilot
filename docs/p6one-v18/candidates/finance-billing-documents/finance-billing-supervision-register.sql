-- Local candidate. Requires the canonical frozen billing receipts and
-- finance-billing-object-scope.sql. Exposes a distinct, read-only register.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regclass('p6one_billing_drafts.issued_references') IS NULL
   OR to_regclass('p6one_billing_drafts.issued_snapshots') IS NULL
   OR to_regprocedure('p6one_billing_drafts.finance_billing_objects_allowed(uuid,text,uuid,uuid[],uuid[])') IS NULL
   OR to_regprocedure('p6one_finance_period.scope_allowed(uuid,text,text)') IS NULL
 THEN RAISE EXCEPTION 'BILLING_SUPERVISION_PREREQUISITES'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_billing_drafts.supervision_document_allowed(p_tenant uuid,p_id uuid,p_snapshot jsonb)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT public.p6one_authorize(p_tenant,'finance','READ','document',p_id) IS TRUE
   AND EXISTS (
     SELECT FROM public.canonical_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id=auth.uid() AND g.module_key='finance'
       AND g.permission_key='READ' AND g.scope_key='document' AND g.scope_id=p_id AND g.effect='allow'
       AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
       AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
   )
   AND p6one_billing_drafts.finance_billing_objects_allowed(
     p_tenant,'READ',(p_snapshot->>'clientId')::uuid,
     ARRAY(SELECT DISTINCT x.id::uuid FROM (
       SELECT p_snapshot->>'projectId' AS id
       UNION SELECT line->>'projectId' FROM jsonb_array_elements(p_snapshot->'lines') line
     ) x WHERE x.id IS NOT NULL),
     ARRAY(SELECT DISTINCT (line->>'orderId')::uuid
       FROM jsonb_array_elements(p_snapshot->'lines') line WHERE line->>'orderId' IS NOT NULL))
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.supervision_document_allowed(uuid,uuid,jsonb)
 FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_billing_drafts.read_supervision_register(
 p_tenant uuid,p_kind text,p_after uuid,p_limit integer
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_actor uuid:=auth.uid();
 v_temporary boolean;
 v_anchor timestamptz;
 v_row record;
 v_rows jsonb:='[]';
 v_after uuid;
 v_more boolean:=false;
 v_scanned integer:=0;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF v_actor IS NULL OR p_tenant IS NULL OR public.is_platform_superadmin() IS NOT FALSE
    OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.billing','view') IS NOT TRUE
 THEN RAISE EXCEPTION 'BILLING_SUPERVISION_DENIED' USING ERRCODE='42501'; END IF;
 IF to_regprocedure('p6one_billing_drafts.billing_temporary_grant_active(uuid)') IS NOT NULL THEN
   EXECUTE 'SELECT p6one_billing_drafts.billing_temporary_grant_active($1)' INTO v_temporary USING p_tenant;
   IF v_temporary IS DISTINCT FROM false THEN
     RAISE EXCEPTION 'BILLING_SUPERVISION_DENIED' USING ERRCODE='42501';
   END IF;
 END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('bl','bdf') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 25 THEN
   RAISE EXCEPTION 'BILLING_SUPERVISION_INVALID_REQUEST' USING ERRCODE='22023';
 END IF;

 IF p_after IS NOT NULL THEN
   SELECT receipt.issued_at INTO v_anchor
   FROM p6one_billing_drafts.issued_references receipt
   JOIN p6one_billing_drafts.issued_snapshots frozen USING (organization_id,reference)
   WHERE receipt.organization_id=p_tenant AND receipt.document_type=p_kind AND receipt.draft_id=p_after
     AND p6one_billing_drafts.supervision_document_allowed(p_tenant,receipt.draft_id,frozen.snapshot);
   IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_SUPERVISION_INVALID_CURSOR' USING ERRCODE='22023'; END IF;
 END IF;

 FOR v_row IN
   WITH eligible AS MATERIALIZED (
     SELECT DISTINCT g.scope_id FROM public.canonical_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='finance'
       AND g.permission_key='READ' AND g.scope_key='document' AND g.scope_id IS NOT NULL AND g.effect='allow'
       AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
       AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
   )
   SELECT receipt.draft_id,receipt.reference,receipt.issued_at,receipt.draft_version,frozen.snapshot
   FROM eligible
   JOIN p6one_billing_drafts.issued_references receipt ON receipt.organization_id=p_tenant AND receipt.draft_id=eligible.scope_id
   JOIN p6one_billing_drafts.issued_snapshots frozen USING (organization_id,reference)
   WHERE receipt.document_type=p_kind
     AND (p_after IS NULL OR (receipt.issued_at,receipt.draft_id)<(v_anchor,p_after))
   ORDER BY receipt.issued_at DESC,receipt.draft_id DESC LIMIT 251
 LOOP
   v_scanned:=v_scanned+1;
   IF v_scanned>250 THEN RAISE EXCEPTION 'BILLING_SUPERVISION_SCAN_LIMIT' USING ERRCODE='54000'; END IF;
   IF p6one_billing_drafts.supervision_document_allowed(p_tenant,v_row.draft_id,v_row.snapshot) IS NOT TRUE
   THEN CONTINUE; END IF;
   IF jsonb_array_length(v_rows)=p_limit THEN
     v_more:=true;
     EXIT;
   END IF;

   -- Deliberate summary only. The existing editor, source proofs and formal PDF
   -- remain governed by their own exact read/export and author checks.
   v_rows:=v_rows||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
     'id',v_row.draft_id,'version',v_row.draft_version,'kind',p_kind,'status','issued',
     'reference',v_row.reference,'issuedAt',v_row.issued_at,
     'clientId',v_row.snapshot->'clientId','projectId',v_row.snapshot->'projectId','currency',v_row.snapshot->'currency',
     'periodStart',v_row.snapshot->'periodStart','periodEnd',v_row.snapshot->'periodEnd',
     'totalCents',(SELECT sum((line->>'totalCents')::numeric)::text FROM jsonb_array_elements(v_row.snapshot->'lines') line)
   )));
   v_after:=v_row.draft_id;
 END LOOP;
 RETURN jsonb_build_object('rows',v_rows,'nextCursor',CASE WHEN v_more THEN v_after END);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.read_supervision_register(uuid,text,uuid,integer)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.read_supervision_register(uuid,text,uuid,integer) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_supervision_register(
 p_tenant uuid,p_kind text,p_after uuid DEFAULT NULL,p_limit integer DEFAULT 25
)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.read_supervision_register(p_tenant,p_kind,p_after,p_limit)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_supervision_register(uuid,text,uuid,integer)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_supervision_register(uuid,text,uuid,integer) TO authenticated;
COMMIT;
