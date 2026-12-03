-- Additive, read-only extension of admin-access-sources.sql.
-- Each response reports coverage for its own position in the current rule set.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

DO $preflight$
BEGIN
 IF to_regprocedure('public.p6_admin_access_sources(uuid,uuid[])') IS NULL
 OR to_regprocedure('p6one_admin_membership.require_authority(uuid)') IS NULL
 OR to_regprocedure('public.p6_admin_access_rule_page(uuid,uuid,integer,timestamptz,uuid)') IS NOT NULL
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'ADMIN_ACCESS_RULE_PAGE_PREREQUISITES'; END IF;
END
$preflight$;

-- Historical rules are included, so the existing active-only index cannot serve this order.
CREATE INDEX p6_admin_access_rule_page_idx ON public.canonical_access_grants
 (organization_id, user_id, created_at DESC, id DESC);

CREATE FUNCTION public.p6_admin_access_rule_page(
 p_tenant uuid, p_recipient uuid, p_limit integer DEFAULT 50,
 p_before_created_at timestamptz DEFAULT NULL, p_before_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path=pg_catalog SET row_security=off
AS $read$
DECLARE
 v_role text;
 v_payload jsonb;
BEGIN
 v_role := p6one_admin_membership.require_authority(p_tenant);
 IF v_role IS NULL OR v_role NOT IN ('tenant_owner','tenant_admin') THEN
   RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_recipient IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_before_created_at IS NULL) <> (p_before_id IS NULL) THEN
   RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';
 END IF;
 IF NOT EXISTS (
   SELECT FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=p_recipient
 ) THEN
   RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_before_id IS NOT NULL AND NOT EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=p_recipient
     AND g.id=p_before_id AND g.created_at=p_before_created_at
 ) THEN
   RAISE EXCEPTION 'INVALID_CURSOR' USING ERRCODE='22023';
 END IF;

 WITH inspected AS MATERIALIZED (
   (SELECT g AS grant_row, g.created_at, g.id
    FROM public.canonical_access_grants g
    WHERE p_before_id IS NULL AND g.organization_id=p_tenant AND g.user_id=p_recipient
    ORDER BY g.created_at DESC,g.id DESC LIMIT p_limit+1)
   UNION ALL
   (SELECT g AS grant_row, g.created_at, g.id
    FROM public.canonical_access_grants g
    WHERE p_before_id IS NOT NULL AND g.organization_id=p_tenant AND g.user_id=p_recipient
      AND (g.created_at,g.id)<(p_before_created_at,p_before_id)
    ORDER BY g.created_at DESC,g.id DESC LIMIT p_limit+1)
 ), page AS MATERIALIZED (
   SELECT i.id,(i.grant_row).organization_id,(i.grant_row).user_id,(i.grant_row).module_key,
     (i.grant_row).permission_key,(i.grant_row).scope_key,(i.grant_row).scope_id,(i.grant_row).effect,
     (i.grant_row).starts_at,(i.grant_row).ends_at,(i.grant_row).revoked_at,i.created_at
   FROM inspected i ORDER BY i.created_at DESC,i.id DESC LIMIT p_limit
 ), counts AS (
   SELECT (SELECT count(*) FROM page) AS returned, (SELECT count(*) FROM inspected)>p_limit AS has_more
 )
 SELECT jsonb_build_object(
   'organization_id',p_tenant,'recipient_id',p_recipient,
   'rules',coalesce((SELECT jsonb_agg(to_jsonb(g) ORDER BY g.created_at DESC,g.id DESC) FROM page g),'[]'::jsonb),
   'coverage',jsonb_build_object('from_start',p_before_id IS NULL,'has_more',c.has_more,'returned',c.returned),
   'next_cursor',CASE WHEN c.has_more THEN (
      SELECT jsonb_build_object('created_at',created_at,'id',id)
      FROM page ORDER BY created_at,id LIMIT 1
   ) ELSE NULL END
 ) INTO v_payload FROM counts c;
 RETURN v_payload;
END
$read$;
REVOKE ALL ON FUNCTION public.p6_admin_access_rule_page(uuid,uuid,integer,timestamptz,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_access_rule_page(uuid,uuid,integer,timestamptz,uuid)
 TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
