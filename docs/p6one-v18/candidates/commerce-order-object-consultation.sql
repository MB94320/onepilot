-- Consultation of a canonical order through its existing contract object authority.
-- The original three-argument order detail and all mutations remain untouched.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF EXISTS (
   SELECT FROM (VALUES
     ('public.p6_order_detail(uuid,uuid,integer)','4cb96b84288e8845664642f30e29c669'),
     ('p6one_delivery.order_detail(uuid,uuid,integer)','71be7a3895a910658c960af0662aa34f')
   ) AS expected(signature,body_hash)
   LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
   WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) OR NOT EXISTS (SELECT FROM public.canonical_scope_registry WHERE scope_key='contract' AND resource_bound)
   OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
   OR to_regprocedure('p6one_admin_invite_claim.module_excluded(uuid,uuid,text)') IS NULL
   OR to_regprocedure('p6one_commercial.feature_entitled(uuid,text)') IS NULL
   OR (SELECT count(*) FROM pg_class WHERE oid IN (
      to_regclass('public.commercial_documents'),to_regclass('p6one_delivery.order_versions')
    ) AND relrowsecurity)<>2
 THEN RAISE EXCEPTION 'ADM_ORDER_CONSULTATION_BASELINE_DRIFT'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_delivery.order_consultation(p_tenant uuid,p_order uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $consult$
DECLARE
 v_actor uuid:=auth.uid();
 v_employee uuid;
 v_now timestamptz:=statement_timestamp();
 v_publication record;
 v_lines jsonb:='[]'::jsonb;
BEGIN
 IF p_tenant IS NULL OR p_order IS NULL OR v_actor IS NULL
  OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  OR p6one_session_read.require_active(true) IS NULL
  OR NOT EXISTS (
    SELECT FROM public.organization_members m
    WHERE m.organization_id=p_tenant AND m.user_id=v_actor AND m.status='active'
      AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
      AND m.suspended_at IS NULL AND m.revoked_at IS NULL
  )
  OR p6one_admin_invite_claim.module_excluded(p_tenant,v_actor,'commerce')
  OR p6one_commercial.feature_entitled(p_tenant,'module.commerce') IS NOT TRUE
 THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;

 -- Independently resolve the exact object through its canonical type and tenant.
 IF NOT EXISTS (
   SELECT FROM public.commercial_documents d
   WHERE d.organization_id=p_tenant AND d.id=p_order AND d.document_type='order'
     AND d.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED')
 ) OR public.p6one_authorize(p_tenant,'commerce','READ','contract',p_order) IS NOT TRUE
 THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;

 v_employee:=public.current_hr_employee_id(p_tenant);
 IF EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='commerce'
     AND g.permission_key='READ' AND g.effect='deny' AND g.revoked_at IS NULL
     AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
     AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
       OR (g.scope_key='contract' AND (g.scope_id IS NULL OR g.scope_id=p_order)))
 ) OR EXISTS (
   SELECT FROM public.platform_access_grants g
   CROSS JOIN LATERAL (
     -- An explicit view action denies regardless of level. Without action
     -- keys, use the Commandes matrix level, then the legacy access level.
     SELECT bool_or(lower(btrim(level)) IN ('view','edit','admin')) AS denies_view
     FROM jsonb_each(CASE WHEN jsonb_typeof(g.permission_matrix)='object'
       THEN g.permission_matrix ELSE '{}'::jsonb END) AS entry(key,value)
     CROSS JOIN LATERAL (VALUES (CASE
       WHEN jsonb_typeof(entry.value)='string' THEN entry.value #>> '{}'
       WHEN jsonb_typeof(entry.value->'level')='string' THEN entry.value->>'level'
     END)) AS matrix(level)
     WHERE lower(btrim(entry.key))='commandes'
   ) matrix_veto
   WHERE g.organization_id=p_tenant
     AND (g.user_id=v_actor OR g.employee_id=v_employee)
     AND lower(btrim(g.module_key))='commerce' AND lower(btrim(g.effect))='deny'
     AND lower(btrim(coalesce(nullif(g.status,''),'active'))) IN ('active','actif','enabled')
     AND g.suspended_at IS NULL AND g.archived_at IS NULL
     AND (g.starts_at IS NULL OR g.starts_at<=v_now) AND (g.ends_at IS NULL OR g.ends_at>v_now)
     AND (coalesce(cardinality(g.submodule_keys),0)=0 OR EXISTS (
       SELECT FROM unnest(g.submodule_keys) k WHERE lower(btrim(k))='commandes'))
     AND (EXISTS (SELECT FROM unnest(g.action_keys) k WHERE lower(btrim(k)) IN ('view','read'))
       OR (coalesce(cardinality(g.action_keys),0)=0 AND coalesce(matrix_veto.denies_view,
         lower(btrim(g.access_level)) IN ('view','edit','admin'),false)))
 ) THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;

 SELECT v.version,v.published_at,v.totals->>'currency' AS currency,v.lines INTO v_publication
 FROM p6one_delivery.order_versions v
 WHERE v.organization_id=p_tenant AND v.order_id=p_order AND v.status='PUBLISHED'
 ORDER BY v.version DESC LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(v_publication.lines) IS DISTINCT FROM 'array'
     OR jsonb_array_length(v_publication.lines) NOT BETWEEN 1 AND 200
   THEN RAISE EXCEPTION 'ORDER_CONSULTATION_UNAVAILABLE' USING ERRCODE='22023'; END IF;
   SELECT jsonb_agg(jsonb_build_object(
     'id',line->>'id','lot',line->>'lot','designation',line->>'designation',
     'quantity',line->>'quantity','unitPrice',line->>'unitPrice',
     'dueDate',nullif(line->>'dueDate',''),'status',coalesce(line->>'status','PENDING')
   ) ORDER BY ordinal) INTO v_lines
   FROM jsonb_array_elements(v_publication.lines) WITH ORDINALITY AS item(line,ordinal);

 RETURN jsonb_build_object('organizationId',p_tenant,'orderId',p_order,
   'publication',jsonb_build_object(
      'version',v_publication.version,'publishedAt',v_publication.published_at,'currency',v_publication.currency
    ),'lines',v_lines);
END
$consult$;

CREATE FUNCTION public.p6_order_detail(p_tenant uuid,p_order uuid,p_offset integer,p_projection text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $rpc$
BEGIN
 IF p_projection IS DISTINCT FROM 'consultation' OR p_offset IS DISTINCT FROM 0
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 RETURN p6one_delivery.order_consultation(p_tenant,p_order);
END
$rpc$;
REVOKE ALL ON FUNCTION p6one_delivery.order_consultation(uuid,uuid),
 public.p6_order_detail(uuid,uuid,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_delivery.order_consultation(uuid,uuid),
 public.p6_order_detail(uuid,uuid,integer,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
