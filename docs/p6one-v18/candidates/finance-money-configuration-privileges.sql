-- Run inside the canonical installation transaction, before COMMIT.
-- Supabase applies these default privileges to newly created public objects.
REVOKE ALL ON TABLE public.p6_money_configuration_versions FROM service_role;
REVOKE ALL ON FUNCTION public.p6_money_configuration_immutable(),public.p6_money_currency_supported(text),
 public.p6_money_configuration_command(uuid,uuid,text,text,integer,jsonb,uuid,text),
 public.p6_money_reporting_context(uuid,text,text,uuid,date) FROM service_role;
