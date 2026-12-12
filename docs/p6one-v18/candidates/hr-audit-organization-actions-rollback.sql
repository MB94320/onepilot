-- Conserve corrective actions, source links, QMS events and RLS.
BEGIN;
SET LOCAL ROLE postgres;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_audit_action_create(uuid,uuid,uuid,integer,uuid,text,date,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_audit_actions_read(uuid,uuid) FROM authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
