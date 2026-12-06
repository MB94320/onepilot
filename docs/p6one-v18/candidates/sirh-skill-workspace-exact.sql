BEGIN;
SET LOCAL lock_timeout='3s';

DO $precondition$
BEGIN
 IF to_regprocedure('public.p6one_hr_skills_workspace(uuid)') IS NOT NULL
 OR to_regprocedure('public.p6one_hr_skill_record_access(uuid,uuid,text)') IS NULL
 OR NOT EXISTS (SELECT 1 FROM public.canonical_scope_registry WHERE scope_key='resources.skills' AND resource_bound)
 OR NOT EXISTS (SELECT 1 FROM public.canonical_role_registry WHERE role_key='hr_responsible' AND NOT platform_role) THEN
   RAISE EXCEPTION 'SIRH_SKILLS_WORKSPACE_PRECONDITIONS';
 END IF;
END
$precondition$;

CREATE FUNCTION public.p6one_hr_skills_workspace(p_organization_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog SET row_security=off
AS $function$
DECLARE
 v_people jsonb;
 v_catalog jsonb;
BEGIN
 IF p_organization_id IS NULL OR auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 OR public.current_organization_role(p_organization_id) IS DISTINCT FROM 'hr_responsible'
 OR public.p6one_authorize(p_organization_id,'resources','READ','resources.skills',p_organization_id) IS NOT TRUE THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='SIRH_SKILLS_WORKSPACE_DENIED';
 END IF;

 SELECT coalesce(jsonb_agg(to_jsonb(person) ORDER BY person.id),'[]') INTO v_people
 FROM (
   SELECT e.id,e.employee_number,
     nullif(concat_ws(' ',nullif(btrim(e.first_name),''),nullif(btrim(e.last_name),'')),'') AS full_name
   FROM public.hr_employees e
   WHERE e.organization_id=p_organization_id AND e.is_active
     AND EXISTS (SELECT 1 FROM public.hr_employee_skills a
      WHERE a.organization_id=e.organization_id AND a.employee_id=e.id AND a.archived_at IS NULL)
     AND public.p6one_hr_skill_record_access(p_organization_id,e.id,'READ') IS TRUE
   ORDER BY e.id LIMIT 501
 ) person;
 SELECT coalesce(jsonb_agg(to_jsonb(skill) ORDER BY skill.family,skill.category,skill.name,skill.id),'[]') INTO v_catalog
 FROM (
   SELECT c.id,c.code,c.name,c.family,c.category,c.description,c.criticality,c.chapter_code,c.subchapter_code,
     c.level_expectations,c.level_evidence,c.is_active,c.archived_at,c.updated_at
   FROM public.hr_skill_catalog c WHERE c.organization_id=p_organization_id
   ORDER BY c.family,c.category,c.name,c.id LIMIT 1001
 ) skill;
 IF jsonb_array_length(v_people)>500 OR jsonb_array_length(v_catalog)>1000 THEN
   RAISE EXCEPTION USING ERRCODE='54000',MESSAGE='SIRH_SKILLS_WORKSPACE_INCOMPLETE';
 END IF;
 RETURN jsonb_build_object('organizationId',p_organization_id,'employees',v_people,'catalog',v_catalog);
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_skills_workspace(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_skills_workspace(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
