-- Restore the pre-existing source guards without changing evidence, entries or access records.
BEGIN;
CREATE OR REPLACE FUNCTION p6one_finance_closure.source_margins_authority_enabled() RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT false $$;
COMMIT;
