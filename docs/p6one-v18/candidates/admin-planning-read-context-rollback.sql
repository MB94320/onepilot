BEGIN;
DROP FUNCTION public.p6_planning_read_context(uuid,uuid);
NOTIFY pgrst,'reload schema';
COMMIT;