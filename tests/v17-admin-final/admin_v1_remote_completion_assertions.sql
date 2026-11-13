\set ON_ERROR_STOP on

SET ROLE authenticated;

SELECT set_config('test.actor','10000000-0000-4000-8000-000000000001',false);
SELECT public.operate_admin_user_access(
  '20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',
  'membership','MODIFY_MEMBERSHIP_ACCESS','Founder updates membership',NULL,'project_manager','pilot',NULL,
  ARRAY['projects'],ARRAY['view','edit'],ARRAY['portfolio'],NULL,NULL,NULL,NULL,NULL,false
);
SELECT public.test_assert((SELECT role='project_manager' AND access_type='pilot' AND module_keys=ARRAY['projects'] AND entitlement_keys=ARRAY['view','edit'] FROM public.organization_members WHERE organization_id='20000000-0000-4000-8000-000000000001' AND user_id='10000000-0000-4000-8000-000000000003'),'superadmin modifies membership');
SELECT public.operate_admin_user_access('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','membership','SUSPEND_ACCESS','Founder suspends membership');
SELECT public.test_assert((SELECT status='suspended' AND suspended_at IS NOT NULL FROM public.organization_members WHERE organization_id='20000000-0000-4000-8000-000000000001' AND user_id='10000000-0000-4000-8000-000000000003'),'membership suspended');
SELECT public.operate_admin_user_access('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','membership','REACTIVATE_ACCESS','Founder restores membership');
SELECT public.test_assert((SELECT status='active' AND suspended_at IS NULL FROM public.organization_members WHERE organization_id='20000000-0000-4000-8000-000000000001' AND user_id='10000000-0000-4000-8000-000000000003'),'membership reactivated');

SELECT public.operate_admin_user_access(
  '20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',
  'grant','CREATE_MANUAL_ACCESS','Founder creates manual access',NULL,NULL,'exceptional','quality',NULL,
  ARRAY['view'],ARRAY['actions'],NULL,false,false,NULL,NULL,false
);
SELECT public.test_assert((SELECT count(*)=1 FROM public.platform_access_grants WHERE organization_id='20000000-0000-4000-8000-000000000001' AND user_id='10000000-0000-4000-8000-000000000003' AND module_key='quality' AND access_type='exceptional'),'manual access created');

SELECT set_config('test.actor','10000000-0000-4000-8000-000000000001',false);
SELECT public.prepare_admin_user_invitation(
  '20000000-0000-4000-8000-000000000001','new.user@example.invalid','New','User',
  'member','trial',ARRAY['projects'],ARRAY['view'],ARRAY['portfolio'],NULL,
  statement_timestamp()+interval '30 days','Founder approves controlled invitation'
) AS invitation_id \gset
SELECT public.finalize_admin_user_invitation(
  :'invitation_id','10000000-0000-4000-8000-000000000006','sent','Supabase Auth invitation sent'
);
SELECT public.test_assert((SELECT role='member' AND access_type='trial' AND module_keys=ARRAY['projects'] FROM public.organization_members WHERE organization_id='20000000-0000-4000-8000-000000000001' AND user_id='10000000-0000-4000-8000-000000000006'),'invitation provisions membership contract');
SELECT public.record_admin_auth_event(
  '20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006',
  'password_reset_initiated','Admin approved password recovery',
  '{"token":"must-be-removed","channel":"supabase-auth"}'::jsonb
);

SELECT set_config('test.actor','10000000-0000-4000-8000-000000000002',false);
SELECT public.operate_admin_user_access(
  '20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',
  'grant','MODIFY_ACCESS','Tenant admin updates grant','30000000-0000-4000-8000-000000000001',NULL,'internal',NULL,NULL,
  ARRAY['view','edit'],ARRAY['portfolio'], 'edit',true,false,NULL,NULL,false
);
SELECT public.test_assert((SELECT access_level='edit' AND can_export AND action_keys=ARRAY['view','edit'] FROM public.platform_access_grants WHERE id='30000000-0000-4000-8000-000000000001'),'tenant admin modifies own tenant grant');

DO $cross_tenant$
BEGIN
  BEGIN
    PERFORM public.operate_admin_user_access('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000005','membership','SUSPEND_ACCESS','Forbidden cross tenant change');
    RAISE EXCEPTION 'ASSERTION_FAILED: cross tenant allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$cross_tenant$;

DO $owner_protection$
BEGIN
  BEGIN
    PERFORM public.operate_admin_user_access('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','membership','SUSPEND_ACCESS','Forbidden last owner suspension');
    RAISE EXCEPTION 'ASSERTION_FAILED: last owner suspended';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$owner_protection$;

SELECT set_config('test.actor','10000000-0000-4000-8000-000000000003',false);
DO $ordinary_user$
BEGIN
  BEGIN
    PERFORM public.operate_admin_user_access('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','membership','SUSPEND_ACCESS','Forbidden ordinary user change');
    RAISE EXCEPTION 'ASSERTION_FAILED: ordinary user allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$ordinary_user$;

RESET ROLE;
SELECT public.test_assert((SELECT count(*)=8 FROM public.authorization_audit_logs),'every successful mutation audited');
SELECT public.test_assert((SELECT NOT metadata ? 'token' FROM public.authorization_audit_logs WHERE action_key='password_reset_initiated' ORDER BY occurred_at DESC LIMIT 1),'sensitive audit metadata removed');
SELECT public.test_assert((SELECT bool_and(organization_id IS NOT NULL AND reason <> '' AND jsonb_typeof(metadata)='object') FROM public.authorization_audit_logs),'audit context complete');
SELECT public.test_assert((SELECT bool_and(target_user_id IS NOT NULL AND metadata ? 'new') FROM public.authorization_audit_logs WHERE resource_type IN ('admin_membership','admin_grant')),'access mutation audit has target and state');
SELECT public.test_assert(has_function_privilege('authenticated','public.operate_admin_user_access(uuid,uuid,text,text,text,uuid,text,text,text,text[],text[],text[],text,boolean,boolean,timestamptz,timestamptz,boolean)','EXECUTE'),'authenticated execute enabled');
SELECT public.test_assert(NOT has_function_privilege('anon','public.operate_admin_user_access(uuid,uuid,text,text,text,uuid,text,text,text,text[],text[],text[],text,boolean,boolean,timestamptz,timestamptz,boolean)','EXECUTE'),'anon denied');
SELECT public.test_assert(NOT has_function_privilege('service_role','public.operate_admin_user_access(uuid,uuid,text,text,text,uuid,text,text,text,text[],text[],text[],text,boolean,boolean,timestamptz,timestamptz,boolean)','EXECUTE'),'service role is not an authorization bypass');

SELECT 'ADMIN_V1_REMOTE_COMPLETION_PG17_PASS' AS verdict;
