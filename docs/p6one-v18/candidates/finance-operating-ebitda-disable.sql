-- Disable only new preparations and attestations. Preserve evidence and qualified readings.
BEGIN;
CREATE OR REPLACE FUNCTION p6one_finance_closure.operating_statement_enabled() RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT false $$;
COMMIT;
