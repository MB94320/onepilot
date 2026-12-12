BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=public,pg_catalog;

-- Restore the member row paths from 20260909000120 only against the observed
-- closed boundary from 20261023060000. Keep the existing RPCs, triggers and ACL.
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_class WHERE oid='public.hr_time_activity_entries'::regclass AND relrowsecurity)
 OR (SELECT array_agg(polname::text ORDER BY polname) FROM pg_policy
     WHERE polrelid='public.hr_time_activity_entries'::regclass) IS DISTINCT FROM
    ARRAY['rh_time_delete_boundary','rh_time_insert_boundary','rh_time_read_boundary','rh_time_update_boundary']
 OR EXISTS(
   SELECT FROM pg_policy p WHERE p.polrelid='public.hr_time_activity_entries'::regclass
    AND (p.polpermissive OR p.polroles<>ARRAY['authenticated'::regrole::oid]
     OR p.polcmd::text<>CASE p.polname
     WHEN 'rh_time_read_boundary' THEN 'r' WHEN 'rh_time_insert_boundary' THEN 'a'
     WHEN 'rh_time_update_boundary' THEN 'w' WHEN 'rh_time_delete_boundary' THEN 'd' END)
 )
 OR EXISTS (
   SELECT FROM (VALUES
    ('rh_time_read_boundary','p6one_authorize(organization_id, ''resources''::text, ''READ''::text)',NULL),
    ('rh_time_insert_boundary',NULL,'p6one_authorize(organization_id, ''resources''::text, ''WRITE''::text)'),
    ('rh_time_update_boundary','p6one_authorize(organization_id, ''resources''::text, ''WRITE''::text)','p6one_authorize(organization_id, ''resources''::text, ''WRITE''::text)'),
    ('rh_time_delete_boundary','p6one_authorize(organization_id, ''resources''::text, ''WRITE''::text)',NULL)
   ) expected(name,qual,check_expr)
   JOIN pg_policies p ON p.schemaname='public' AND p.tablename='hr_time_activity_entries' AND p.policyname=expected.name
   WHERE p.qual IS DISTINCT FROM expected.qual OR p.with_check IS DISTINCT FROM expected.check_expr
 )
 OR EXISTS (
   SELECT FROM (VALUES
    ('public.p6one_hr_save_time_entries(uuid,jsonb)','f230346e2a91717e3365901ed17d47a1',false),
    ('public.p6one_hr_decide_time_entries(uuid,jsonb,text,text,uuid)','c1c31bed1dfeb7764dd35252ce67d7bc',false),
    ('public.p6one_hr_can_decide_time(uuid,uuid,uuid)','cc367404281b75d947dbdbd79019b7d7',false),
    ('public.p6one_hr_canonical_time_boundary()','c8996e3682903d490d2c58256bea0e33',false),
    ('public.p6one_hr_time_transition_guard()','a46ad142ec6a7163c8501202adf443b9',false),
    ('public.p6one_hr_time_audit()','6c22831124a61253a6e223c1255c54b2',true)
   ) expected(signature,body,definer)
   LEFT JOIN pg_proc p ON p.oid=to_regprocedure(expected.signature)
   WHERE p.oid IS NULL OR p.prosecdef IS DISTINCT FROM expected.definer OR p.proowner<>'postgres'::regrole::oid
    OR md5(replace(p.prosrc,chr(13),''))<>expected.body
 )
 THEN RAISE EXCEPTION 'RH_TIME_SCOPE_PREREQUISITE_DRIFT'; END IF;
END
$guard$;

CREATE POLICY rh_time_scoped_select_v112 ON public.hr_time_activity_entries
 AS PERMISSIVE FOR SELECT TO authenticated
 USING (
  auth.jwt()->>'aal'='aal2' AND public.is_organization_member(organization_id)
  AND (
   employee_id=public.current_hr_employee_id(organization_id)
   OR EXISTS (
    SELECT FROM public.hr_employees e
    WHERE (e.organization_id,e.id)=(hr_time_activity_entries.organization_id,hr_time_activity_entries.employee_id)
     AND e.manager_employee_id=public.current_hr_employee_id(hr_time_activity_entries.organization_id)
     AND (hr_time_activity_entries.canonical_project_id IS NULL OR public.p6one_authorize(
      hr_time_activity_entries.organization_id,'projects','READ','project',hr_time_activity_entries.canonical_project_id))
   )
   OR EXISTS (
    SELECT FROM public.organization_members m WHERE m.organization_id=hr_time_activity_entries.organization_id
     AND m.user_id=auth.uid() AND m.status='active' AND lower(btrim(m.role)) IN ('owner','admin','rh','direction')
   )
  )
 );

CREATE POLICY rh_time_self_insert_v112 ON public.hr_time_activity_entries
 AS PERMISSIVE FOR INSERT TO authenticated
 WITH CHECK (
  auth.jwt()->>'aal'='aal2' AND public.is_organization_member(organization_id)
  AND employee_id=public.current_hr_employee_id(organization_id) AND created_by=auth.uid()
  AND status IN ('draft','submitted') AND validation_manager_status=status AND archived_at IS NULL
  AND (canonical_project_id IS NULL OR public.p6one_authorize(organization_id,'projects','READ','project',canonical_project_id))
 );

CREATE POLICY rh_time_scoped_update_v112 ON public.hr_time_activity_entries
 AS PERMISSIVE FOR UPDATE TO authenticated
 USING (
  auth.jwt()->>'aal'='aal2' AND public.is_organization_member(organization_id)
  AND coalesce(status,'draft') NOT IN ('approved','manager_approved')
  AND coalesce(validation_manager_status,'draft')<>'approved'
  AND (
   (employee_id=public.current_hr_employee_id(organization_id)
    AND (status IN ('draft','rejected') OR (status='archived' AND archived_at IS NOT NULL))
    AND (canonical_project_id IS NULL OR public.p6one_authorize(organization_id,'projects','READ','project',canonical_project_id)))
   OR (status IN ('submitted','rejected') AND public.p6one_hr_can_decide_time(organization_id,employee_id,canonical_project_id))
   OR EXISTS (
    SELECT FROM public.organization_members m WHERE m.organization_id=hr_time_activity_entries.organization_id
     AND m.user_id=auth.uid() AND m.status='active' AND lower(btrim(m.role)) IN ('owner','admin','rh')
   )
  )
 )
 WITH CHECK (
  auth.jwt()->>'aal'='aal2' AND public.is_organization_member(organization_id)
  AND (
   (employee_id=public.current_hr_employee_id(organization_id)
    AND status IN ('draft','submitted','rejected','archived')
    AND validation_manager_status IS DISTINCT FROM 'approved'
    AND (canonical_project_id IS NULL OR public.p6one_authorize(organization_id,'projects','READ','project',canonical_project_id)))
   OR (status IN ('submitted','approved','rejected') AND public.p6one_hr_can_decide_time(organization_id,employee_id,canonical_project_id))
   OR EXISTS (
    SELECT FROM public.organization_members m WHERE m.organization_id=hr_time_activity_entries.organization_id
     AND m.user_id=auth.uid() AND m.status='active' AND lower(btrim(m.role)) IN ('owner','admin','rh')
   )
  )
 );

COMMIT;
