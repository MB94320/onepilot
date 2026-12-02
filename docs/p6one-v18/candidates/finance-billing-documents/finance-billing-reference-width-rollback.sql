-- Operational rollback. Keep wide references readable and immutable, including
-- BL/BdF acceptance, allocations and PDF snapshots. Keep the high-water marks.
-- Restoring this migration's ceiling later resumes with the next unused number.
BEGIN;
DO $preflight$
BEGIN
 IF to_regprocedure('p6one_billing_drafts.valid_official_reference(text,text)') IS NULL
   OR to_regprocedure('p6one_billing_drafts.billing_reference_ceiling()') IS NULL
 THEN RAISE EXCEPTION 'BILLING_REFERENCE_WIDTH_ROLLBACK_NOT_READY'; END IF;
END
$preflight$;
CREATE OR REPLACE FUNCTION p6one_billing_drafts.billing_reference_ceiling()
RETURNS integer LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT 999
$body$;
COMMIT;
