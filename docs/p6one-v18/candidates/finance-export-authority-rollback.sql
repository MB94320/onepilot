BEGIN;
DO $snapshot_guard$
DECLARE
 original text := pg_get_functiondef(to_regprocedure('p6one_billing_drafts.read_bl_snapshot(uuid,uuid)'));
 candidate constant text := $guard$p6one_finance_period.exact_bl_export_allowed(p_tenant,p_id) IS NOT TRUE$guard$;
 legacy constant text := $guard$public.p6one_authorize(p_tenant,'finance','EXPORT') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.billing','export') IS NOT TRUE$guard$;
BEGIN
 IF original IS NULL OR (length(original)-length(replace(original,candidate,'')))<>length(candidate) THEN
   RAISE EXCEPTION 'BILLING_BL_EXPORT_CONTRACT_CHANGED';
 END IF;
 EXECUTE replace(original,candidate,legacy);
END
$snapshot_guard$;
DROP FUNCTION public.p6one_finance_bl_export_authorized(uuid,uuid);
DROP FUNCTION p6one_finance_period.exact_bl_export_allowed(uuid,uuid);
COMMIT;
