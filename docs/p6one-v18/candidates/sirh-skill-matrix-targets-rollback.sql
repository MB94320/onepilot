BEGIN;
DROP FUNCTION public.p6one_hr_skill_matrix_save_targets(uuid,jsonb);
DROP FUNCTION public.p6one_hr_skill_matrix_write_access(uuid,uuid[]);
NOTIFY pgrst,'reload schema';
COMMIT;
