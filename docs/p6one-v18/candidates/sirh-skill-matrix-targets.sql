BEGIN;
DO $preflight$
BEGIN
 IF to_regprocedure('public.p6one_hr_skill_record_access(uuid,uuid,text)') IS NULL
 OR to_regprocedure('public.p6one_hr_save_skills(uuid,uuid,jsonb)') IS NULL
 OR position('RH_SKILL_CONCURRENT_UPDATE' in pg_get_functiondef(
     'public.p6one_hr_save_skills(uuid,uuid,jsonb)'::regprocedure))=0 THEN
  RAISE EXCEPTION 'RH_SKILL_MATRIX_CANONICAL_COMMAND_REQUIRED';
 END IF;
END
$preflight$;

CREATE FUNCTION public.p6one_hr_skill_matrix_write_access(p_organization_id uuid,p_employee_ids uuid[])
RETURNS uuid[]
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog
AS $function$
BEGIN
 IF p_organization_id IS NULL OR coalesce(cardinality(p_employee_ids),0) NOT BETWEEN 1 AND 8 THEN
  RAISE EXCEPTION 'RH_SKILL_MATRIX_SCOPE_INVALID';
 END IF;
 RETURN ARRAY(
  SELECT DISTINCT employee_id FROM unnest(p_employee_ids) AS employees(employee_id)
  WHERE employee_id IS NOT NULL
   AND public.p6one_hr_skill_record_access(p_organization_id,employee_id,'READ') IS TRUE
   AND public.p6one_hr_skill_record_access(p_organization_id,employee_id,'WRITE') IS TRUE
  ORDER BY employee_id
 );
END
$function$;

CREATE FUNCTION public.p6one_hr_skill_matrix_save_targets(p_organization_id uuid,p_edits jsonb)
RETURNS uuid[]
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog
AS $function$
DECLARE
 v_group record;
 v_employee_ids uuid[];
 v_completed uuid[]:=ARRAY[]::uuid[];
BEGIN
 IF jsonb_typeof(p_edits) IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'RH_SKILL_MATRIX_EDITS_INVALID';
 END IF;
 IF jsonb_array_length(p_edits) NOT BETWEEN 1 AND 128 THEN
  RAISE EXCEPTION 'RH_SKILL_MATRIX_EDITS_INVALID';
 END IF;
 IF EXISTS (
  SELECT 1 FROM jsonb_array_elements(p_edits) AS edit
  WHERE CASE WHEN jsonb_typeof(edit)='object' THEN
   NOT (edit ?& ARRAY['employee_id','assessment_id','expected_updated_at','target_level'])
   OR edit - ARRAY['employee_id','assessment_id','expected_updated_at','target_level'] <> '{}'::jsonb
   OR jsonb_typeof(edit->'employee_id') IS DISTINCT FROM 'string'
   OR jsonb_typeof(edit->'assessment_id') IS DISTINCT FROM 'string'
   OR jsonb_typeof(edit->'expected_updated_at') IS DISTINCT FROM 'string'
   OR edit->'target_level' NOT IN ('null'::jsonb,'0'::jsonb,'1'::jsonb,'2'::jsonb,'3'::jsonb,'4'::jsonb)
   ELSE true END
 ) THEN
  RAISE EXCEPTION 'RH_SKILL_MATRIX_EDITS_INVALID';
 END IF;
 IF (SELECT count(DISTINCT assessment_id)
     FROM jsonb_to_recordset(p_edits) AS edit(assessment_id uuid))<>jsonb_array_length(p_edits) THEN
  RAISE EXCEPTION 'RH_SKILL_MATRIX_EDITS_INVALID';
 END IF;
 SELECT array_agg(DISTINCT employee_id ORDER BY employee_id) INTO v_employee_ids
 FROM jsonb_to_recordset(p_edits) AS edit(employee_id uuid);
 IF public.p6one_hr_skill_matrix_write_access(p_organization_id,v_employee_ids) IS DISTINCT FROM v_employee_ids THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_WRITE_DENIED';
 END IF;

 -- The canonical command locks each employee and verifies the version of
 -- each exact assessment. An exception rolls back every update and audit.
 FOR v_group IN
  SELECT employee_id,jsonb_agg(jsonb_build_object(
   'id',assessment_id,'expected_updated_at',expected_updated_at,'values',jsonb_build_object('target_level',target_level)
  ) ORDER BY assessment_id) AS entries
  FROM jsonb_to_recordset(p_edits) AS edit(employee_id uuid,assessment_id uuid,expected_updated_at timestamptz,target_level int)
  GROUP BY employee_id ORDER BY employee_id
 LOOP
  v_completed:=v_completed||public.p6one_hr_save_skills(p_organization_id,v_group.employee_id,v_group.entries);
 END LOOP;
 RETURN v_completed;
END
$function$;

REVOKE ALL ON FUNCTION public.p6one_hr_skill_matrix_write_access(uuid,uuid[]),
 public.p6one_hr_skill_matrix_save_targets(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_skill_matrix_write_access(uuid,uuid[]),
 public.p6one_hr_skill_matrix_save_targets(uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
