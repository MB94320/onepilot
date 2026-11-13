\set ON_ERROR_STOP on

SELECT public.test_assert(current_setting('server_version_num')::int BETWEEN 170000 AND 179999,'PostgreSQL 17 required');
SELECT public.test_assert(to_regclass('public.privacy_retention_policies') IS NOT NULL,'retention policy table');
SELECT public.test_assert((SELECT count(*)=4 FROM public.platform_plans WHERE is_public AND NOT is_qa_only),'four public commercial plans');
SELECT public.test_assert((SELECT count(*)=1 FROM public.platform_plans WHERE code='qa-essential' AND is_qa_only AND NOT is_public),'QA fixture excluded from catalog');
SELECT public.test_assert((SELECT bool_and(trial_days=15) FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id WHERE p.is_public),'15-day commercial trial');
SELECT public.test_assert((SELECT count(*)=4 FROM public.privacy_retention_policies WHERE status='active'),'safe retention baseline');
SELECT public.test_assert((SELECT p.code='business-360' FROM public.platform_subscriptions s JOIN public.platform_plan_versions v ON v.id=s.plan_version_id JOIN public.platform_plans p ON p.id=v.plan_id WHERE s.organization_id='10000000-0000-4000-8000-000000000001' AND s.is_current),'OnePilot Demo receives commercial Business 360 subscription');
SELECT public.test_assert((SELECT plan_key='business-360' AND seats_limit=15 FROM public.organization_admin_capacity WHERE organization_id='10000000-0000-4000-8000-000000000001'),'OnePilot Demo capacity follows commercial subscription');
SELECT public.test_assert(NOT has_table_privilege('authenticated','public.privacy_retention_policies','INSERT,UPDATE,DELETE'),'no direct retention mutation');
SELECT public.test_assert(NOT has_function_privilege('anon','public.operate_tenant_subscription(uuid,text,uuid,text,text)','EXECUTE'),'anonymous subscription mutation denied');
SELECT public.test_assert(NOT has_function_privilege('service_role','public.provision_admin_resource_account_v2(uuid,uuid,text,uuid,uuid,uuid,text,text,text[],text[],text[],timestamptz,timestamptz,text)','EXECUTE'),'service role cannot invoke resource wrapper');

INSERT INTO public.hr_employees(id,organization_id,user_id,professional_email,personal_email)
VALUES('30000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000001',NULL,NULL,NULL);
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
SELECT public.provision_admin_resource_account_v2(
  '10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000005','resource-link@example.test',
  NULL,'30000000-0000-4000-8000-000000000099',NULL,'member','internal',ARRAY['commerce'],ARRAY['read'],ARRAY['prospects'],
  NULL,NULL,'Rattachement ressource QA exact et vérifié'
);
SELECT public.test_assert((SELECT professional_email='resource-link@example.test' FROM public.hr_employees WHERE id='30000000-0000-4000-8000-000000000099'),'missing resource email established after exact Auth match');
SELECT public.test_assert((SELECT count(*)=1 FROM public.authorization_audit_logs WHERE action_key='resource_identity_email_established' AND resource_id='30000000-0000-4000-8000-000000000099'),'resource identity establishment audited');
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.provision_admin_resource_account_v2(
      '10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000004','outsider@example.test',
      NULL,'30000000-0000-4000-8000-000000000099',NULL,'member','internal',ARRAY[]::text[],ARRAY[]::text[],ARRAY[]::text[],
      NULL,NULL,'Tentative de rattachement inter-tenant interdite');
    RAISE EXCEPTION 'CROSS_TENANT_RESOURCE_LINK_ALLOWED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'ADMIN_RESOURCE_PROVISION_FORBIDDEN' THEN RAISE; END IF;
  END;
END $$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
SELECT public.test_assert(jsonb_array_length(public.get_public_plan_catalog())=4,'member sees exactly commercial catalog');
SELECT public.test_assert(NOT (public.get_public_plan_catalog()::text LIKE '%qa-essential%'),'catalog excludes QA fixture');
DO $$ BEGIN
  BEGIN
    PERFORM public.operate_tenant_subscription('10000000-0000-4000-8000-000000000001','CHANGE_PLAN',
      (SELECT v.id FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id WHERE p.code='solo' AND v.effective_to IS NULL),
      'monthly','Tentative interdite utilisateur standard');
    RAISE EXCEPTION 'STANDARD_USER_SUBSCRIPTION_MUTATION_ALLOWED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'SUBSCRIPTION_OPERATION_FORBIDDEN' THEN RAISE; END IF;
  END;
END $$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
SELECT public.operate_tenant_subscription('10000000-0000-4000-8000-000000000001','CHANGE_PLAN',
  (SELECT v.id FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id WHERE p.code='solo' AND v.effective_to IS NULL),
  'monthly','Changement vers Solo par owner QA');
SELECT public.test_assert((SELECT p.code='solo' FROM public.platform_subscriptions s JOIN public.platform_plan_versions v ON v.id=s.plan_version_id JOIN public.platform_plans p ON p.id=v.plan_id WHERE s.organization_id='10000000-0000-4000-8000-000000000001' AND s.is_current),'owner plan change persisted');
SELECT public.operate_tenant_subscription('10000000-0000-4000-8000-000000000001','CANCEL_AT_PERIOD_END',NULL,'monthly','Résiliation programmée owner QA');
SELECT public.test_assert((SELECT status='cancel_at_period_end' AND cancel_at_period_end FROM public.platform_subscriptions WHERE organization_id='10000000-0000-4000-8000-000000000001' AND is_current),'cancellation persisted');
SELECT public.operate_tenant_subscription('10000000-0000-4000-8000-000000000001','REACTIVATE',NULL,'monthly','Réactivation abonnement owner QA');
SELECT public.test_assert((SELECT status='active' AND NOT cancel_at_period_end FROM public.platform_subscriptions WHERE organization_id='10000000-0000-4000-8000-000000000001' AND is_current),'reactivation persisted');
SELECT public.test_assert((SELECT count(*)=3 FROM public.authorization_audit_logs WHERE action_key IN ('change_plan','cancel_at_period_end','reactivate')),'subscription audit complete');

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
SELECT public.manage_platform_plan_v2(
  (SELECT id FROM public.platform_plans WHERE code='pro'),'pro','Pro','Plan Pro versionné','active','EUR',25.90,NULL,5,15,
  '[]','{}','["Pilotage des opérations","Gestion des utilisateurs"]',false,20,true,false,true,false,'Evolution tarifaire Founder QA'
);
SELECT public.test_assert((SELECT count(*)=2 FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id WHERE p.code='pro'),'pricing version history');
SELECT public.test_assert((SELECT count(*)=1 FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id WHERE p.code='pro' AND v.effective_to IS NULL),'one current pricing version');

SELECT 'ADMIN_PRODUCT_ACCEPTANCE_V1_PG17_PASS' AS verdict;
