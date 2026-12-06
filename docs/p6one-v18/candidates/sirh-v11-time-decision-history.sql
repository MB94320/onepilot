BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $precondition$
BEGIN
 IF EXISTS(SELECT FROM (VALUES
   ('public.p6one_hr_time_audit()','6c22831124a61253a6e223c1255c54b2',true),
   ('public.p6one_hr_can_decide_time(uuid,uuid,uuid)','cc367404281b75d947dbdbd79019b7d7',false),
   ('public.p6one_hr_time_decision_history(uuid,uuid)','4539c3ca823ae986133a2eafc6b35385',false)
 ) expected(signature,digest,definer) WHERE NOT EXISTS(
  SELECT FROM pg_proc p WHERE p.oid=to_regprocedure(expected.signature)
    AND p.prosecdef=expected.definer AND p.proowner='postgres'::regrole
    AND md5(replace(p.prosrc,chr(13),''))=expected.digest
 ))
 THEN RAISE EXCEPTION 'SIRH_TIME_HISTORY_DEPENDENCY_MISMATCH'; END IF;
END
$precondition$;
CREATE OR REPLACE FUNCTION public.p6one_hr_time_decision_history(p_organization_id uuid, p_time_id uuid)
 RETURNS TABLE(id uuid, actor_id uuid, recorded_at timestamp with time zone, before_state text, after_state text, reason text, before_project_id uuid, after_project_id uuid, before_hours numeric, after_hours numeric, before_cost numeric, after_cost numeric, before_currency text, after_currency text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
AS $function$
DECLARE can_read_cost boolean;
BEGIN
 IF p_organization_id IS NULL OR p_time_id IS NULL OR auth.uid() IS NULL
  OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
  OR public.p6one_authorize(p_organization_id,'resources','READ','tenant',NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_TIME_HISTORY_READ_DENIED' USING ERRCODE='42501'; END IF;
 can_read_cost:=coalesce(public.current_organization_role(p_organization_id) IN ('tenant_owner','tenant_admin'),false)
  AND public.p6one_authorize(p_organization_id,'resources','ADMIN','tenant',NULL) IS TRUE
  AND public.p6one_authorize(p_organization_id,'resources','READ','reporting',p_organization_id) IS TRUE;
 RETURN QUERY
  SELECT audit.id,audit.performed_by,audit.performed_at,
    audit.old_values->>'validation_manager_status',audit.new_values->>'validation_manager_status',
    CASE WHEN audit.new_values->>'validation_manager_status'='rejected' THEN audit.new_values->>'manager_rejection_reason'
      WHEN audit.old_values->>'canonical_project_id' IS DISTINCT FROM audit.new_values->>'canonical_project_id'
        AND audit.old_values->>'validation_manager_comment' IS DISTINCT FROM audit.new_values->>'validation_manager_comment'
      THEN audit.new_values->>'validation_manager_comment' END,
    (audit.old_values->>'canonical_project_id')::uuid,(audit.new_values->>'canonical_project_id')::uuid,
    (audit.old_values->>'total_hours')::numeric,(audit.new_values->>'total_hours')::numeric,
    CASE WHEN can_read_cost THEN (audit.old_values->>'total_cost')::numeric END,
    CASE WHEN can_read_cost THEN (audit.new_values->>'total_cost')::numeric END,
    CASE WHEN can_read_cost THEN audit.old_values->>'cost_currency' END,
    CASE WHEN can_read_cost THEN audit.new_values->>'cost_currency' END
  FROM public.hr_time_activity_entries entry
  JOIN public.hr_audit_logs audit ON audit.organization_id=entry.organization_id AND audit.entity_id=entry.id AND audit.entity_type='time_activity' AND audit.employee_id=entry.employee_id
  WHERE entry.organization_id=p_organization_id AND entry.id=p_time_id
    AND (entry.employee_id=public.current_hr_employee_id(p_organization_id)
      OR public.p6one_hr_can_decide_time(p_organization_id,entry.employee_id,entry.canonical_project_id))
    AND (audit.old_values->>'canonical_project_id' IS NULL OR public.p6one_authorize(p_organization_id,'projects','READ','project',(audit.old_values->>'canonical_project_id')::uuid))
    AND (audit.new_values->>'canonical_project_id' IS NULL OR public.p6one_authorize(p_organization_id,'projects','READ','project',(audit.new_values->>'canonical_project_id')::uuid))
  ORDER BY audit.performed_at DESC,audit.id DESC LIMIT 100;
END
$function$;
NOTIFY pgrst,'reload schema';
COMMIT;
