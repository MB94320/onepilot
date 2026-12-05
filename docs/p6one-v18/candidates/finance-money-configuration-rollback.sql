-- Disable just this surface after the BFR rollback. Keep the dated source,
-- history, RLS policy, and immutable trigger for a controlled restoration.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
REVOKE ALL ON TABLE public.p6_money_configuration_versions FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.p6_money_configuration_command(uuid,uuid,text,text,integer,jsonb,uuid,text),
 public.p6_money_reporting_context(uuid,text,text,uuid,date) FROM PUBLIC,anon,authenticated,service_role;
REVOKE EXECUTE ON FUNCTION p6one_session_read.money_configuration_aal2() FROM authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
