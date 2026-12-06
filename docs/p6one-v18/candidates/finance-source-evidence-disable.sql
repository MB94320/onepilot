-- Preserve approved source versions and their private reads. Close all intake and pending evidence.
BEGIN;
CREATE OR REPLACE FUNCTION p6one_finance_closure.source_evidence_enabled() RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT false $$;
COMMIT;
