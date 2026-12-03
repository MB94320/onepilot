-- Run after removal of all consumers installed with the object-scope guard.
-- RESTRICT preserves unrelated functions and all business records.
BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION p6one_billing_drafts.finance_billing_objects_allowed(uuid,text,uuid,uuid[],uuid[]) RESTRICT;
COMMIT;
