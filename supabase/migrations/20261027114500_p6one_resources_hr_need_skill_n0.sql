-- Canonical skill levels are N0-N4. Legacy skill references keep their
-- historical storage range; this migration never remaps a legacy requirement.
BEGIN;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.project_staffing_need_skills WHERE canonical_skill_id IS NOT NULL AND required_level NOT BETWEEN 0 AND 4) THEN
  RAISE EXCEPTION 'RH_NEED_CANONICAL_LEVEL_REVIEW_REQUIRED';
 END IF;
END $$;
ALTER TABLE public.project_staffing_need_skills DROP CONSTRAINT project_staffing_need_skills_required_level_check;
ALTER TABLE public.project_staffing_need_skills ADD CONSTRAINT project_staffing_need_skills_required_level_check CHECK (
 (canonical_skill_id IS NOT NULL AND required_level BETWEEN 0 AND 4)
 OR (canonical_skill_id IS NULL AND required_level BETWEEN 1 AND 5)
);
COMMIT;
