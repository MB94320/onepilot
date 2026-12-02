-- Disposable fixture for the tracked period-command contract.
CREATE TABLE public.platform_access_grants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid,user_id uuid,employee_id uuid,module_key text,effect text,status text,
 archived_at timestamptz,suspended_at timestamptz,starts_at timestamptz,ends_at timestamptz,
 submodule_keys text[],justification text
);
CREATE TABLE public.project_financial_periods (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, amount numeric NOT NULL
);
ALTER TABLE public.project_financial_periods ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_period_access ON public.project_financial_periods
 FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_financial_periods TO authenticated;
CREATE FUNCTION p6one_finance_period.command(
 p_organization_id uuid,p_project_id uuid,p_operation text,p_period_start date,p_values jsonb,
 p_record_id uuid DEFAULT NULL,p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $body$
 SELECT jsonb_build_object('id',p_project_id,'operation',p_operation,'recordId',p_record_id,'values',p_values)
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz) TO authenticated;
CREATE FUNCTION public.p6_finance_period_command(
 p_organization_id uuid,p_project_id uuid,p_operation text,p_period_start date,p_values jsonb,
 p_record_id uuid DEFAULT NULL,p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_finance_period.command(p_organization_id,p_project_id,p_operation,p_period_start,p_values,p_record_id,p_expected_updated_at)
$body$;
REVOKE ALL ON FUNCTION public.p6_finance_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.p6_finance_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz) TO authenticated;
