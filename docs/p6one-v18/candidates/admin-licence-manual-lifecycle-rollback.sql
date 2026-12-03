-- Withdraw the command while retaining all existing contract revisions and audit.
BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_manual_subscription_lifecycle_targets();
DROP FUNCTION public.p6_admin_manual_subscription_transition(uuid,uuid,text,timestamptz,text);
COMMIT;
