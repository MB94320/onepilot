BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Same canonical assessment row and audit ledger. A new declaration must not
-- overwrite an independently validated level. No identity or permission change.
ALTER TABLE public.hr_employee_skills
 ADD COLUMN self_assessed_level integer CHECK (self_assessed_level BETWEEN 0 AND 4),
 ADD COLUMN self_assessed_at timestamptz,
 ADD COLUMN self_assessed_by uuid,
 ADD COLUMN self_assessment_evidence text,
 ADD COLUMN valid_until date;
CREATE OR REPLACE FUNCTION public.p6one_hr_skill_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE validator uuid; self_changed boolean;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.organization_id<>OLD.organization_id OR NEW.employee_id<>OLD.employee_id OR NEW.id<>OLD.id OR NEW.canonical_skill_id IS DISTINCT FROM OLD.canonical_skill_id OR NEW.skill_id IS DISTINCT FROM OLD.skill_id) THEN RAISE EXCEPTION 'RH_SKILL_IDENTITY_IMMUTABLE'; END IF;
 IF TG_OP='INSERT' AND NEW.canonical_skill_id IS NOT NULL AND (NEW.initial_level IS NULL OR NEW.current_level IS NULL) THEN RAISE EXCEPTION 'RH_SKILL_EXPLICIT_LEVEL_REQUIRED'; END IF;
 IF TG_OP='UPDATE' AND OLD.initial_level IS NOT NULL AND NEW.initial_level IS DISTINCT FROM OLD.initial_level THEN RAISE EXCEPTION 'RH_SKILL_INITIAL_LEVEL_IMMUTABLE'; END IF;
 self_changed:=CASE WHEN TG_OP='INSERT' THEN NEW.self_assessed_level IS NOT NULL ELSE NEW.self_assessed_level IS DISTINCT FROM OLD.self_assessed_level OR NEW.self_assessment_evidence IS DISTINCT FROM OLD.self_assessment_evidence END;
 IF self_changed THEN
  IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_WRITE_DENIED'; END IF;
  IF NEW.self_assessed_level IS NULL THEN RAISE EXCEPTION 'RH_SKILL_SELF_LEVEL_REQUIRED'; END IF;
  NEW.self_assessed_by:=auth.uid(); NEW.self_assessed_at:=clock_timestamp(); NEW.last_self_assessment_at:=CURRENT_DATE;
 ELSE
  NEW.self_assessed_by:=CASE WHEN TG_OP='UPDATE' THEN OLD.self_assessed_by ELSE NULL END;
  NEW.self_assessed_at:=CASE WHEN TG_OP='UPDATE' THEN OLD.self_assessed_at ELSE NULL END;
  IF TG_OP='UPDATE' THEN NEW.last_self_assessment_at:=OLD.last_self_assessment_at; END IF;
 END IF;
 IF NEW.current_level IS NOT NULL THEN NEW.level:=NEW.current_level; END IF;
 IF NEW.validation_status IN('manager_validated','hr_validated') THEN
  IF TG_OP='INSERT' OR NEW.validation_status IS DISTINCT FROM OLD.validation_status OR NEW.current_level IS DISTINCT FROM OLD.current_level OR NEW.level IS DISTINCT FROM OLD.level OR NEW.evidence IS DISTINCT FROM OLD.evidence OR NEW.evidence_url IS DISTINCT FROM OLD.evidence_url OR NEW.valid_until IS DISTINCT FROM OLD.valid_until THEN
   IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources',CASE WHEN NEW.validation_status='hr_validated' THEN 'APPROVE' ELSE 'VALIDATE' END) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_VALIDATION_AUTHORITY_REQUIRED'; END IF;
   SELECT id INTO validator FROM public.hr_employees WHERE organization_id=NEW.organization_id AND user_id=auth.uid();
   IF validator IS NULL OR validator=NEW.employee_id OR nullif(btrim(coalesce(NEW.evidence,NEW.evidence_url)), '') IS NULL THEN RAISE EXCEPTION 'RH_SKILL_INDEPENDENT_EVIDENCED_VALIDATION_REQUIRED'; END IF;
   NEW.validated_by_employee_id:=validator; NEW.validated_at:=clock_timestamp();
  ELSE
   NEW.validated_by_employee_id:=OLD.validated_by_employee_id; NEW.validated_at:=OLD.validated_at;
  END IF;
 ELSE
  NEW.validated_by_employee_id:=NULL; NEW.validated_at:=NULL;
  IF NEW.valid_until IS NOT NULL THEN RAISE EXCEPTION 'RH_SKILL_VALIDITY_REQUIRES_VALIDATION'; END IF;
 END IF;
 IF NEW.valid_until IS NOT NULL AND NEW.assessment_date IS NOT NULL AND NEW.valid_until<NEW.assessment_date THEN RAISE EXCEPTION 'RH_SKILL_VALIDITY_PERIOD_INVALID'; END IF;
 IF NEW.validated_by_employee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.validated_by_employee_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_VALIDATOR_TENANT_DENIED'; END IF;
 NEW.updated_at:=clock_timestamp();
 RETURN NEW;
