BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Historical labels stay readable, never mapped by homonym. New canonical
-- entries are unique by project UUID, not the editable snapshot of its number.
DROP INDEX public.uq_hr_time_activity_active_employee_project_day;
CREATE UNIQUE INDEX uq_hr_time_activity_active_employee_project_day ON public.hr_time_activity_entries(organization_id,employee_id,coalesce(project_number,'NON-RENSEIGNE'),activity_date) WHERE archived_at IS NULL AND canonical_project_id IS NULL;
CREATE UNIQUE INDEX rh_time_canonical_project_day_unique ON public.hr_time_activity_entries(organization_id,employee_id,canonical_project_id,activity_date) WHERE archived_at IS NULL AND canonical_project_id IS NOT NULL;
COMMIT;
