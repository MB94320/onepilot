BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Review preparation gains structured proposals. No Action lifecycle or actual
-- result is stored here; existing Review submission/validation/freeze applies.
CREATE OR REPLACE FUNCTION public.p6one_hr_review_structured_goals_boundary()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE goals jsonb; item jsonb; ref uuid; ids uuid[]:='{}'; start_at date; due_at date; field text;
BEGIN
 IF TG_TABLE_SCHEMA<>'public' OR TG_TABLE_NAME<>'hr_review_items' THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_CONTEXT_INVALID'; END IF;
 goals:=NEW.review_details->'structured_goals';
 IF goals IS NULL OR goals='null'::jsonb THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND goals IS NOT DISTINCT FROM OLD.review_details->'structured_goals' THEN RETURN NEW; END IF;
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_GOALS_WRITE_DENIED'; END IF;
 IF jsonb_typeof(goals)<>'array' OR jsonb_array_length(goals)>100 THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_LIST_INVALID'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(goals) LOOP
  IF jsonb_typeof(item)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(item) k WHERE k<>ALL(ARRAY['id','kind','title','expected_result','indicator','target_value','unit','start_date','due_date','owner_employee_id','project_id','skill_id','action_id','method'])) THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_FIELDS_INVALID'; END IF;
  ref:=nullif(item->>'id','')::uuid;
  IF ref IS NULL OR ref=ANY(ids) THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_ID_INVALID'; END IF; ids:=array_append(ids,ref);
  IF coalesce(item->>'kind','')<>ALL(ARRAY['objective','development','mobility']) OR jsonb_typeof(item->'title') IS DISTINCT FROM 'string' OR nullif(btrim(item->>'title'),'') IS NULL OR length(item->>'title')>300 OR jsonb_typeof(item->'expected_result') IS DISTINCT FROM 'string' OR nullif(btrim(item->>'expected_result'),'') IS NULL OR length(item->>'expected_result')>4000 OR length(coalesce(item->>'indicator',''))>1000 OR length(coalesce(item->>'unit',''))>40 THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_VALUES_INVALID'; END IF;
  IF jsonb_typeof(item->'indicator') IS DISTINCT FROM 'string' OR jsonb_typeof(item->'unit') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_VALUES_INVALID'; END IF;
  IF item->'target_value' IS NOT NULL AND item->'target_value'<>'null'::jsonb THEN
   IF jsonb_typeof(item->'target_value')<>'number' OR nullif(btrim(item->>'unit'),'') IS NULL THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_TARGET_UNIT_REQUIRED'; END IF;
   IF abs((item->>'target_value')::numeric)>'1.7976931348623157e308'::numeric THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_TARGET_UNIT_REQUIRED'; END IF;
  END IF;
  FOREACH field IN ARRAY ARRAY['start_date','due_date'] LOOP
   IF jsonb_typeof(item->field) IS DISTINCT FROM 'string' OR (item->>field<>'' AND item->>field!~'^\d{4}-\d{2}-\d{2}$') THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_PERIOD_INVALID'; END IF;
  END LOOP;
  start_at:=nullif(item->>'start_date','')::date;due_at:=nullif(item->>'due_date','')::date;
  IF start_at IS NOT NULL AND due_at IS NOT NULL AND start_at>due_at THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_PERIOD_INVALID'; END IF;
  IF (item->>'method' IS NOT NULL AND item->>'method'<>ALL(ARRAY['tutoring','mentoring','documentation','shadowing','pair_working','internal_training','external_training','practice','reassessment','other_resource'])) OR (item->>'kind'='development' AND item->>'method' IS NULL) THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_METHOD_REQUIRED'; END IF;
  ref:=nullif(item->>'owner_employee_id','')::uuid;
  IF ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=ref AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_GOALS_REFERENCE_DENIED'; END IF;
  ref:=nullif(item->>'project_id','')::uuid;
  IF ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_projects WHERE id=ref AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_GOALS_REFERENCE_DENIED'; END IF;
  ref:=nullif(item->>'skill_id','')::uuid;
  IF ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_skill_catalog WHERE id=ref AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_GOALS_REFERENCE_DENIED'; END IF;
  ref:=nullif(item->>'action_id','')::uuid;
  IF ref IS NOT NULL THEN
   IF to_regclass('public.project_actions') IS NULL THEN RAISE EXCEPTION 'RH_REVIEW_CANONICAL_ACTION_UNAVAILABLE'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.project_actions WHERE id=ref AND organization_id=NEW.organization_id AND (nullif(item->>'project_id','') IS NULL OR project_id=(item->>'project_id')::uuid)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_GOALS_REFERENCE_DENIED'; END IF;
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_review_structured_goals_boundary() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS rh_review_structured_goals_boundary ON public.hr_review_items;
CREATE TRIGGER rh_review_structured_goals_boundary BEFORE INSERT OR UPDATE OF review_details ON public.hr_review_items FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_review_structured_goals_boundary();
COMMIT;
