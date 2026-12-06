BEGIN;
DROP FUNCTION IF EXISTS public.p6one_hr_amendment_ged_context(uuid,uuid,uuid);
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
-- Preserve recorded amendments and their effective intervals. Only close new registrations.
CREATE OR REPLACE FUNCTION public.p6one_hr_record_contract_amendment(
 p_organization_id uuid,p_employee_id uuid,p_contract_id uuid,p_expected_updated_at timestamptz,p_amendment_id uuid,
 p_effective_on date,p_activity_rate numeric,p_days jsonb,p_document_id uuid,p_version_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $disabled$
BEGIN
 RAISE EXCEPTION 'RH_AMENDMENT_DISABLED' USING ERRCODE='42501';
END
$disabled$;
NOTIFY pgrst,'reload schema';
COMMIT;
