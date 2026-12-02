-- DEMO candidate only. Install after the exact register and the private Finance restitution veto.
-- The result carries no document data. Normal reading and formal document downloads keep their own gates.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION p6one_billing_drafts.check_ordinary_restitution(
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
     OR jsonb_typeof(e->'version') IS DISTINCT FROM 'number'
     OR (e->>'version') !~ '^[1-9][0-9]{0,9}$'
 ) OR (SELECT count(DISTINCT e->>'id') FROM jsonb_array_elements(p_expected) e)<>jsonb_array_length(p_expected) THEN
   RAISE EXCEPTION 'BILLING_RESTITUTION_INVALID_SELECTION' USING ERRCODE='22023';
 END IF;

 -- The canonical list rechecks live AAL2, tenant, author and document access.
 v_page:=p6one_billing_drafts.read_register(p_tenant,p_kind,p_after,25);
 SELECT coalesce(jsonb_agg(row_data),'[]'::jsonb) INTO v_matches
 FROM jsonb_array_elements(v_page->'rows') row_data
 WHERE EXISTS (SELECT FROM jsonb_array_elements(p_expected) e
   WHERE e->'id'=row_data->'id' AND e->'version'=row_data->'version');
 IF jsonb_array_length(v_matches)<>jsonb_array_length(p_expected) THEN
   RAISE EXCEPTION 'BILLING_RESTITUTION_SCOPE_CHANGED' USING ERRCODE='42501';
 END IF;

 SELECT jsonb_agg(jsonb_build_object('scope',scope,'id',id)) INTO v_objects FROM (
   SELECT 'document' scope, row_data->>'id' id FROM jsonb_array_elements(v_matches) row_data
   UNION SELECT 'client',row_data->>'clientId' FROM jsonb_array_elements(v_matches) row_data
   UNION SELECT 'project',row_data->>'projectId' FROM jsonb_array_elements(v_matches) row_data WHERE row_data ? 'projectId'
   UNION SELECT 'project',line->>'projectId' FROM jsonb_array_elements(v_matches) row_data
     CROSS JOIN LATERAL jsonb_array_elements(row_data->'lines') line WHERE line ? 'projectId'
   UNION SELECT 'contract',line->>'orderId' FROM jsonb_array_elements(v_matches) row_data
     CROSS JOIN LATERAL jsonb_array_elements(row_data->'lines') line WHERE line ? 'orderId'
 ) scope_items;
 RETURN p6one_finance_period.ordinary_restitution_veto(p_tenant,'finance.billing',v_objects) IS FALSE;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.check_ordinary_restitution(uuid,text,uuid,jsonb)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.check_ordinary_restitution(uuid,text,uuid,jsonb) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_ordinary_restitution(p_tenant uuid,p_kind text,p_after uuid,p_expected jsonb)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.check_ordinary_restitution(p_tenant,p_kind,p_after,p_expected)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_ordinary_restitution(uuid,text,uuid,jsonb)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_ordinary_restitution(uuid,text,uuid,jsonb) TO authenticated;
COMMIT;
