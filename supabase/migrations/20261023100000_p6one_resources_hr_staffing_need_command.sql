BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
CREATE FUNCTION public.p6one_hr_save_staffing_need(p_organization_id uuid,p_id uuid,p_expected_updated_at timestamptz,p_values jsonb,p_skills jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE current_row public.project_staffing_needs; body public.project_staffing_needs; item jsonb; affected integer;
 allowed constant text[]:=ARRAY['project_id','title','description','requested_function_id','start_date','end_date','requested_hours','staffing_status','priority','decision_comment'];
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(p_organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_NEED_WRITE_DENIED'; END IF;
 IF p_id IS NULL OR jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT k=ANY(allowed)) OR jsonb_typeof(p_skills) IS DISTINCT FROM 'array' OR jsonb_array_length(p_skills)>100 THEN RAISE EXCEPTION 'RH_NEED_COMMAND_INVALID'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_organization_id::text||p_id::text,0));
 SELECT * INTO current_row FROM public.project_staffing_needs WHERE organization_id=p_organization_id AND id=p_id FOR UPDATE;
 IF FOUND THEN
  IF p_expected_updated_at IS NULL OR current_row.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'RH_NEED_CONCURRENT_UPDATE'; END IF;
  body:=jsonb_populate_record(current_row,p_values);
  IF body.project_id<>current_row.project_id THEN RAISE EXCEPTION 'RH_NEED_PROJECT_IMMUTABLE'; END IF;
 ELSE
  IF p_expected_updated_at IS NOT NULL THEN RAISE EXCEPTION 'RH_NEED_CONCURRENT_UPDATE'; END IF;
  body:=jsonb_populate_record(NULL::public.project_staffing_needs,p_values);
 END IF;
 IF nullif(btrim(body.title),'') IS NULL OR body.start_date IS NULL OR body.end_date IS NULL OR body.requested_hours IS NULL OR nullif(btrim(body.decision_comment),'') IS NULL THEN RAISE EXCEPTION 'RH_NEED_EXPLICIT_FIELDS_REQUIRED'; END IF;
 IF current_row.id IS NULL THEN
  INSERT INTO public.project_staffing_needs(id,organization_id,project_id,code,title,description,requested_function_id,start_date,end_date,requested_hours,staffing_status,priority,decision_comment)
  VALUES(p_id,p_organization_id,body.project_id,'RH-'||replace(p_id::text,'-',''),body.title,body.description,body.requested_function_id,body.start_date,body.end_date,body.requested_hours,coalesce(body.staffing_status,'open'),coalesce(body.priority,'normal'),body.decision_comment);
 ELSE
  UPDATE public.project_staffing_needs SET title=body.title,description=body.description,requested_function_id=body.requested_function_id,start_date=body.start_date,end_date=body.end_date,requested_hours=body.requested_hours,staffing_status=body.staffing_status,priority=body.priority,decision_comment=body.decision_comment WHERE id=p_id AND organization_id=p_organization_id;
 END IF;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_NEED_SAVE_DENIED'; END IF;
 -- Legacy requirements are never silently reclassified or deleted by this UI.
 DELETE FROM public.project_staffing_need_skills WHERE staffing_need_id=p_id AND organization_id=p_organization_id AND canonical_skill_id IS NOT NULL;
 FOR item IN SELECT value FROM jsonb_array_elements(p_skills) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(item) k WHERE k NOT IN('canonical_skill_id','required_level')) THEN RAISE EXCEPTION 'RH_NEED_SKILL_FIELDS_INVALID'; END IF;
  INSERT INTO public.project_staffing_need_skills(organization_id,staffing_need_id,canonical_skill_id,required_level) VALUES(p_organization_id,p_id,(item->>'canonical_skill_id')::uuid,(item->>'required_level')::integer);
 END LOOP;
 RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_save_staffing_need(uuid,uuid,timestamptz,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6one_hr_save_staffing_need(uuid,uuid,timestamptz,jsonb,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
