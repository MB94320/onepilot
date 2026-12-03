-- Disable only the qualified command. Audit and subscription history remain.
-- Execute before rolling back admin-licence-subscription-window.sql.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $rollback$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=
     to_regprocedure('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)'))
     IS DISTINCT FROM '0ceb165dc54960d4e05a11c376d94759'
    OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.p6_admin_manual_subscription_targets()'))
      IS DISTINCT FROM '108205825cc233b8423cf548cc38aad8'
 THEN RAISE EXCEPTION 'ADM18_MANUAL_ASSIGNMENT_ROLLBACK_MISMATCH'; END IF;
END
$rollback$;
DROP FUNCTION public.p6_admin_manual_subscription_targets();
DROP FUNCTION public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text);
COMMIT;