-- Local candidate, after hr-audit-organization-draft.sql.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout = '5s';

CREATE FUNCTION public.p6one_hr_audit_list(p_tenant uuid, p_search text, p_page integer)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $function$
DECLARE
  search_text text := lower(btrim(coalesce(p_search,'')));
  page_size constant integer := 10;
  result jsonb;
BEGIN
  PERFORM p6one_delivery.require_hr_audit_access(p_tenant, false);
  IF p_page IS NULL OR p_page NOT BETWEEN 0 AND 100000 OR length(search_text) > 120 THEN
    RAISE EXCEPTION 'HR_AUDIT_INVALID_LIST_FILTER' USING ERRCODE = '22023';
  END IF;

  WITH visible AS MATERIALIZED (
    SELECT a.id, a.audit_number, a.audit_title, a.audit_date, a.workflow_stage
    FROM public.project_audits a
    WHERE a.organization_id = p_tenant AND a.project_id IS NULL
      AND a.template_id = 'P6ONE_HR_AUDIT' AND a.archived_at IS NULL
      AND (
        search_text = ''
        OR strpos(lower(a.audit_number), search_text) > 0
        OR strpos(lower(a.audit_title), search_text) > 0
      )
  ), totals AS (
    SELECT count(*) total,
      count(*) FILTER (WHERE workflow_stage = 'planned') planned,
      count(*) FILTER (WHERE workflow_stage NOT IN ('planned','validated','closed')) in_progress,
      count(*) FILTER (WHERE workflow_stage IN ('validated','closed')) validated
    FROM visible
  ), actual_page AS (
    SELECT least(p_page::bigint, greatest(0, (total - 1) / page_size)) value FROM totals
  ), batch AS (
    SELECT * FROM visible
    ORDER BY audit_date DESC, id DESC
    OFFSET ((SELECT value FROM actual_page) * page_size) LIMIT page_size
  )
  SELECT jsonb_build_object(
    'rows', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'number', audit_number, 'title', audit_title, 'date', audit_date, 'stage', workflow_stage
      ) ORDER BY audit_date DESC, id DESC) FROM batch
    ),'[]'::jsonb),
    'total', total, 'planned', planned, 'inProgress', in_progress, 'validated', validated,
    'page', actual_page.value, 'pageSize', page_size,
    'canCreate', public.p6one_authorize(p_tenant,'quality','WRITE','tenant',NULL) IS TRUE
      AND has_function_privilege('authenticated','public.p6one_hr_audit_create(uuid,uuid,text,date,text)','execute')
  ) INTO result
  FROM totals CROSS JOIN actual_page;
  RETURN result;
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_list(uuid,text,integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_list(uuid,text,integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
