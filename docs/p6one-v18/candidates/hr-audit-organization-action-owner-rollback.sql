-- Disable assignment and search. Preserve owners, source links, QMS events and existing protections.
BEGIN;
SET LOCAL ROLE postgres;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_audit_action_assign(uuid,uuid,uuid,timestamptz,uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_audit_action_owner_choices(uuid,uuid,uuid,text) FROM authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
