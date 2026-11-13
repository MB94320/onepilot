BEGIN;

INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
VALUES
 ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','a.member@local.invalid','',now(),'{}','{}',now(),now(),'','','',''),
 ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','b.admin@local.invalid','',now(),'{}','{}',now(),now(),'','','',''),
 ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','c.owner@local.invalid','',now(),'{}','{}',now(),now(),'','','','');

INSERT INTO public.organization_members(organization_id,user_id,role,status,access_type,scope_keys,justification)
VALUES
 ('a5700000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','member','active','subscription',ARRAY['tenant','project:c2900000-0000-4000-8000-000000000001'],'Local cross-tenant proof'),
 ('a5700000-0000-4000-8000-000000000002','22222222-2222-4222-8222-222222222222','admin','active','subscription',ARRAY['tenant','project:c2900000-0000-4000-8000-000000000002'],'Local cross-tenant proof'),
 ('a5700000-0000-4000-8000-000000000003','33333333-3333-4333-8333-333333333333','owner','active','subscription',ARRAY['tenant','project:*'],'Local cross-tenant proof');

SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
SELECT set_config('request.jwt.claim.role','authenticated',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE d jsonb;
BEGIN
  IF (SELECT count(*) FROM public.organizations)<>1 THEN RAISE EXCEPTION 'A_VISIBILITY_FAIL'; END IF;
  IF (SELECT count(*) FROM public.project_projects WHERE organization_id='a5700000-0000-4000-8000-000000000001')<>1 THEN RAISE EXCEPTION 'A_TO_A_FAIL'; END IF;
  IF (SELECT count(*) FROM public.hr_employees WHERE organization_id='a5700000-0000-4000-8000-000000000001')<>1 THEN RAISE EXCEPTION 'A_RESOURCE_VISIBILITY_FAIL'; END IF;
  IF (SELECT count(*) FROM public.external_organizations WHERE organization_id='a5700000-0000-4000-8000-000000000001')<>2 THEN RAISE EXCEPTION 'A_COMMERCE_VISIBILITY_FAIL'; END IF;
  IF (SELECT count(*) FROM public.project_risks WHERE organization_id='a5700000-0000-4000-8000-000000000001')<>1 THEN RAISE EXCEPTION 'A_QUALITY_VISIBILITY_FAIL'; END IF;
  IF (SELECT count(*) FROM public.project_financial_periods WHERE organization_id='a5700000-0000-4000-8000-000000000001')<>1 THEN RAISE EXCEPTION 'A_FINANCE_VISIBILITY_FAIL'; END IF;
  IF (SELECT count(*) FROM public.platform_document_catalog WHERE organization_id='a5700000-0000-4000-8000-000000000001')<>1 THEN RAISE EXCEPTION 'A_DOCUMENT_VISIBILITY_FAIL'; END IF;
  IF (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id='a5700000-0000-4000-8000-000000000001')<>1 THEN RAISE EXCEPTION 'A_SUBSCRIPTION_VISIBILITY_FAIL'; END IF;
  IF (SELECT count(*) FROM public.canonical_tenant_seats WHERE organization_id='a5700000-0000-4000-8000-000000000001')<>1 THEN RAISE EXCEPTION 'A_SEAT_VISIBILITY_FAIL'; END IF;
  IF (SELECT count(*) FROM public.project_audits WHERE organization_id='a5700000-0000-4000-8000-000000000001')<>1 THEN RAISE EXCEPTION 'A_AUDIT_VISIBILITY_FAIL'; END IF;
  IF EXISTS(SELECT 1 FROM public.project_projects WHERE organization_id IN ('a5700000-0000-4000-8000-000000000002','a5700000-0000-4000-8000-000000000003')) THEN RAISE EXCEPTION 'A_CROSS_TENANT_LEAK'; END IF;
  IF EXISTS(SELECT 1 FROM public.hr_employees WHERE organization_id<>'a5700000-0000-4000-8000-000000000001')
    OR EXISTS(SELECT 1 FROM public.external_organizations WHERE organization_id<>'a5700000-0000-4000-8000-000000000001')
    OR EXISTS(SELECT 1 FROM public.project_risks WHERE organization_id<>'a5700000-0000-4000-8000-000000000001')
    OR EXISTS(SELECT 1 FROM public.project_financial_periods WHERE organization_id<>'a5700000-0000-4000-8000-000000000001')
    OR EXISTS(SELECT 1 FROM public.platform_document_catalog WHERE organization_id<>'a5700000-0000-4000-8000-000000000001')
    OR EXISTS(SELECT 1 FROM public.platform_subscriptions WHERE organization_id<>'a5700000-0000-4000-8000-000000000001')
    OR EXISTS(SELECT 1 FROM public.project_audits WHERE organization_id<>'a5700000-0000-4000-8000-000000000001')
  THEN RAISE EXCEPTION 'A_DOMAIN_CROSS_TENANT_LEAK'; END IF;
  IF EXISTS(SELECT 1 FROM public.project_projects WHERE id='c2900000-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'A_KNOWN_UUID_LEAK'; END IF;
  d:=public.p6one_authorization_decision('a5700000-0000-4000-8000-000000000001','projects','READ','tenant',NULL);
  IF (d->>'allowed')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'A_RPC_ALLOW_FAIL %',d; END IF;
  d:=public.p6one_authorization_decision('a5700000-0000-4000-8000-000000000002','projects','READ','tenant',NULL);
  IF d->>'code'<>'TENANT_DENIED' THEN RAISE EXCEPTION 'A_RPC_B_DENY_FAIL %',d; END IF;
  d:=public.p6one_authorization_decision('a5700000-0000-4000-8000-000000000003','projects','READ','tenant',NULL);
  IF d->>'code'<>'TENANT_DENIED' THEN RAISE EXCEPTION 'A_RPC_C_DENY_FAIL %',d; END IF;
  d:=public.p6one_authorization_decision('a5700000-0000-4000-8000-000000000001','admin','ADMIN','tenant',NULL);
  IF d->>'code'<>'ENTITLEMENT_DENIED' AND d->>'code'<>'ROLE_DENIED' THEN RAISE EXCEPTION 'MEMBER_ADMIN_DENY_FAIL %',d; END IF;
  BEGIN
    INSERT INTO public.external_organizations(organization_id,legal_name,roles) VALUES('a5700000-0000-4000-8000-000000000002','Forbidden A to B',ARRAY['client']);
    RAISE EXCEPTION 'A_INSERT_B_UNEXPECTED_ALLOW';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    UPDATE public.external_organizations SET trade_name='Forbidden' WHERE id='d3a00000-0000-4000-8000-000000000003';
    IF FOUND THEN RAISE EXCEPTION 'A_UPDATE_B_UNEXPECTED_ALLOW'; END IF;
  END;
  BEGIN
    DELETE FROM public.external_organizations WHERE id='d3a00000-0000-4000-8000-000000000003';
    IF FOUND THEN RAISE EXCEPTION 'A_DELETE_B_UNEXPECTED_ALLOW'; END IF;
  END;
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE d jsonb;
BEGIN
  IF (SELECT count(*) FROM public.organizations)<>1 THEN RAISE EXCEPTION 'B_VISIBILITY_FAIL'; END IF;
  IF (SELECT count(*) FROM public.project_projects WHERE organization_id='a5700000-0000-4000-8000-000000000002')<>1 THEN RAISE EXCEPTION 'B_TO_B_FAIL'; END IF;
  IF EXISTS(SELECT 1 FROM public.project_projects WHERE organization_id IN ('a5700000-0000-4000-8000-000000000001','a5700000-0000-4000-8000-000000000003')) THEN RAISE EXCEPTION 'B_CROSS_TENANT_LEAK'; END IF;
  IF (SELECT count(*) FROM public.hr_employees WHERE organization_id='a5700000-0000-4000-8000-000000000002')<>1
    OR (SELECT count(*) FROM public.external_organizations WHERE organization_id='a5700000-0000-4000-8000-000000000002')<>2
    OR (SELECT count(*) FROM public.project_risks WHERE organization_id='a5700000-0000-4000-8000-000000000002')<>1
    OR (SELECT count(*) FROM public.project_financial_periods WHERE organization_id='a5700000-0000-4000-8000-000000000002')<>1
    OR (SELECT count(*) FROM public.platform_document_catalog WHERE organization_id='a5700000-0000-4000-8000-000000000002')<>1
    OR (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id='a5700000-0000-4000-8000-000000000002')<>1
    OR (SELECT count(*) FROM public.canonical_tenant_seats WHERE organization_id='a5700000-0000-4000-8000-000000000002')<>1
    OR (SELECT count(*) FROM public.project_audits WHERE organization_id='a5700000-0000-4000-8000-000000000002')<>1
  THEN RAISE EXCEPTION 'B_DOMAIN_VISIBILITY_FAIL'; END IF;
  IF EXISTS(SELECT 1 FROM public.hr_employees WHERE organization_id<>'a5700000-0000-4000-8000-000000000002')
    OR EXISTS(SELECT 1 FROM public.external_organizations WHERE organization_id<>'a5700000-0000-4000-8000-000000000002')
    OR EXISTS(SELECT 1 FROM public.project_risks WHERE organization_id<>'a5700000-0000-4000-8000-000000000002')
    OR EXISTS(SELECT 1 FROM public.project_financial_periods WHERE organization_id<>'a5700000-0000-4000-8000-000000000002')
    OR EXISTS(SELECT 1 FROM public.platform_document_catalog WHERE organization_id<>'a5700000-0000-4000-8000-000000000002')
    OR EXISTS(SELECT 1 FROM public.platform_subscriptions WHERE organization_id<>'a5700000-0000-4000-8000-000000000002')
    OR EXISTS(SELECT 1 FROM public.project_audits WHERE organization_id<>'a5700000-0000-4000-8000-000000000002')
  THEN RAISE EXCEPTION 'B_DOMAIN_CROSS_TENANT_LEAK'; END IF;
  d:=public.p6one_authorization_decision('a5700000-0000-4000-8000-000000000002','admin','ADMIN','tenant',NULL);
  IF (d->>'allowed')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'TENANT_ADMIN_B_ALLOW_FAIL %',d; END IF;
  IF public.p6one_authorize('a5700000-0000-4000-8000-000000000001','projects','READ') THEN RAISE EXCEPTION 'B_RPC_A_UNEXPECTED_ALLOW'; END IF;
  IF public.p6one_authorize('a5700000-0000-4000-8000-000000000003','projects','READ') THEN RAISE EXCEPTION 'B_RPC_C_UNEXPECTED_ALLOW'; END IF;
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.organizations)<>1 THEN RAISE EXCEPTION 'C_VISIBILITY_FAIL'; END IF;
  IF (SELECT count(*) FROM public.project_projects WHERE organization_id='a5700000-0000-4000-8000-000000000003')<>1 THEN RAISE EXCEPTION 'C_TO_C_FAIL'; END IF;
  IF EXISTS(SELECT 1 FROM public.project_projects WHERE organization_id IN ('a5700000-0000-4000-8000-000000000001','a5700000-0000-4000-8000-000000000002')) THEN RAISE EXCEPTION 'C_CROSS_TENANT_LEAK'; END IF;
  IF (SELECT count(*) FROM public.hr_employees WHERE organization_id='a5700000-0000-4000-8000-000000000003')<>1
    OR (SELECT count(*) FROM public.external_organizations WHERE organization_id='a5700000-0000-4000-8000-000000000003')<>2
    OR (SELECT count(*) FROM public.project_risks WHERE organization_id='a5700000-0000-4000-8000-000000000003')<>1
    OR (SELECT count(*) FROM public.project_financial_periods WHERE organization_id='a5700000-0000-4000-8000-000000000003')<>1
    OR (SELECT count(*) FROM public.platform_document_catalog WHERE organization_id='a5700000-0000-4000-8000-000000000003')<>1
    OR (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id='a5700000-0000-4000-8000-000000000003')<>1
    OR (SELECT count(*) FROM public.canonical_tenant_seats WHERE organization_id='a5700000-0000-4000-8000-000000000003')<>1
    OR (SELECT count(*) FROM public.project_audits WHERE organization_id='a5700000-0000-4000-8000-000000000003')<>1
  THEN RAISE EXCEPTION 'C_DOMAIN_VISIBILITY_FAIL'; END IF;
  IF EXISTS(SELECT 1 FROM public.hr_employees WHERE organization_id<>'a5700000-0000-4000-8000-000000000003')
    OR EXISTS(SELECT 1 FROM public.external_organizations WHERE organization_id<>'a5700000-0000-4000-8000-000000000003')
    OR EXISTS(SELECT 1 FROM public.project_risks WHERE organization_id<>'a5700000-0000-4000-8000-000000000003')
    OR EXISTS(SELECT 1 FROM public.project_financial_periods WHERE organization_id<>'a5700000-0000-4000-8000-000000000003')
    OR EXISTS(SELECT 1 FROM public.platform_document_catalog WHERE organization_id<>'a5700000-0000-4000-8000-000000000003')
    OR EXISTS(SELECT 1 FROM public.platform_subscriptions WHERE organization_id<>'a5700000-0000-4000-8000-000000000003')
    OR EXISTS(SELECT 1 FROM public.project_audits WHERE organization_id<>'a5700000-0000-4000-8000-000000000003')
  THEN RAISE EXCEPTION 'C_DOMAIN_CROSS_TENANT_LEAK'; END IF;
  IF public.p6one_authorize('a5700000-0000-4000-8000-000000000001','admin','ADMIN') THEN RAISE EXCEPTION 'SOLO_C_BUSINESS_A_UNEXPECTED_ALLOW'; END IF;
  IF public.p6one_authorize('a5700000-0000-4000-8000-000000000002','projects','READ') THEN RAISE EXCEPTION 'C_RPC_B_UNEXPECTED_ALLOW'; END IF;
  IF NOT public.p6one_authorize('a5700000-0000-4000-8000-000000000003','admin','ADMIN') THEN RAISE EXCEPTION 'SOLO_OWNER_ADMIN_ALLOW_FAIL'; END IF;
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claim.sub',(SELECT user_id::text FROM public.platform_superadmins WHERE status='active' LIMIT 1),true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.organizations)<>3 THEN RAISE EXCEPTION 'FOUNDER_GLOBAL_TENANTS_FAIL'; END IF;
  IF NOT public.p6one_authorize('a5700000-0000-4000-8000-000000000003','admin','ADMIN') THEN RAISE EXCEPTION 'FOUNDER_GLOBAL_AUTH_FAIL'; END IF;
END $$;
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'P6ONE_V18_LOT1_CROSS_TENANT_MATRIX_PASS'; END $$;
ROLLBACK;
