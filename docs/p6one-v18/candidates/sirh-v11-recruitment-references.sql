-- P6ONE SIRH V11, projection en lecture des seules références utiles au recrutement.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $precondition$
BEGIN
 IF to_regprocedure('public.p6one_hr_recruitment_references(uuid)') IS NOT NULL OR NOT EXISTS(
  SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.p6one_hr_recruitment_can_read(uuid)')
   AND p.prosecdef AND p.proowner='postgres'::regrole AND p.prorettype='boolean'::regtype
   AND md5(replace(p.prosrc,chr(13),''))='ac5099d2e20a5eeb25638a4da35fb67d'
 ) THEN RAISE EXCEPTION 'SIRH_RECRUITMENT_REFERENCE_AUTHORITY_MISMATCH'; END IF;
END
$precondition$;

CREATE FUNCTION public.p6one_hr_recruitment_references(p_organization_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE employees jsonb; contracts jsonb; onboarding jsonb;
BEGIN
 IF p_organization_id IS NULL OR public.p6one_hr_recruitment_can_read(p_organization_id) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_RECRUITMENT_DENIED' USING ERRCODE='42501'; END IF;

 SELECT coalesce(jsonb_agg(to_jsonb(reference) ORDER BY reference.id),'[]') INTO employees
 FROM (SELECT e.id,e.employee_number,nullif(concat_ws(' ',nullif(btrim(e.first_name),''),nullif(btrim(e.last_name),'')),'') AS full_name
   FROM public.hr_employees e WHERE e.organization_id=p_organization_id ORDER BY e.id LIMIT 10001) reference;

 SELECT coalesce(jsonb_agg(to_jsonb(reference) ORDER BY reference.id),'[]') INTO contracts
 FROM (SELECT c.id,c.employee_id,c.start_date,c.end_date,c.probation_start_date,c.probation_end_date,c.status
   FROM public.hr_employee_contracts c JOIN public.hr_employees e ON (e.organization_id,e.id)=(c.organization_id,c.employee_id)
   WHERE c.organization_id=p_organization_id AND c.status IN ('signed','active') ORDER BY c.id LIMIT 10001) reference;

 SELECT coalesce(jsonb_agg(to_jsonb(reference) ORDER BY reference.id),'[]') INTO onboarding
 FROM (SELECT p.id,p.employee_id,p.start_date,p.target_end_date AS end_date,p.status,p.archived_at
   FROM public.hr_onboarding_plans p JOIN public.hr_employees e ON (e.organization_id,e.id)=(p.organization_id,p.employee_id)
   WHERE p.organization_id=p_organization_id AND p.archived_at IS NULL AND p.status NOT IN ('cancelled','archived')
   ORDER BY p.id LIMIT 10001) reference;

 IF greatest(jsonb_array_length(employees),jsonb_array_length(contracts),jsonb_array_length(onboarding))>10000
 THEN RAISE EXCEPTION 'RH_RECRUITMENT_REFERENCES_INCOMPLETE' USING ERRCODE='54000'; END IF;
 RETURN jsonb_build_object('organizationId',p_organization_id,'employees',employees,'contracts',contracts,'onboarding',onboarding);
END
$body$;
ALTER FUNCTION public.p6one_hr_recruitment_references(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_recruitment_references(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_recruitment_references(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
