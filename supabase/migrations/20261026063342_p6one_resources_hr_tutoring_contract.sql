BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;

-- Optional typed extension of the existing integration-plan checklist. No new
-- employee, project, skill, action, document or approval master is introduced.
-- Existing generic steps are not changed. Existing RPC/CAS/RLS/audit still apply.
CREATE OR REPLACE FUNCTION public.p6one_hr_onboarding_tutoring_boundary()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE item jsonb; old_item jsonb; body jsonb; old_body jsonb; output jsonb:='[]';
 decision text; old_decision text; subject_user uuid; ref uuid; content_changed boolean;
BEGIN
 IF TG_TABLE_SCHEMA<>'public' OR TG_TABLE_NAME<>'hr_onboarding_plans' THEN RAISE EXCEPTION 'RH_TUTORING_CONTEXT_INVALID'; END IF;
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TUTORING_WRITE_DENIED'; END IF;
 SELECT user_id INTO subject_user FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TUTORING_RESOURCE_DENIED'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.checklist_items) LOOP
  IF item->'tutoring' IS NULL OR item->'tutoring'='null'::jsonb THEN output:=output||jsonb_build_array(item); CONTINUE; END IF;
  body:=item->'tutoring'; old_item:=NULL; old_body:='{}';
  IF jsonb_typeof(body)<>'object' OR nullif(item->>'id','') IS NULL OR
     EXISTS(SELECT 1 FROM jsonb_object_keys(body) k WHERE k<>ALL(ARRAY['objective','expected_knowledge','importance','project_id','skill_ids','decision','decision_note','validated_by','validated_at'])) THEN RAISE EXCEPTION 'RH_TUTORING_FIELDS_INVALID'; END IF;
  IF (SELECT count(*) FROM jsonb_array_elements(NEW.checklist_items) i WHERE i->>'id'=item->>'id')<>1 THEN RAISE EXCEPTION 'RH_TUTORING_STEP_ID_AMBIGUOUS'; END IF;
  IF TG_OP='UPDATE' THEN
   SELECT value INTO old_item FROM jsonb_array_elements(OLD.checklist_items) WHERE value->>'id'=item->>'id';
   old_body:=coalesce(nullif(old_item->'tutoring','null'::jsonb),'{}'::jsonb);
  END IF;
  IF jsonb_typeof(body->'objective') IS DISTINCT FROM 'string' OR jsonb_typeof(body->'expected_knowledge') IS DISTINCT FROM 'string' OR
     nullif(btrim(body->>'objective'),'') IS NULL OR nullif(btrim(body->>'expected_knowledge'),'') IS NULL OR
     length(body->>'objective')>4000 OR length(body->>'expected_knowledge')>4000 OR length(coalesce(body->>'decision_note',''))>4000 OR
     coalesce(body->>'importance','')<>ALL(ARRAY['normal','important','critical']) OR
     jsonb_typeof(body->'skill_ids') IS DISTINCT FROM 'array' OR jsonb_array_length(body->'skill_ids')>50 THEN RAISE EXCEPTION 'RH_TUTORING_VALUES_INVALID'; END IF;
  ref:=nullif(body->>'project_id','')::uuid;
  IF ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_projects WHERE id=ref AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TUTORING_PROJECT_DENIED'; END IF;
  FOR ref IN SELECT DISTINCT value::uuid FROM jsonb_array_elements_text(body->'skill_ids') LOOP
   IF NOT EXISTS(SELECT 1 FROM public.hr_skill_catalog WHERE id=ref AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TUTORING_SKILL_DENIED'; END IF;
  END LOOP;
  decision:=coalesce(body->>'decision','pending');old_decision:=coalesce(old_body->>'decision','pending');
  IF decision<>ALL(ARRAY['pending','validated','with_reservations','rejected']) THEN RAISE EXCEPTION 'RH_TUTORING_DECISION_INVALID'; END IF;
  -- Client never writes an actor or timestamp. Exact existing stamps may round-trip.
  IF (body->'validated_by') IS DISTINCT FROM (old_body->'validated_by') OR (body->'validated_at') IS DISTINCT FROM (old_body->'validated_at') THEN
   IF coalesce(body->>'validated_by','')<>'' OR coalesce(body->>'validated_at','')<>'' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TUTORING_SERVER_ATTESTATION_ONLY'; END IF;
  END IF;
  content_changed:=(item-'tutoring') IS DISTINCT FROM (old_item-'tutoring') OR
    (body-ARRAY['decision','decision_note','validated_by','validated_at']) IS DISTINCT FROM (old_body-ARRAY['decision','decision_note','validated_by','validated_at']);
  IF content_changed AND old_decision<>'pending' THEN decision:='pending'; END IF;
  IF decision IS DISTINCT FROM old_decision AND decision<>'pending' THEN
   IF subject_user=auth.uid() OR NOT public.p6one_authorize(NEW.organization_id,'resources','VALIDATE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TUTORING_INDEPENDENT_AUTHORITY_REQUIRED'; END IF;
   IF nullif(item->>'owner_employee_id','') IS NULL OR (decision IN('with_reservations','rejected') AND nullif(btrim(body->>'decision_note'),'') IS NULL) THEN RAISE EXCEPTION 'RH_TUTORING_DECISION_EVIDENCE_REQUIRED'; END IF;
   body:=body||jsonb_build_object('validated_by',auth.uid(),'validated_at',clock_timestamp());
  ELSIF decision='pending' THEN body:=body-ARRAY['validated_by','validated_at'];
  ELSE body:=body||jsonb_strip_nulls(jsonb_build_object('validated_by',old_body->'validated_by','validated_at',old_body->'validated_at'));
  END IF;
  IF NEW.status='completed' AND item->>'status' NOT IN('not_applicable','NA') AND decision NOT IN('validated','with_reservations') THEN RAISE EXCEPTION 'RH_TUTORING_CLOSURE_VALIDATION_REQUIRED'; END IF;
  output:=output||jsonb_build_array(item||jsonb_build_object('tutoring',body||jsonb_build_object('decision',decision)));
 END LOOP;
 NEW.checklist_items:=output;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_onboarding_tutoring_boundary() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS rh_onboarding_tutoring_boundary ON public.hr_onboarding_plans;
CREATE TRIGGER rh_onboarding_tutoring_boundary BEFORE INSERT OR UPDATE OF checklist_items,status ON public.hr_onboarding_plans FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_onboarding_tutoring_boundary();
COMMIT;
