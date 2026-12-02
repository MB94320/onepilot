-- Re-enable wider issuance after the operational rollback. The original
-- forward migration and widened read dialect must already be in place.
BEGIN;
DO $preflight$
BEGIN
 IF to_regprocedure('p6one_billing_drafts.valid_official_reference(text,text)') IS NULL
   OR to_regprocedure('p6one_billing_drafts.billing_reference_ceiling()') IS NULL
   OR NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='p6one_billing_drafts.issued_references'::regclass
      AND conname='billing_document_official_reference_width' AND convalidated)
 THEN RAISE EXCEPTION 'BILLING_REFERENCE_WIDTH_RESUME_NOT_READY'; END IF;
END
$preflight$;
CREATE OR REPLACE FUNCTION p6one_billing_drafts.billing_reference_ceiling()
RETURNS integer LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT 2147483647
$body$;
COMMIT;
