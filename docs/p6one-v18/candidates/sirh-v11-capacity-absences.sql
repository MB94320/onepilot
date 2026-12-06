BEGIN;
DO $precondition$
BEGIN
 IF current_setting('p6one.rh_capacity_absence_target',true) IS DISTINCT FROM current_database()
  OR to_regprocedure('public.p6one_hr_capacity_absences(uuid,uuid,date,date)') IS NOT NULL
  OR to_regprocedure('public.p6one_hr_capacity_absences(uuid,uuid,date,date,uuid[])') IS NOT NULL
  OR to_regprocedure('p6one_hr_absence_access_private.context(uuid)') IS NULL
  OR NOT EXISTS (
   SELECT FROM pg_class
   WHERE oid='public.hr_absence_requests'::regclass AND relrowsecurity
  )
 THEN RAISE EXCEPTION 'RH_CAPACITY_ABSENCE_INSTALL_PRECONDITION'; END IF;
END
$precondition$;

CREATE FUNCTION p6one_hr_absence_access_private.capacity_absences(
 p_organization_id uuid,p_employee_id uuid,p_from date,p_to date,p_employee_ids uuid[]
)
RETURNS TABLE(id uuid,organization_id uuid,employee_id uuid,status text,reduces_capacity boolean,
 is_archived boolean,hr_review_is_blocking boolean,start_date date,end_date date,start_period text,
 end_period text,absence_type_code text,absence_type_name text,absence_category text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $capacity$
DECLARE
 scope record;
 ids uuid[];
 source_count integer;
BEGIN
 SELECT * INTO scope FROM p6one_hr_absence_access_private.context(p_organization_id);

 IF (p_from IS NULL)<>(p_to IS NULL)
    OR p_from IS NOT NULL AND (
      NOT isfinite(p_from) OR NOT isfinite(p_to) OR p_from<DATE '1900-01-01'
      OR p_to>DATE '9999-12-31' OR p_to<p_from OR p_to-p_from>3660
    )
 THEN RAISE EXCEPTION 'RH_CAPACITY_PERIOD_INVALID' USING ERRCODE='22023'; END IF;

 IF p_employee_id IS NOT NULL AND p_employee_ids IS NOT NULL
    OR p_employee_ids IS NOT NULL AND (
      array_ndims(p_employee_ids) IS DISTINCT FROM 1 OR cardinality(p_employee_ids) NOT BETWEEN 1 AND 200
      OR cardinality(p_employee_ids)<>(SELECT count(DISTINCT value) FROM unnest(p_employee_ids) AS subjects(value))
    )
 THEN RAISE EXCEPTION 'RH_CAPACITY_SUBJECTS_INVALID' USING ERRCODE='22023'; END IF;

 ids:=CASE WHEN p_employee_id IS NOT NULL THEN ARRAY[p_employee_id] ELSE p_employee_ids END;
 -- An unbounded roster cannot truthfully return an empty array for hidden peers.
 IF ids IS NULL AND NOT scope.hr_reader OR ids IS NOT NULL AND (
   SELECT count(*) FROM public.hr_employees e
   WHERE e.organization_id=p_organization_id AND e.id=ANY(ids)
     AND (scope.hr_reader OR e.id=scope.own_employee OR scope.team_reader AND e.manager_employee_id=scope.own_employee)
 )<>cardinality(ids)
 THEN RAISE EXCEPTION 'RH_CAPACITY_SOURCE_DENIED' USING ERRCODE='42501'; END IF;

 IF EXISTS (
   SELECT FROM public.hr_absence_requests r
   LEFT JOIN public.hr_absence_types t ON t.id=r.absence_type_id AND t.organization_id=r.organization_id
   WHERE r.organization_id=p_organization_id AND (ids IS NULL OR r.employee_id=ANY(ids))
     AND (p_from IS NULL OR r.end_date>=p_from AND r.start_date<=p_to)
     AND r.status IN ('approved','manager_approved')
     AND (t.reduces_capacity IS NULL OR t.reduces_capacity AND (
       r.status='manager_approved' AND t.hr_review_is_blocking IS NULL
       OR (r.status='approved' OR t.hr_review_is_blocking IS FALSE) AND (
         r.start_period IS NULL OR r.end_period IS NULL
         OR r.start_period NOT IN ('full_day','morning','afternoon')
         OR r.end_period NOT IN ('full_day','morning','afternoon')
         OR (r.start_date=r.end_date AND r.start_period='afternoon' AND r.end_period='morning')
       )
     ))
 ) THEN RAISE EXCEPTION 'RH_CAPACITY_SOURCE_INCOMPLETE'; END IF;

 -- Only the effective interval survives the projection. Retain archived approvals
 -- as history, normalize final statuses, and collapse identical projected intervals.
 RETURN QUERY
 SELECT DISTINCT NULL::uuid,p_organization_id,r.employee_id,'approved'::text,true,
  NULL::boolean,false,greatest(r.start_date,p_from),least(r.end_date,p_to),
  CASE WHEN r.start_date<p_from THEN 'full_day' ELSE r.start_period END,
  CASE WHEN r.end_date>p_to THEN 'full_day' ELSE r.end_period END,
  NULL::text,NULL::text,NULL::text
 FROM public.hr_absence_requests r
 JOIN public.hr_absence_types t ON t.id=r.absence_type_id AND t.organization_id=r.organization_id
 WHERE r.organization_id=p_organization_id AND (ids IS NULL OR r.employee_id=ANY(ids))
  AND t.reduces_capacity IS TRUE
  AND (r.status='approved' OR r.status='manager_approved' AND t.hr_review_is_blocking IS FALSE)
  AND (p_from IS NULL OR r.end_date>=p_from AND r.start_date<=p_to)
 ORDER BY 3,8,9,10,11 LIMIT 1000;
 GET DIAGNOSTICS source_count = ROW_COUNT;
 IF source_count>=1000 THEN RAISE EXCEPTION 'RH_CAPACITY_SOURCE_LIMIT' USING ERRCODE='54000'; END IF;
END
$capacity$;

CREATE FUNCTION public.p6one_hr_capacity_absences(
 p_organization_id uuid,p_employee_id uuid DEFAULT NULL,p_from date DEFAULT NULL,p_to date DEFAULT NULL,
 p_employee_ids uuid[] DEFAULT NULL
)
RETURNS TABLE(id uuid,organization_id uuid,employee_id uuid,status text,reduces_capacity boolean,
 is_archived boolean,hr_review_is_blocking boolean,start_date date,end_date date,start_period text,
 end_period text,absence_type_code text,absence_type_name text,absence_category text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $capacity$
 SELECT * FROM p6one_hr_absence_access_private.capacity_absences($1,$2,$3,$4,$5)
$capacity$;

REVOKE ALL ON FUNCTION p6one_hr_absence_access_private.capacity_absences(uuid,uuid,date,date,uuid[]),
 public.p6one_hr_capacity_absences(uuid,uuid,date,date,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_hr_absence_access_private.capacity_absences(uuid,uuid,date,date,uuid[]),
 public.p6one_hr_capacity_absences(uuid,uuid,date,date,uuid[]) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
