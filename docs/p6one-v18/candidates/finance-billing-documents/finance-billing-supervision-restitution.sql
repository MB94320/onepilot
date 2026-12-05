-- Adds only restitution of the five standard register columns for the live COPIL page.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regprocedure('p6one_billing_drafts.read_supervision_register(uuid,text,uuid,integer)') IS NULL
 OR to_regprocedure('p6one_finance_period.ordinary_restitution_veto(uuid,text,jsonb)') IS NULL
 OR to_regprocedure('public.p6one_billing_document_ordinary_restitution(uuid,text,uuid,jsonb)') IS NULL
 THEN RAISE EXCEPTION 'BILLING_SUPERVISION_RESTITUTION_PREREQUISITES'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_billing_drafts.check_supervision_restitution(
 p_tenant uuid,p_kind text,p_after uuid,p_expected jsonb
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $body$
DECLARE
 v_page jsonb;
 v_matches jsonb;
 v_objects jsonb;
BEGIN
 IF jsonb_typeof(p_expected) IS DISTINCT FROM 'array' OR octet_length(p_expected::text)>4096 THEN
  RAISE EXCEPTION 'BILLING_RESTITUTION_INVALID_SELECTION' USING ERRCODE='22023';
 END IF;
 IF jsonb_array_length(p_expected) NOT BETWEEN 1 AND 25 OR EXISTS (
  SELECT FROM jsonb_array_elements(p_expected) e
  WHERE jsonb_typeof(e) IS DISTINCT FROM 'object' OR NOT coalesce(pg_input_is_valid(e->>'id','uuid'),false)
   OR jsonb_typeof(e->'version') IS DISTINCT FROM 'number' OR (e->>'version') !~ '^[1-9][0-9]{0,9}$'
 ) OR (SELECT count(DISTINCT e->>'id') FROM jsonb_array_elements(p_expected) e)<>jsonb_array_length(p_expected) THEN
  RAISE EXCEPTION 'BILLING_RESTITUTION_INVALID_SELECTION' USING ERRCODE='22023';
 END IF;

 v_page:=p6one_billing_drafts.read_supervision_register(p_tenant,p_kind,p_after,25);
 SELECT coalesce(jsonb_agg(row_data),'[]'::jsonb) INTO v_matches
 FROM jsonb_array_elements(v_page->'rows') row_data
 WHERE EXISTS (SELECT FROM jsonb_array_elements(p_expected) e
  WHERE e->'id'=row_data->'id' AND e->'version'=row_data->'version');
 IF jsonb_array_length(v_matches)<>jsonb_array_length(p_expected) THEN
  RAISE EXCEPTION 'BILLING_RESTITUTION_SCOPE_CHANGED' USING ERRCODE='42501';
 END IF;

 -- Only immutable snapshots already authorized and rechecked above contribute
 -- object scopes, including project and contract vetoes on non-projected lines.
 WITH snapshots AS MATERIALIZED (
  SELECT receipt.draft_id,frozen.snapshot
  FROM jsonb_array_elements(v_matches) matched
  JOIN p6one_billing_drafts.issued_references receipt
   ON receipt.organization_id=p_tenant AND receipt.document_type=p_kind
   AND receipt.draft_id=(matched->>'id')::uuid AND receipt.draft_version=(matched->>'version')::integer
  JOIN p6one_billing_drafts.issued_snapshots frozen USING (organization_id,reference)
 )
 SELECT jsonb_agg(jsonb_build_object('scope',scope,'id',id)) INTO v_objects FROM (
  SELECT 'document' scope,draft_id::text id FROM snapshots
  UNION SELECT 'client',snapshot->>'clientId' FROM snapshots
  UNION SELECT 'project',snapshot->>'projectId' FROM snapshots WHERE snapshot->>'projectId' IS NOT NULL
  UNION SELECT 'project',line->>'projectId' FROM snapshots
   CROSS JOIN LATERAL jsonb_array_elements(snapshot->'lines') line WHERE line->>'projectId' IS NOT NULL
  UNION SELECT 'contract',line->>'orderId' FROM snapshots
   CROSS JOIN LATERAL jsonb_array_elements(snapshot->'lines') line WHERE line->>'orderId' IS NOT NULL
 ) objects;
 IF (SELECT count(*) FROM jsonb_array_elements(v_objects) item WHERE item->>'scope'='document')
  <>jsonb_array_length(v_matches) THEN
  RAISE EXCEPTION 'BILLING_RESTITUTION_SCOPE_CHANGED' USING ERRCODE='42501';
 END IF;
 RETURN p6one_finance_period.ordinary_restitution_veto(p_tenant,'finance.billing',v_objects) IS FALSE;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.check_supervision_restitution(uuid,text,uuid,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.check_supervision_restitution(uuid,text,uuid,jsonb) TO authenticated;

-- The four-argument authored contract stays unchanged for old clients.
CREATE FUNCTION public.p6one_billing_document_ordinary_restitution(
 p_tenant uuid,p_kind text,p_after uuid,p_expected jsonb,p_view text
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $body$
BEGIN
 IF p_view IS DISTINCT FROM 'supervision' THEN
  RAISE EXCEPTION 'BILLING_RESTITUTION_INVALID_VIEW' USING ERRCODE='22023';
 END IF;
 RETURN p6one_billing_drafts.check_supervision_restitution(p_tenant,p_kind,p_after,p_expected);
END
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_ordinary_restitution(uuid,text,uuid,jsonb,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_ordinary_restitution(uuid,text,uuid,jsonb,text) TO authenticated;
COMMIT;
