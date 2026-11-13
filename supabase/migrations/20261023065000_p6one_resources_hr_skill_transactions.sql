BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
CREATE FUNCTION public.p6one_hr_skill_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE validator uuid;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.organization_id<>OLD.organization_id OR NEW.employee_id<>OLD.employee_id OR NEW.id<>OLD.id OR NEW.canonical_skill_id IS DISTINCT FROM OLD.canonical_skill_id OR NEW.skill_id IS DISTINCT FROM OLD.skill_id) THEN RAISE EXCEPTION 'RH_SKILL_IDENTITY_IMMUTABLE'; END IF;
 IF TG_OP='INSERT' AND NEW.canonical_skill_id IS NOT NULL AND (NEW.initial_level IS NULL OR NEW.current_level IS NULL) THEN RAISE EXCEPTION 'RH_SKILL_EXPLICIT_LEVEL_REQUIRED'; END IF;
 IF TG_OP='UPDATE' AND OLD.initial_level IS NOT NULL AND NEW.initial_level IS DISTINCT FROM OLD.initial_level THEN RAISE EXCEPTION 'RH_SKILL_INITIAL_LEVEL_IMMUTABLE'; END IF;
 IF NEW.current_level IS NOT NULL THEN NEW.level:=NEW.current_level; END IF;
 IF NEW.validation_status IN('manager_validated','hr_validated') THEN
  IF TG_OP='INSERT' OR NEW.validation_status IS DISTINCT FROM OLD.validation_status OR NEW.current_level IS DISTINCT FROM OLD.current_level OR NEW.level IS DISTINCT FROM OLD.level OR NEW.evidence IS DISTINCT FROM OLD.evidence THEN
   IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources',CASE WHEN NEW.validation_status='hr_validated' THEN 'APPROVE' ELSE 'VALIDATE' END) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_VALIDATION_AUTHORITY_REQUIRED'; END IF;
   SELECT id INTO validator FROM public.hr_employees WHERE organization_id=NEW.organization_id AND user_id=auth.uid();
   IF validator IS NULL OR validator=NEW.employee_id OR nullif(btrim(coalesce(NEW.evidence,NEW.evidence_url)), '') IS NULL THEN RAISE EXCEPTION 'RH_SKILL_INDEPENDENT_EVIDENCED_VALIDATION_REQUIRED'; END IF;
   NEW.validated_by_employee_id:=validator; NEW.validated_at:=clock_timestamp();
  END IF;
 ELSE NEW.validated_by_employee_id:=NULL; NEW.validated_at:=NULL;
 END IF;
 IF NEW.validated_by_employee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.validated_by_employee_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_VALIDATOR_TENANT_DENIED'; END IF;
 NEW.updated_at:=clock_timestamp();
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_skill_boundary() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER rh_skill_boundary BEFORE INSERT OR UPDATE ON public.hr_employee_skills FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_skill_boundary();
CREATE FUNCTION public.p6one_hr_skill_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE item public.hr_employee_skills;
BEGIN
 item:=CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
 INSERT INTO public.hr_audit_logs(organization_id,employee_id,entity_type,entity_id,action,old_values,new_values,performed_by,performed_at,metadata)
 VALUES(item.organization_id,item.employee_id,'skill_assessment',item.id,CASE TG_OP WHEN 'INSERT' THEN 'created' WHEN 'UPDATE' THEN 'updated' ELSE 'deleted' END,CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END,CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END,auth.uid(),clock_timestamp(),jsonb_build_object('source','canonical_skills'));
 RETURN NULL;
END $$;
ALTER FUNCTION public.p6one_hr_skill_audit() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_skill_audit() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER rh_skill_audit AFTER INSERT OR UPDATE OR DELETE ON public.hr_employee_skills FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_skill_audit();
CREATE FUNCTION public.p6one_hr_save_skills(p_organization_id uuid,p_employee_id uuid,p_entries jsonb) RETURNS uuid[] LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE command jsonb; body jsonb; row_id uuid; expected timestamptz; current_version timestamptz; fields text; selectors text; affected integer; result uuid[]:=ARRAY[]::uuid[];
 allowed constant text[]:=ARRAY['canonical_skill_id','initial_level','current_level','level','target_level','assessment_date','assessor_type','validation_status','evidence','evidence_url','comments','status','archived_at'];
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(p_organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_WRITE_DENIED'; END IF;
 IF jsonb_typeof(p_entries) IS DISTINCT FROM 'array' OR jsonb_array_length(p_entries) NOT BETWEEN 1 AND 200 OR NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=p_employee_id AND organization_id=p_organization_id) THEN RAISE EXCEPTION 'RH_SKILL_BATCH_INVALID'; END IF;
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
REVOKE ALL ON FUNCTION public.p6one_hr_save_skills(uuid,uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6one_hr_save_skills(uuid,uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
