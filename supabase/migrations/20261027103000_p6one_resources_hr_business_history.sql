BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Same permissioned projection and same immutable ledgers. Investigators keep
-- the raw events; business history omits updates carrying only bookkeeping.
CREATE OR REPLACE VIEW public.p6one_hr_resource_activity WITH(security_invoker=true,security_barrier=true) AS
 SELECT h.id,h.organization_id,h.employee_id,h.entity_type,h.entity_id,h.action,h.performed_by,h.performed_at,h.performed_by_name
 FROM public.hr_employee_audit_history h
 WHERE lower(h.action) NOT IN('update','updated') OR h.changed_fields IS NULL OR cardinality(h.changed_fields)=0
 OR EXISTS(SELECT 1 FROM unnest(h.changed_fields) field_name WHERE field_name<>ALL(ARRAY['updated_at','updated_by']))
 UNION ALL
 SELECT s.id,s.organization_id,coalesce(s.after_data->>'employee_id',s.before_data->>'employee_id')::uuid AS employee_id,
 CASE s.entity_table WHEN 'project_staffing_assignments' THEN 'assignment' WHEN 'project_staffing_needs' THEN 'staffing_need' WHEN 'project_staffing_need_skills' THEN 'staffing_need_skill' ELSE 'legacy_time_activity' END AS entity_type,
 s.entity_id,CASE lower(s.action) WHEN 'insert' THEN 'created' WHEN 'update' THEN 'updated' WHEN 'delete' THEN 'deleted' ELSE lower(s.action) END AS action,
 s.actor_user_id AS performed_by,s.created_at AS performed_at,p.full_name AS performed_by_name
 FROM public.project_staffing_audit_events s LEFT JOIN public.profiles p ON p.id=s.actor_user_id
 WHERE s.entity_table IN('project_staffing_assignments','project_staffing_needs','project_staffing_need_skills','project_time_entries');
NOTIFY pgrst,'reload schema';
COMMIT;
