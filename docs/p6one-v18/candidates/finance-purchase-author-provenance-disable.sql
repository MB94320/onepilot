-- Close only the author reference path. Retain the document, audit and accounting provenance.
BEGIN;
CREATE OR REPLACE FUNCTION p6one_finance_closure.purchase_author_reference_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT false $$;
COMMIT;
