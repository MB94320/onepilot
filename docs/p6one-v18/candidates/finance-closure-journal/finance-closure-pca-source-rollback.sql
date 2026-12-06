-- Stop new anticipatory billing and PCA entries. Keep issued documents, booked
-- amounts, historical facts, and the final-invoice settlement guard.
BEGIN;
CREATE OR REPLACE FUNCTION p6one_billing_drafts.advance_bdf_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$SELECT false$$;
CREATE OR REPLACE FUNCTION p6one_finance_closure.pca_source_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$SELECT false$$;
NOTIFY pgrst,'reload schema';
COMMIT;
