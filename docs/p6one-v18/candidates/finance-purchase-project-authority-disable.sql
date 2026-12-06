-- Disable only the project offer path and preserve evidence, entries and audit.
BEGIN;
CREATE OR REPLACE FUNCTION p6one_finance_closure.purchase_project_offer_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT false $$;
COMMIT;
