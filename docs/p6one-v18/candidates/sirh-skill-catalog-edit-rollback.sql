BEGIN;
DROP FUNCTION public.p6one_hr_edit_skill_catalog(uuid,uuid,timestamptz,jsonb);
NOTIFY pgrst,'reload schema';
COMMIT;
