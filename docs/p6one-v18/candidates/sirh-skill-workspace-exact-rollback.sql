BEGIN;
DROP FUNCTION public.p6one_hr_skills_workspace(uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
