BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $precondition$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid='public.p6one_hr_time_decision_history(uuid,uuid)'::regprocedure
    AND p.prosecdef AND p.proowner='postgres'::regrole AND md5(replace(p.prosrc,chr(13),''))='45e7e24079c756473e2f2142a53dc8d4')
 THEN RAISE EXCEPTION 'SIRH_TIME_HISTORY_ROLLBACK_MISMATCH'; END IF;
END
$precondition$;
CREATE OR REPLACE FUNCTION public.p6one_hr_time_decision_history(p_organization_id uuid, p_time_id uuid)
 RETURNS TABLE(id uuid, actor_id uuid, recorded_at timestamp with time zone, before_state text, after_state text, reason text, before_project_id uuid, after_project_id uuid, before_hours numeric, after_hours numeric, before_cost numeric, after_cost numeric, before_currency text, after_currency text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT audit.id,audit.performed_by,audit.performed_at,
    audit.old_values->>'validation_manager_status',audit.new_values->>'validation_manager_status',
    CASE WHEN audit.new_values->>'validation_manager_status'='rejected' THEN audit.new_values->>'manager_rejection_reason'
      WHEN audit.old_values->>'canonical_project_id' IS DISTINCT FROM audit.new_values->>'canonical_project_id'
        AND audit.old_values->>'validation_manager_comment' IS DISTINCT FROM audit.new_values->>'validation_manager_comment'
      THEN audit.new_values->>'validation_manager_comment' END,
    (audit.old_values->>'canonical_project_id')::uuid,(audit.new_values->>'canonical_project_id')::uuid,
    (audit.old_values->>'total_hours')::numeric,(audit.new_values->>'total_hours')::numeric,
    (audit.old_values->>'total_cost')::numeric,(audit.new_values->>'total_cost')::numeric,
    audit.old_values->>'cost_currency',audit.new_values->>'cost_currency'
  FROM public.hr_time_activity_entries entry
  JOIN public.hr_audit_logs audit ON audit.organization_id=entry.organization_id AND audit.entity_id=entry.id AND audit.entity_type='time_activity'
  WHERE entry.organization_id=p_organization_id AND entry.id=p_time_id
    AND public.p6one_authorize(p_organization_id,'resources','READ')
    AND (entry.employee_id=public.current_hr_employee_id(p_organization_id)
      OR public.p6one_hr_can_decide_time(p_organization_id,entry.employee_id,entry.canonical_project_id))
    AND (audit.old_values->>'canonical_project_id' IS NULL OR public.p6one_authorize(p_organization_id,'projects','READ','project',(audit.old_values->>'canonical_project_id')::uuid))
    AND (audit.new_values->>'canonical_project_id' IS NULL OR public.p6one_authorize(p_organization_id,'projects','READ','project',(audit.new_values->>'canonical_project_id')::uuid))
  ORDER BY audit.performed_at DESC,audit.id DESC LIMIT 100;
$function$;
NOTIFY pgrst,'reload schema';
COMMIT;
