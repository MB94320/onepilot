-- Additive assignment of an existing HR corrective action through the ordinary QMS register.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout = '5s';

DO $preflight$
BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM pg_catalog.pg_class WHERE oid='public.project_staffing_employee_overview'::regclass
    AND 'security_invoker=true'=ANY(reloptions)
 ) OR NOT EXISTS (
   SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.project_actions'::regclass
    AND polname='project_actions_hr_audit_update' AND NOT polpermissive
 ) THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_OWNER_QMS_PRECONDITION';
 END IF;
 PERFORM 'public.p6one_hr_audit_action_access(uuid,boolean)'::regprocedure;
 PERFORM 'public.p6one_hr_audit_action_source_allowed(uuid,uuid,uuid,boolean)'::regprocedure;
END
$preflight$;

CREATE FUNCTION public.p6one_hr_audit_action_owner_choices(
 p_tenant uuid,p_audit uuid,p_action uuid,p_search text
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog
AS $function$
DECLARE
 action_row public.project_actions;
 search_value text := lower(btrim(coalesce(p_search,'')));
 available jsonb := '[]'::jsonb;
BEGIN
 IF public.p6one_hr_audit_action_access(p_tenant,true) IS NOT TRUE THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_OWNER_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_action IS NULL OR length(search_value)>80 THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_OWNER_INVALID' USING ERRCODE='22023';
 END IF;

 SELECT * INTO action_row FROM public.project_actions a WHERE a.id=p_action
   AND a.organization_id=p_tenant AND a.project_id IS NULL AND a.origin_type='audit'
   AND a.origin_id=p_audit AND a.source_entity_type='audit_response' AND a.archived_at IS NULL;
 IF NOT FOUND OR public.p6one_hr_audit_action_source_allowed(
   p_tenant,p_audit,action_row.source_entity_id,false) IS NOT TRUE THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_OWNER_SCOPE_DENIED' USING ERRCODE='42501';
 END IF;

 IF action_row.status IN ('done','completed','closed','cancelled','archived') OR action_row.closure_validated THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_OWNER_IMMUTABLE' USING ERRCODE='40001';
 END IF;

 IF length(search_value)>=2 THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.employee_id,'name',e.full_name,'reference',e.employee_number)
    ORDER BY e.full_name,e.employee_id),'[]'::jsonb) INTO available
  FROM (
   SELECT employee_id,full_name,employee_number FROM public.project_staffing_employee_overview
   WHERE organization_id=p_tenant AND is_active IS TRUE AND employment_status NOT IN ('departed','inactive','archived')
    AND nullif(btrim(full_name),'') IS NOT NULL
    AND (strpos(lower(full_name),search_value)>0 OR strpos(lower(coalesce(employee_number,'')),search_value)>0)
   ORDER BY full_name,employee_id LIMIT 20
  ) e;
 END IF;

 RETURN jsonb_build_object('actionId',action_row.id,'updatedAt',action_row.updated_at,
  'ownerId',action_row.owner_employee_id,'ownerName',action_row.owner_name,'people',available);
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_action_owner_choices(uuid,uuid,uuid,text)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_action_owner_choices(uuid,uuid,uuid,text) TO authenticated;

CREATE FUNCTION public.p6one_hr_audit_action_assign(
 p_tenant uuid,p_audit uuid,p_action uuid,p_expected_updated_at timestamptz,p_owner uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog
AS $function$
DECLARE
 action_row public.project_actions;
 owner_label text;
BEGIN
 IF public.p6one_hr_audit_action_access(p_tenant,true) IS NOT TRUE THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_OWNER_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_action IS NULL OR p_owner IS NULL OR p_expected_updated_at IS NULL
   OR NOT isfinite(p_expected_updated_at) THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_OWNER_INVALID' USING ERRCODE='22023';
 END IF;

 SELECT * INTO action_row FROM public.project_actions a WHERE a.id=p_action
   AND a.organization_id=p_tenant AND a.project_id IS NULL AND a.origin_type='audit'
   AND a.origin_id=p_audit AND a.source_entity_type='audit_response' AND a.archived_at IS NULL FOR UPDATE;
 IF NOT FOUND OR public.p6one_hr_audit_action_source_allowed(
   p_tenant,p_audit,action_row.source_entity_id,false) IS NOT TRUE THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_OWNER_SCOPE_DENIED' USING ERRCODE='42501';
 END IF;
 IF action_row.status IN ('done','completed','closed','cancelled','archived') OR action_row.closure_validated THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_OWNER_IMMUTABLE' USING ERRCODE='40001';
 END IF;

 SELECT e.full_name INTO owner_label FROM public.project_staffing_employee_overview e
 WHERE e.organization_id=p_tenant AND e.employee_id=p_owner AND e.is_active IS TRUE
   AND e.employment_status NOT IN ('departed','inactive','archived') AND nullif(btrim(e.full_name),'') IS NOT NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'HR_AUDIT_ACTION_OWNER_INELIGIBLE' USING ERRCODE='42501'; END IF;

 -- An exact replay keeps the existing revision and its single QMS event.
 IF (action_row.owner_employee_id,action_row.owner_name) IS DISTINCT FROM (p_owner,owner_label) THEN
  IF action_row.updated_at IS DISTINCT FROM p_expected_updated_at THEN
   RAISE EXCEPTION 'HR_AUDIT_ACTION_OWNER_STALE' USING ERRCODE='40001';
  END IF;
  UPDATE public.project_actions a
  SET owner_employee_id=e.employee_id,owner_name=e.full_name,updated_at=clock_timestamp()
  FROM public.project_staffing_employee_overview e
  WHERE a.id=action_row.id AND a.organization_id=p_tenant AND a.updated_at=p_expected_updated_at
   AND e.organization_id=p_tenant AND e.employee_id=p_owner AND e.is_active IS TRUE
   AND e.employment_status NOT IN ('departed','inactive','archived') AND nullif(btrim(e.full_name),'') IS NOT NULL
  RETURNING a.* INTO action_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'HR_AUDIT_ACTION_OWNER_STALE' USING ERRCODE='40001'; END IF;
 END IF;

 RETURN jsonb_build_object('actionId',action_row.id,'updatedAt',action_row.updated_at,
   'ownerId',action_row.owner_employee_id,'ownerName',action_row.owner_name);
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_action_assign(uuid,uuid,uuid,timestamptz,uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_action_assign(uuid,uuid,uuid,timestamptz,uuid) TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
