-- Disable receipt application while retaining provider links and event history.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION p6one_commercial.apply_verified_subscription_change(
 uuid,uuid,text,text,timestamptz,uuid,text,uuid,text
);
COMMIT;
