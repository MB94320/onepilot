-- Remove the commands. Preserve company classification and its audit history for reinstallation.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_set_company_classification(uuid,uuid,text,text,uuid);
DROP FUNCTION public.p6_admin_company_classification(uuid);
DROP FUNCTION p6one_admin_company_classification.record_entry(uuid,uuid,text,text,uuid);
DROP FUNCTION p6one_admin_company_classification.read_entry(uuid);
DROP FUNCTION p6one_admin_company_classification.current_entry(uuid);
DROP FUNCTION p6one_admin_company_classification.require_scope(uuid);
DROP SCHEMA p6one_admin_company_classification;
NOTIFY pgrst,'reload schema';
COMMIT;
