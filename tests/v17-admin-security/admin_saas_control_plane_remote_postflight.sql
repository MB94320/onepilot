SELECT current_setting('server_version') AS postgres_version;

SELECT
  to_regclass('public.platform_plans') IS NOT NULL AS platform_plans,
  to_regclass('public.platform_plan_versions') IS NOT NULL AS platform_plan_versions,
  to_regclass('public.platform_subscriptions') IS NOT NULL AS platform_subscriptions,
  to_regclass('public.account_privacy_requests') IS NOT NULL AS account_privacy_requests,
  to_regprocedure('public.manage_platform_plan(uuid,text,text,text,text,text,numeric,numeric,integer,integer,jsonb,jsonb,boolean,integer,text)') IS NOT NULL AS manage_plan_rpc,
  to_regprocedure('public.assign_platform_subscription(uuid,uuid,text,text,timestamp with time zone,timestamp with time zone,timestamp with time zone,text)') IS NOT NULL AS assign_subscription_rpc,
  to_regprocedure('public.submit_account_privacy_request(uuid,text,text)') IS NOT NULL AS privacy_request_rpc;

SELECT relname, relrowsecurity, relforcerowsecurity
FROM pg_class
WHERE oid IN (
  'public.platform_plans'::regclass,
  'public.platform_plan_versions'::regclass,
  'public.platform_subscriptions'::regclass,
  'public.account_privacy_requests'::regclass
)
ORDER BY relname;

SELECT
  has_table_privilege('authenticated','public.platform_plans','SELECT') AS authenticated_plan_read,
  has_table_privilege('authenticated','public.platform_plans','INSERT,UPDATE,DELETE') AS authenticated_plan_direct_write,
  has_function_privilege('authenticated','public.manage_platform_plan(uuid,text,text,text,text,text,numeric,numeric,integer,integer,jsonb,jsonb,boolean,integer,text)','EXECUTE') AS authenticated_plan_rpc,
  has_function_privilege('anon','public.manage_platform_plan(uuid,text,text,text,text,text,numeric,numeric,integer,integer,jsonb,jsonb,boolean,integer,text)','EXECUTE') AS anon_plan_rpc,
  has_function_privilege('authenticated','public.assign_platform_subscription(uuid,uuid,text,text,timestamp with time zone,timestamp with time zone,timestamp with time zone,text)','EXECUTE') AS authenticated_subscription_rpc,
  has_function_privilege('anon','public.assign_platform_subscription(uuid,uuid,text,text,timestamp with time zone,timestamp with time zone,timestamp with time zone,text)','EXECUTE') AS anon_subscription_rpc;

SELECT
  (SELECT count(*) FROM public.platform_plans) AS plans,
  (SELECT count(*) FROM public.platform_plan_versions) AS plan_versions,
  (SELECT count(*) FROM public.platform_subscriptions) AS subscriptions,
  (SELECT count(*) FROM public.account_privacy_requests) AS privacy_requests;

SELECT
  current_setting('server_version') AS postgres_version,
  to_regclass('public.platform_plans') IS NOT NULL AS platform_plans,
  to_regclass('public.platform_plan_versions') IS NOT NULL AS platform_plan_versions,
  to_regclass('public.platform_subscriptions') IS NOT NULL AS platform_subscriptions,
  to_regclass('public.account_privacy_requests') IS NOT NULL AS account_privacy_requests,
  to_regprocedure('public.manage_platform_plan(uuid,text,text,text,text,text,numeric,numeric,integer,integer,jsonb,jsonb,boolean,integer,text)') IS NOT NULL AS manage_plan_rpc,
  to_regprocedure('public.assign_platform_subscription(uuid,uuid,text,text,timestamp with time zone,timestamp with time zone,timestamp with time zone,text)') IS NOT NULL AS assign_subscription_rpc,
  to_regprocedure('public.submit_account_privacy_request(uuid,text,text)') IS NOT NULL AS privacy_request_rpc,
  to_regprocedure('public.get_account_subscription_summary(uuid)') IS NOT NULL AS account_subscription_summary_rpc,
  (SELECT bool_and(relrowsecurity AND relforcerowsecurity) FROM pg_class WHERE oid IN ('public.platform_plans'::regclass,'public.platform_plan_versions'::regclass,'public.platform_subscriptions'::regclass,'public.account_privacy_requests'::regclass)) AS all_tables_rls_forced,
  has_table_privilege('authenticated','public.platform_plans','SELECT') AS authenticated_plan_read,
  has_table_privilege('authenticated','public.platform_plans','INSERT,UPDATE,DELETE') AS authenticated_plan_direct_write,
  has_function_privilege('authenticated','public.manage_platform_plan(uuid,text,text,text,text,text,numeric,numeric,integer,integer,jsonb,jsonb,boolean,integer,text)','EXECUTE') AS authenticated_plan_rpc,
  has_function_privilege('anon','public.manage_platform_plan(uuid,text,text,text,text,text,numeric,numeric,integer,integer,jsonb,jsonb,boolean,integer,text)','EXECUTE') AS anon_plan_rpc,
  has_function_privilege('authenticated','public.assign_platform_subscription(uuid,uuid,text,text,timestamp with time zone,timestamp with time zone,timestamp with time zone,text)','EXECUTE') AS authenticated_subscription_rpc,
  has_function_privilege('anon','public.assign_platform_subscription(uuid,uuid,text,text,timestamp with time zone,timestamp with time zone,timestamp with time zone,text)','EXECUTE') AS anon_subscription_rpc,
  has_function_privilege('authenticated','public.get_account_subscription_summary(uuid)','EXECUTE') AS authenticated_summary_rpc,
  has_function_privilege('anon','public.get_account_subscription_summary(uuid)','EXECUTE') AS anon_summary_rpc,
  (SELECT count(*) FROM public.platform_plans) AS plans,
  (SELECT count(*) FROM public.platform_plan_versions) AS plan_versions,
  (SELECT count(*) FROM public.platform_subscriptions) AS subscriptions,
  (SELECT count(*) FROM public.account_privacy_requests) AS privacy_requests;
