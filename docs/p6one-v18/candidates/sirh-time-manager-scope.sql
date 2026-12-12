BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=public,pg_catalog;

DO $guard$
BEGIN
 IF to_regnamespace('p6one_hr_time_scope_v112') IS NOT NULL
 OR (SELECT md5(pg_get_expr(polqual,polrelid)) FROM pg_policy
     WHERE polrelid='public.hr_time_activity_entries'::regclass
       AND polname='rh_time_scoped_select_v112' AND polpermissive) IS DISTINCT FROM 'a6d2d518d88a7f2a73d262563e7d4265'
 OR (SELECT md5(pg_get_expr(polqual,polrelid)) || ':' || md5(pg_get_expr(polwithcheck,polrelid)) FROM pg_policy
     WHERE polrelid='public.hr_time_activity_entries'::regclass
       AND polname='rh_time_scoped_update_v112' AND polpermissive) IS DISTINCT FROM '2377bb1f6354bbe8d12a22ef894649ea:6c89541e5187980b813bdc8234f9a754'
 OR EXISTS (
   SELECT FROM (VALUES
    ('public.p6one_hr_can_decide_time(uuid,uuid,uuid)','cc367404281b75d947dbdbd79019b7d7'),
    ('public.p6one_hr_canonical_time_boundary()','c8996e3682903d490d2c58256bea0e33'),
    ('public.p6one_hr_time_transition_guard()','a46ad142ec6a7163c8501202adf443b9')
   ) expected(signature,body)
   LEFT JOIN pg_proc p ON p.oid=to_regprocedure(expected.signature)
   WHERE p.oid IS NULL OR p.prosecdef OR p.proowner<>'postgres'::regrole::oid
    OR md5(replace(p.prosrc,chr(13),''))<>expected.body
 )
 THEN RAISE EXCEPTION 'RH_TIME_MANAGER_SCOPE_PREREQUISITE_DRIFT'; END IF;
END
$guard$;

CREATE SCHEMA p6one_hr_time_scope_v112 AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA p6one_hr_time_scope_v112 FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_hr_time_scope_v112 TO authenticated;

-- Private, exact tenant/employee predicate. The caller cannot select a manager,
-- return HR rows, read a project or validate their own time through this function.
CREATE FUNCTION p6one_hr_time_scope_v112.is_direct_manager(p_tenant uuid,p_subject uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT (auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
  AND public.is_organization_member(p_tenant)
  AND public.p6one_authorize(p_tenant,'resources','READ')
  AND EXISTS (
   SELECT FROM public.hr_employees subject
   WHERE (subject.organization_id,subject.id)=(p_tenant,p_subject)
    AND subject.manager_employee_id=public.current_hr_employee_id(p_tenant)
    AND subject.user_id IS DISTINCT FROM auth.uid()
  )) IS TRUE;
$fn$;
ALTER FUNCTION p6one_hr_time_scope_v112.is_direct_manager(uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION p6one_hr_time_scope_v112.is_direct_manager(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_hr_time_scope_v112.is_direct_manager(uuid,uuid) TO authenticated;

ALTER POLICY rh_time_scoped_select_v112 ON public.hr_time_activity_entries
 USING ((((auth.jwt() ->> 'aal'::text) = 'aal2'::text) AND is_organization_member(organization_id) AND ((employee_id = current_hr_employee_id(organization_id)) OR (status IN ('submitted','approved','rejected')
   AND p6one_hr_time_scope_v112.is_direct_manager(organization_id,employee_id)
   AND (canonical_project_id IS NULL OR public.p6one_authorize(organization_id,'projects','READ','project',canonical_project_id))) OR (EXISTS ( SELECT
   FROM hr_employees e
  WHERE (((e.organization_id = hr_time_activity_entries.organization_id) AND (e.id = hr_time_activity_entries.employee_id)) AND (e.manager_employee_id = current_hr_employee_id(hr_time_activity_entries.organization_id)) AND ((hr_time_activity_entries.canonical_project_id IS NULL) OR p6one_authorize(hr_time_activity_entries.organization_id, 'projects'::text, 'READ'::text, 'project'::text, hr_time_activity_entries.canonical_project_id))))) OR (EXISTS ( SELECT
   FROM organization_members m
  WHERE ((m.organization_id = hr_time_activity_entries.organization_id) AND (m.user_id = auth.uid()) AND (m.status = 'active'::text) AND (lower(btrim(m.role)) = ANY (ARRAY['owner'::text, 'admin'::text, 'rh'::text, 'direction'::text]))))))));

CREATE OR REPLACE FUNCTION public.p6one_hr_can_decide_time(p_org uuid, p_employee uuid, p_project uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND public.p6one_authorize(p_org,'resources','READ')
    AND public.p6one_authorize(p_org,'resources','WRITE')
    AND public.p6one_authorize(p_org,'resources','VALIDATE')
    AND (p_project IS NULL OR public.p6one_authorize(p_org,'projects','READ','project',p_project))
    AND (p6one_hr_time_scope_v112.is_direct_manager(p_org,p_employee) OR EXISTS (
      SELECT 1 FROM public.hr_employees employee
      WHERE employee.organization_id=p_org AND employee.id=p_employee
        AND employee.user_id IS DISTINCT FROM auth.uid()
        AND (employee.manager_employee_id=public.current_hr_employee_id(p_org)
          OR EXISTS (
            SELECT 1 FROM public.organization_members membership
            WHERE membership.organization_id=p_org AND membership.user_id=auth.uid()
              AND membership.status='active' AND lower(btrim(membership.role)) IN ('owner','admin','rh')
          ))
    ));
$function$;

DO $patch$
DECLARE original text:=replace(pg_get_functiondef('public.p6one_hr_canonical_time_boundary()'::regprocedure),chr(13),'');
before_text constant text:=$old$IF NEW.employee_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_RESOURCE_DENIED'; END IF;$old$;
after_text constant text:=$new$IF NEW.employee_id IS NULL OR (
  NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id)
  AND (TG_OP<>'UPDATE' OR public.p6one_hr_can_decide_time(OLD.organization_id,OLD.employee_id,OLD.canonical_project_id) IS NOT TRUE)
 ) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_RESOURCE_DENIED'; END IF;$new$;
BEGIN
 IF position(before_text IN original)=0 THEN RAISE EXCEPTION 'RH_TIME_BOUNDARY_SUBJECT_DRIFT'; END IF;
 EXECUTE replace(original,before_text,after_text);
END
$patch$;

COMMIT;
