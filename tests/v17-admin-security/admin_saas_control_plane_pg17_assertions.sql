\set ON_ERROR_STOP on

CREATE OR REPLACE FUNCTION public.test_assert(p_condition boolean,p_message text) RETURNS void
LANGUAGE plpgsql AS $$ BEGIN IF NOT COALESCE(p_condition,false) THEN RAISE EXCEPTION 'ASSERT:%',p_message; END IF; END $$;

SELECT public.test_assert(current_setting('server_version_num')::int BETWEEN 170000 AND 179999,'PostgreSQL 17 required');
SELECT public.test_assert(to_regclass('public.platform_plans') IS NOT NULL,'plan table');
SELECT public.test_assert(to_regclass('public.platform_plan_versions') IS NOT NULL,'version table');
SELECT public.test_assert(to_regclass('public.platform_subscriptions') IS NOT NULL,'subscription table');
SELECT public.test_assert(to_regclass('public.account_privacy_requests') IS NOT NULL,'privacy table');
SELECT public.test_assert(NOT has_table_privilege('authenticated','public.platform_plans','INSERT,UPDATE,DELETE'),'no direct plan mutation');
SELECT public.test_assert(NOT has_function_privilege('anon','public.manage_platform_plan(uuid,text,text,text,text,text,numeric,numeric,integer,integer,jsonb,jsonb,boolean,integer,text)','EXECUTE'),'anon plan rpc denied');

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
SELECT public.manage_platform_plan(NULL,'qa-essential','QA Essential','Plan de recette DEV','active','EUR',25,250,3,14,'["commerce","projects"]','{"projects":25}',false,10,'Création du plan QA contrôlé');
SELECT public.test_assert((SELECT count(*)=1 FROM public.platform_plans WHERE code='qa-essential'),'plan created');
SELECT public.test_assert((SELECT count(*)=1 FROM public.platform_plan_versions),'version created');

SELECT public.assign_platform_subscription(
  '10000000-0000-4000-8000-000000000001',
  (SELECT id FROM public.platform_plan_versions ORDER BY created_at DESC LIMIT 1),
  'monthly','active',now(),now()+interval '1 month',NULL,'Affectation abonnement QA contrôlée'
);
SELECT public.test_assert((SELECT count(*)=1 FROM public.platform_subscriptions WHERE organization_id='10000000-0000-4000-8000-000000000001' AND is_current),'subscription current');
SELECT public.test_assert((SELECT seats_limit=3 AND plan_key='qa-essential' FROM public.organization_admin_capacity WHERE organization_id='10000000-0000-4000-8000-000000000001'),'capacity synchronized');
SELECT public.test_assert((SELECT count(*)=2 FROM public.authorization_audit_logs WHERE action_key IN ('platform_plan_version_created','subscription_assigned')),'plan audit');

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
SELECT public.submit_account_privacy_request('10000000-0000-4000-8000-000000000001','export','Export de données demandé en recette');
SELECT public.test_assert((SELECT count(*)=1 FROM public.account_privacy_requests WHERE user_id='00000000-0000-4000-8000-000000000003'),'privacy request');
SELECT public.test_assert((public.get_account_subscription_summary('10000000-0000-4000-8000-000000000001')->>'plan_name')='QA Essential','member subscription summary');

DO $$ BEGIN
  BEGIN
    PERFORM public.get_account_subscription_summary('10000000-0000-4000-8000-000000000002');
    RAISE EXCEPTION 'CROSS_TENANT_SUBSCRIPTION_SUMMARY_ALLOWED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'ACTIVE_MEMBERSHIP_REQUIRED' THEN RAISE; END IF;
  END;
END $$;

DO $$ BEGIN
  BEGIN
    PERFORM public.manage_platform_plan(NULL,'forbidden','Forbidden',NULL,'active','EUR',1,10,1,0,'[]','{}',false,99,'Tentative interdite utilisateur');
    RAISE EXCEPTION 'ORDINARY_USER_PLAN_MUTATION_ALLOWED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'PLATFORM_FOUNDER_REQUIRED' THEN
      RAISE;
    END IF;
  END;
END $$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
SELECT public.manage_platform_plan(
  (SELECT id FROM public.platform_plans WHERE code='qa-essential'),'qa-essential','QA Essential','Nouvelle version QA','active','EUR',30,300,4,7,
  '["commerce","projects","quality"]','{"projects":50}',true,5,'Nouvelle version tarifaire QA'
);
SELECT public.test_assert((SELECT count(*)=2 FROM public.platform_plan_versions),'version history');
SELECT public.test_assert((SELECT count(*)=1 FROM public.platform_plan_versions WHERE effective_to IS NULL),'one effective version');

SELECT 'ADMIN_SAAS_CONTROL_PLANE_PG17_PASS' AS verdict;
