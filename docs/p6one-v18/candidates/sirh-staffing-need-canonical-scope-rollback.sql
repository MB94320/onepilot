BEGIN;
DROP TRIGGER audit_project_staffing_need_skills ON public.project_staffing_need_skills;
DROP POLICY hr_staffing_need_canonical_skill_reconcile ON public.project_staffing_need_skills;
DROP POLICY hr_staffing_need_update ON public.project_staffing_needs;
ALTER POLICY demo_nexa_staffing_insert ON public.project_staffing_need_skills
WITH CHECK (((organization_id = 'd3600000-0000-4000-8002-000000000000'::uuid) AND p6one_authorize(organization_id, 'resources'::text, 'READ'::text) AND p6one_authorize(organization_id, 'projects'::text, 'READ'::text, 'project'::text, '0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid) AND p6one_authorize(organization_id, 'resources'::text, 'WRITE'::text) AND (staffing_need_id = '74a48d22-bd6c-43aa-8b0b-596237b77762'::uuid) AND (canonical_skill_id = 'edd1c338-e65e-403d-81c7-790bc69fe810'::uuid) AND (required_level = 2) AND (EXISTS ( SELECT
   FROM project_staffing_needs n
  WHERE ((n.id = '74a48d22-bd6c-43aa-8b0b-596237b77762'::uuid) AND (n.organization_id = project_staffing_need_skills.organization_id) AND (n.project_id = '0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid))))));
ALTER POLICY demo_nexa_staffing_select ON public.project_staffing_need_skills
USING (((organization_id = 'd3600000-0000-4000-8002-000000000000'::uuid) AND p6one_authorize(organization_id, 'resources'::text, 'READ'::text) AND p6one_authorize(organization_id, 'projects'::text, 'READ'::text, 'project'::text, '0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid) AND (staffing_need_id = '74a48d22-bd6c-43aa-8b0b-596237b77762'::uuid) AND (EXISTS ( SELECT
   FROM project_staffing_needs n
  WHERE ((n.id = '74a48d22-bd6c-43aa-8b0b-596237b77762'::uuid) AND (n.organization_id = project_staffing_need_skills.organization_id) AND (n.project_id = '0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid))))));
ALTER POLICY demo_nexa_staffing_insert ON public.project_staffing_needs
WITH CHECK (((organization_id = 'd3600000-0000-4000-8002-000000000000'::uuid) AND p6one_authorize(organization_id, 'resources'::text, 'READ'::text) AND p6one_authorize(organization_id, 'projects'::text, 'READ'::text, 'project'::text, '0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid) AND p6one_authorize(organization_id, 'resources'::text, 'WRITE'::text) AND (project_id = '0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid) AND (id = '74a48d22-bd6c-43aa-8b0b-596237b77762'::uuid) AND (requested_function_id = '7c8cd828-f394-4262-ab19-a74435f28a33'::uuid) AND (requested_hours = (16)::numeric) AND (staffing_status = 'open'::text) AND (start_date = '2027-03-01'::date) AND (end_date = '2027-03-05'::date)));
ALTER POLICY demo_nexa_staffing_select ON public.project_staffing_needs
USING (((organization_id = 'd3600000-0000-4000-8002-000000000000'::uuid) AND p6one_authorize(organization_id, 'resources'::text, 'READ'::text) AND p6one_authorize(organization_id, 'projects'::text, 'READ'::text, 'project'::text, '0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid) AND (project_id = '0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid) AND (id = '74a48d22-bd6c-43aa-8b0b-596237b77762'::uuid)));
NOTIFY pgrst,'reload schema';
COMMIT;
