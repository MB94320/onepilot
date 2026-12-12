BEGIN;
DO $preflight$
BEGIN
 IF md5(pg_get_functiondef('public.p6one_hr_save_staffing_need(uuid,uuid,timestamptz,jsonb,jsonb)'::regprocedure)) <> 'd0036b4428d367307a9b5bebc0f910ff'
  OR (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename IN ('project_staffing_needs','project_staffing_need_skills'))<>4
  OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.project_staffing_need_skills'::regclass
    AND tgfoid='public.p6one_hr_need_boundary()'::regprocedure AND tgenabled IN ('O','A'))
  THEN RAISE EXCEPTION 'RH_STAFFING_POLICY_PRECONDITION_CHANGED';
 END IF;
END
$preflight$;

-- Reuse the current invoker command and the row guards. A project attached to
-- a need is always checked independently from the tenant-level HR authority.
ALTER POLICY demo_nexa_staffing_select ON public.project_staffing_needs
 USING (auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
 AND public.p6one_authorize(organization_id,'resources','READ','tenant',NULL)
 AND public.p6one_authorize(organization_id,'projects','READ','project',project_id));
ALTER POLICY demo_nexa_staffing_insert ON public.project_staffing_needs
 WITH CHECK (auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
 AND public.p6one_authorize(organization_id,'resources','READ','tenant',NULL)
 AND public.p6one_authorize(organization_id,'projects','READ','project',project_id)
 AND public.p6one_authorize(organization_id,'resources','WRITE','tenant',NULL));
CREATE POLICY hr_staffing_need_update ON public.project_staffing_needs FOR UPDATE TO authenticated
 USING (auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
 AND public.p6one_authorize(organization_id,'resources','READ','tenant',NULL)
 AND public.p6one_authorize(organization_id,'projects','READ','project',project_id)
 AND public.p6one_authorize(organization_id,'resources','WRITE','tenant',NULL))
 WITH CHECK (auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
 AND public.p6one_authorize(organization_id,'resources','READ','tenant',NULL)
 AND public.p6one_authorize(organization_id,'projects','READ','project',project_id)
 AND public.p6one_authorize(organization_id,'resources','WRITE','tenant',NULL));

ALTER POLICY demo_nexa_staffing_select ON public.project_staffing_need_skills
 USING (auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
 AND EXISTS (SELECT 1 FROM public.project_staffing_needs n
   WHERE n.organization_id=project_staffing_need_skills.organization_id
     AND n.id=project_staffing_need_skills.staffing_need_id
     AND public.p6one_authorize(n.organization_id,'resources','READ','tenant',NULL)
     AND public.p6one_authorize(n.organization_id,'projects','READ','project',n.project_id)));
ALTER POLICY demo_nexa_staffing_insert ON public.project_staffing_need_skills
 WITH CHECK (auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
 AND EXISTS (SELECT 1 FROM public.project_staffing_needs n
   WHERE n.organization_id=project_staffing_need_skills.organization_id
     AND n.id=project_staffing_need_skills.staffing_need_id
     AND public.p6one_authorize(n.organization_id,'resources','READ','tenant',NULL)
     AND public.p6one_authorize(n.organization_id,'projects','READ','project',n.project_id))
 AND canonical_skill_id IS NOT NULL
 AND public.p6one_authorize(organization_id,'resources','WRITE','tenant',NULL));
CREATE POLICY hr_staffing_need_canonical_skill_reconcile ON public.project_staffing_need_skills FOR DELETE TO authenticated
 USING (auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
 AND EXISTS (SELECT 1 FROM public.project_staffing_needs n
   WHERE n.organization_id=project_staffing_need_skills.organization_id
     AND n.id=project_staffing_need_skills.staffing_need_id
     AND public.p6one_authorize(n.organization_id,'resources','READ','tenant',NULL)
     AND public.p6one_authorize(n.organization_id,'projects','READ','project',n.project_id))
 AND canonical_skill_id IS NOT NULL
 AND public.p6one_authorize(organization_id,'resources','WRITE','tenant',NULL));

CREATE TRIGGER audit_project_staffing_need_skills
AFTER INSERT OR UPDATE OR DELETE ON public.project_staffing_need_skills
FOR EACH ROW EXECUTE FUNCTION public.log_project_staffing_audit_event('staffing_need_skill');
NOTIFY pgrst,'reload schema';
COMMIT;
