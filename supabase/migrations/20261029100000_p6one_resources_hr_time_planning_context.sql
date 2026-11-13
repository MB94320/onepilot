BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Add validation to the existing canonical Time trigger. No new source, role,
-- permission, RLS policy or alternate save path. Approved history is untouched.
DO $patch$
DECLARE original text; patched text; block text;
BEGIN
 original:=replace(pg_get_functiondef('public.p6one_hr_canonical_time_boundary()'::regprocedure),chr(13),'');
 IF position('RH_TIME_UNPLANNED_REASON_REQUIRED' IN original)>0 THEN RAISE EXCEPTION 'RH_TIME_CONTEXT_ALREADY_APPLIED'; END IF;
 block:=$body$
 -- The selection of a project never authorizes a new Time declaration. Existing
 -- WRITE/RLS and independent validation run above. Unplanned actual work needs
 -- a human justification in the existing, server-audited comment field.
 IF NEW.canonical_project_id IS NOT NULL AND NEW.validation_manager_status<>'approved'
 AND (TG_OP='INSERT' OR (NEW.canonical_project_id,NEW.activity_date,NEW.total_hours,NEW.purchase_cost,NEW.expense_cost,NEW.comments)
  IS DISTINCT FROM (OLD.canonical_project_id,OLD.activity_date,OLD.total_hours,OLD.purchase_cost,OLD.expense_cost,OLD.comments)) THEN
  IF EXISTS(SELECT 1 FROM public.project_projects p WHERE p.id=NEW.canonical_project_id AND p.organization_id=NEW.organization_id AND p.status IN('closed','cancelled','archived')) THEN
   RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='RH_TIME_PROJECT_CLOSED';
  END IF;
  IF (NEW.total_hours>0 OR NEW.purchase_cost>0 OR NEW.expense_cost>0)
  AND NOT EXISTS(SELECT 1 FROM public.project_staffing_assignments a
   WHERE a.organization_id=NEW.organization_id AND a.project_id=NEW.canonical_project_id AND a.employee_id=NEW.employee_id
   AND a.assignment_status IN('planned','confirmed','active') AND a.start_date<=NEW.activity_date AND (a.end_date IS NULL OR a.end_date>=NEW.activity_date))
  AND nullif(btrim(NEW.comments),'') IS NULL THEN
   RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='RH_TIME_UNPLANNED_REASON_REQUIRED';
  END IF;
 END IF;
$body$;
 IF position(' NEW.duration_hours:=NEW.total_hours;' IN original)=0 THEN RAISE EXCEPTION 'RH_TIME_CONTEXT_PATCH_DRIFT'; END IF;
 patched:=replace(original,' NEW.duration_hours:=NEW.total_hours;',block||E'\n NEW.duration_hours:=NEW.total_hours;');
 EXECUTE patched;
END $patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
