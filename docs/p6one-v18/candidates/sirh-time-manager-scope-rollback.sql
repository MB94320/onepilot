BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=public,pg_catalog;

DO $patch$
DECLARE original text:=replace(pg_get_functiondef('public.p6one_hr_canonical_time_boundary()'::regprocedure),chr(13),'');
before_text constant text:=$old$IF NEW.employee_id IS NULL OR (
  NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id)
  AND (TG_OP<>'UPDATE' OR public.p6one_hr_can_decide_time(OLD.organization_id,OLD.employee_id,OLD.canonical_project_id) IS NOT TRUE)
 ) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_RESOURCE_DENIED'; END IF;$old$;
after_text constant text:=$new$IF NEW.employee_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_RESOURCE_DENIED'; END IF;$new$;
BEGIN
 IF position(before_text IN original)=0 THEN RAISE EXCEPTION 'RH_TIME_BOUNDARY_SUBJECT_DRIFT'; END IF;
 EXECUTE replace(original,before_text,after_text);
 IF (SELECT md5(replace(prosrc,chr(13),'')) FROM pg_proc WHERE oid='public.p6one_hr_canonical_time_boundary()'::regprocedure)
    IS DISTINCT FROM 'c8996e3682903d490d2c58256bea0e33'
 THEN RAISE EXCEPTION 'RH_TIME_BOUNDARY_BODY_ROLLBACK_DRIFT'; END IF;
END
$patch$;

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
    AND EXISTS (
      SELECT 1 FROM public.hr_employees employee
      WHERE employee.organization_id=p_org AND employee.id=p_employee
        AND employee.user_id IS DISTINCT FROM auth.uid()
        AND (employee.manager_employee_id=public.current_hr_employee_id(p_org)
          OR EXISTS (
            SELECT 1 FROM public.organization_members membership
            WHERE membership.organization_id=p_org AND membership.user_id=auth.uid()
              AND membership.status='active' AND lower(btrim(membership.role)) IN ('owner','admin','rh')
          ))
    );
$function$;

ALTER POLICY rh_time_scoped_select_v112 ON public.hr_time_activity_entries
 USING ((((auth.jwt() ->> 'aal'::text) = 'aal2'::text) AND is_organization_member(organization_id) AND ((employee_id = current_hr_employee_id(organization_id)) OR (EXISTS ( SELECT
   FROM hr_employees e
  WHERE (((e.organization_id = hr_time_activity_entries.organization_id) AND (e.id = hr_time_activity_entries.employee_id)) AND (e.manager_employee_id = current_hr_employee_id(hr_time_activity_entries.organization_id)) AND ((hr_time_activity_entries.canonical_project_id IS NULL) OR p6one_authorize(hr_time_activity_entries.organization_id, 'projects'::text, 'READ'::text, 'project'::text, hr_time_activity_entries.canonical_project_id))))) OR (EXISTS ( SELECT
   FROM organization_members m
  WHERE ((m.organization_id = hr_time_activity_entries.organization_id) AND (m.user_id = auth.uid()) AND (m.status = 'active'::text) AND (lower(btrim(m.role)) = ANY (ARRAY['owner'::text, 'admin'::text, 'rh'::text, 'direction'::text]))))))));

DROP FUNCTION p6one_hr_time_scope_v112.is_direct_manager(uuid,uuid);
DROP SCHEMA p6one_hr_time_scope_v112;

COMMIT;
