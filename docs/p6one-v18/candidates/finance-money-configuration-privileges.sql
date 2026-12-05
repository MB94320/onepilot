-- Run inside the canonical installation transaction, before COMMIT.
-- Use the same live-session check as the authenticated application surfaces.
CREATE FUNCTION p6one_session_read.money_configuration_aal2() RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN RETURN false; END IF;
 PERFORM p6one_session_read.require_active(false);
 RETURN true;
EXCEPTION WHEN insufficient_privilege THEN
 RETURN false;
END $$;
REVOKE ALL ON FUNCTION p6one_session_read.money_configuration_aal2() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_session_read.money_configuration_aal2() TO authenticated;
CREATE POLICY p6_money_history_aal2 ON public.p6_money_configuration_versions AS RESTRICTIVE
 FOR SELECT TO authenticated USING ((SELECT p6one_session_read.money_configuration_aal2()));

-- Supabase applies these default privileges to newly created public objects.
REVOKE ALL ON TABLE public.p6_money_configuration_versions FROM service_role;
REVOKE ALL ON FUNCTION public.p6_money_configuration_immutable(),public.p6_money_currency_supported(text),
 public.p6_money_configuration_command(uuid,uuid,text,text,integer,jsonb,uuid,text),
 public.p6_money_reporting_context(uuid,text,text,uuid,date) FROM service_role;
