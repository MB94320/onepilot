BEGIN;
SET LOCAL lock_timeout='3s';

DO $precondition$
BEGIN
 IF NOT EXISTS (
   SELECT FROM pg_proc p WHERE oid=to_regprocedure('public.create_hr_employee_with_contract(jsonb,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text)')
    AND p.prosecdef AND pg_get_userbyid(p.proowner)='postgres'
    AND md5(btrim(replace(p.prosrc,E'\r\n',E'\n'),E'\n'))='6953d7815f2aefe54e8794647275e433'
 ) OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
 OR to_regprocedure('public.p6one_hr_resource_creation_references(uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'RH_CREATE_REFERENCES_PRECONDITION'; END IF;
END
$precondition$;

CREATE FUNCTION public.p6one_hr_resource_creation_references(p_organization_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $references$
DECLARE sites jsonb; schedules jsonb;
BEGIN
 -- Mirror the existing DEMO create authority, with a current AAL2 session.
 IF auth.uid() IS NULL OR p_organization_id IS NULL
  OR auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
  OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  OR p6one_session_read.require_active(true) IS NULL
  OR public.p6one_authorize(p_organization_id,'resources','WRITE') IS NOT TRUE
  OR public.has_organization_role(p_organization_id,ARRAY['owner','admin','super_admin','rh','hr','direction']) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_WRITE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.name,row.id),'[]') INTO sites FROM
  (SELECT id,code,name FROM public.hr_sites WHERE organization_id=p_organization_id AND is_active
   ORDER BY name,id LIMIT 1001) row;
 SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.name,row.id),'[]') INTO schedules FROM
  (SELECT id,code,name,schedule_type,weekly_hours,annual_working_days,monday_hours,tuesday_hours,wednesday_hours,
    thursday_hours,friday_hours,saturday_hours,sunday_hours
   FROM public.hr_work_schedules WHERE organization_id=p_organization_id AND is_active
   ORDER BY name,id LIMIT 1001) row;
 IF greatest(jsonb_array_length(sites),jsonb_array_length(schedules))>1000
 THEN RAISE EXCEPTION 'RH_CREATE_REFERENCES_INCOMPLETE' USING ERRCODE='54000'; END IF;
 RETURN jsonb_build_object('organizationId',p_organization_id,'sites',sites,'workSchedules',schedules);
END
$references$;
ALTER FUNCTION public.p6one_hr_resource_creation_references(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_resource_creation_references(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_resource_creation_references(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
