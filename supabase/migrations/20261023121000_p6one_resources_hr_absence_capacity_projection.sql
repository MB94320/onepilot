BEGIN;
DO $$ BEGIN IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED';END IF;END $$;
-- Staffing/Project may read operational unavailability under canonical tenant
-- Resources/READ without obtaining confidential absence reasons or documents.
-- A private request hidden by RLS must not become a false "available" signal.
CREATE OR REPLACE FUNCTION public.p6one_hr_capacity_absences(p_organization_id uuid,p_employee_id uuid DEFAULT NULL,p_from date DEFAULT NULL,p_to date DEFAULT NULL)
 RETURNS TABLE(id uuid,organization_id uuid,employee_id uuid,status text,reduces_capacity boolean,is_archived boolean,hr_review_is_blocking boolean,start_date date,end_date date,start_period text,end_period text,absence_type_code text,absence_type_name text,absence_category text)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(p_organization_id,'resources','READ') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_CAPACITY_SOURCE_DENIED'; END IF;
 IF p_employee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees e WHERE e.id=p_employee_id AND e.organization_id=p_organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_CAPACITY_SOURCE_DENIED';END IF;
 IF (p_from IS NULL)<>(p_to IS NULL) OR p_to<p_from OR p_to-p_from>3660 THEN RAISE EXCEPTION 'RH_CAPACITY_PERIOD_INVALID'; END IF;
 RETURN QUERY SELECT r.id,r.organization_id,r.employee_id,r.status,t.reduces_capacity,r.is_archived,t.hr_review_is_blocking,r.start_date,r.end_date,r.start_period,r.end_period,NULL::text,'Indisponibilité validée'::text,NULL::text
 FROM public.hr_absence_requests r JOIN public.hr_absence_types t ON t.id=r.absence_type_id AND t.organization_id=r.organization_id
 WHERE r.organization_id=p_organization_id AND (p_employee_id IS NULL OR r.employee_id=p_employee_id) AND t.reduces_capacity
 AND (r.status='approved' OR r.status='manager_approved' AND NOT t.hr_review_is_blocking)
 AND (p_from IS NULL OR r.end_date>=p_from AND r.start_date<=p_to)
 ORDER BY r.start_date,r.id LIMIT 1001;
END $$;
ALTER FUNCTION public.p6one_hr_capacity_absences(uuid,uuid,date,date) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_capacity_absences(uuid,uuid,date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6one_hr_capacity_absences(uuid,uuid,date,date) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
