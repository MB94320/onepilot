-- Authorized local delta: no legacy remapping, role/grant/policy change or production activation.
BEGIN;
ALTER TABLE public.hr_employee_skills ADD COLUMN canonical_skill_id uuid REFERENCES public.hr_skill_catalog(id) ON DELETE RESTRICT;
ALTER TABLE public.hr_employee_skills ALTER COLUMN skill_id DROP NOT NULL;
ALTER TABLE public.hr_employee_skills ADD CONSTRAINT hr_employee_skills_reference_source_check CHECK (num_nonnulls(skill_id,canonical_skill_id)=1);
ALTER TABLE public.hr_employee_skills ADD CONSTRAINT hr_employee_skills_canonical_key UNIQUE(organization_id,employee_id,canonical_skill_id);
CREATE INDEX hr_employee_skills_canonical_skill_idx ON public.hr_employee_skills(canonical_skill_id) WHERE canonical_skill_id IS NOT NULL;
COMMENT ON COLUMN public.hr_employee_skills.canonical_skill_id IS 'Explicit canonical catalogue reference. Legacy skill_id is retained, never inferred or remapped.';
CREATE FUNCTION public.check_employee_skill_reference_scope() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.hr_employees e WHERE e.id=NEW.employee_id AND e.organization_id=NEW.organization_id) THEN
  RAISE EXCEPTION 'RESOURCE_TENANT_MISMATCH' USING ERRCODE='23514';
 END IF;
 IF NEW.canonical_skill_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_skill_catalog s WHERE s.id=NEW.canonical_skill_id AND s.organization_id=NEW.organization_id) THEN
  RAISE EXCEPTION 'SKILL_TENANT_MISMATCH' USING ERRCODE='23514';
 END IF;
 IF NEW.skill_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_skills s WHERE s.id=NEW.skill_id AND s.organization_id=NEW.organization_id) THEN
  RAISE EXCEPTION 'LEGACY_SKILL_TENANT_MISMATCH' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.check_employee_skill_reference_scope() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER check_employee_skill_reference_scope BEFORE INSERT OR UPDATE ON public.hr_employee_skills
FOR EACH ROW EXECUTE FUNCTION public.check_employee_skill_reference_scope();
-- Existing RLS and auditing remain authoritative. Trigger is INVOKER, never a bypass.
COMMIT;
