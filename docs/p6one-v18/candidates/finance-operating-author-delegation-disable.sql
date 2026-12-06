-- Withdraw the new author offer and return to existing Finance margins authority.
BEGIN;
DO $close$
BEGIN
 IF EXISTS(SELECT FROM public.canonical_access_grants WHERE module_key='finance'
   AND scope_key='finance.operating_statement' AND effect='allow' AND revoked_at IS NULL)
 THEN RAISE EXCEPTION 'FINANCE_OPERATING_REVOKE_AUTHOR_GRANTS_FIRST' USING ERRCODE='PT409'; END IF;
END
$close$;
CREATE OR REPLACE FUNCTION p6one_finance_closure.operating_author_delegate_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT false $$;
COMMIT;
