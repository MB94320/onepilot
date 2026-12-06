-- Disable only new supplier attestations and postings. Preserve historic purchase rows and extournes.
BEGIN;
CREATE OR REPLACE FUNCTION p6one_finance_closure.purchase_ingestion_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT false $$;
COMMIT;
