-- Remove only the read-only projection. Existing commands, grants and audit are preserved.
BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_access_delegation_options_for_object(uuid,uuid,text,uuid);
DROP FUNCTION p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