END $$;
-- Extend the existing transactional command, never split a full catalogue save
-- into independently committed subchapters. Retain the whitelist and CAS locks.
CREATE OR REPLACE FUNCTION public.p6one_hr_save_skills(p_organization_id uuid,p_employee_id uuid,p_entries jsonb) RETURNS uuid[] LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE command jsonb; body jsonb; row_id uuid; expected timestamptz; current_version timestamptz; fields text; selectors text; affected integer; result uuid[]:=ARRAY[]::uuid[];
 allowed constant text[]:=ARRAY['canonical_skill_id','initial_level','current_level','level','target_level','assessment_date','assessor_type','validation_status','evidence','evidence_url','comments','status','archived_at','self_assessed_level','self_assessment_evidence','valid_until'];
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(p_organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_WRITE_DENIED'; END IF;
 IF jsonb_typeof(p_entries) IS DISTINCT FROM 'array' OR jsonb_array_length(p_entries) NOT BETWEEN 1 AND 1000 OR NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=p_employee_id AND organization_id=p_organization_id) THEN RAISE EXCEPTION 'RH_SKILL_BATCH_INVALID'; END IF;
 FOR command IN SELECT value FROM jsonb_array_elements(p_entries) ORDER BY value->>'id' LOOP
  row_id:=(command->>'id')::uuid; body:=command->'values'; expected:=(command->>'expected_updated_at')::timestamptz;
  IF row_id IS NULL OR row_id=ANY(result) OR jsonb_typeof(body) IS DISTINCT FROM 'object' OR body='{}'::jsonb OR EXISTS(SELECT 1 FROM jsonb_object_keys(body) k WHERE NOT k=ANY(allowed)) THEN RAISE EXCEPTION 'RH_SKILL_BATCH_FIELDS_INVALID'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_organization_id::text||p_employee_id::text,0));
  SELECT updated_at INTO current_version FROM public.hr_employee_skills WHERE id=row_id AND employee_id=p_employee_id AND organization_id=p_organization_id FOR UPDATE;
  IF FOUND THEN
   IF expected IS NULL OR current_version IS DISTINCT FROM expected THEN RAISE EXCEPTION 'RH_SKILL_CONCURRENT_UPDATE'; END IF;
   SELECT string_agg(format('%I=(jsonb_populate_record(NULL::public.hr_employee_skills,$1)).%I',k,k),',') INTO fields FROM jsonb_object_keys(body) k;
   EXECUTE format('UPDATE public.hr_employee_skills SET %s WHERE id=$2 AND organization_id=$3',fields) USING body,row_id,p_organization_id;
  ELSE
   IF expected IS NOT NULL THEN RAISE EXCEPTION 'RH_SKILL_CONCURRENT_UPDATE'; END IF;
   body:=body||jsonb_build_object('id',row_id,'organization_id',p_organization_id,'employee_id',p_employee_id);
   SELECT string_agg(format('%I',k),','),string_agg(format('(jsonb_populate_record(NULL::public.hr_employee_skills,$1)).%I',k),',') INTO fields,selectors FROM jsonb_object_keys(body) k;
   EXECUTE format('INSERT INTO public.hr_employee_skills(%s) SELECT %s',fields,selectors) USING body;
  END IF;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_SAVE_NOT_ALLOWED'; END IF;
  result:=array_append(result,row_id);
 END LOOP;
 RETURN result;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
