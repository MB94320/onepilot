\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_database()<>'p6one_v18_lot3_20261001' THEN RAISE EXCEPTION 'WRONG_LOCAL_DATABASE'; END IF;
 IF current_setting('server_version_num')::int NOT BETWEEN 170000 AND 179999 THEN RAISE EXCEPTION 'PG17_REQUIRED'; END IF;
END $$;
-- The private restored baseline predates DEV's already-applied Solo/Pro v2 module.admin.
-- Mirror ONLY this read-only-observed entitlement inside this rolled-back test fixture.
INSERT INTO public.canonical_plan_entitlements(plan_version_id,entitlement_key,enabled,quota)
SELECT v.id,'module.admin',true,'{}'::jsonb FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id
WHERE p.code IN ('solo','pro') AND v.version=2 ON CONFLICT(plan_version_id,entitlement_key) DO UPDATE SET enabled=true;
-- Disposable, transaction-rolled-back Auth fixtures ONLY in the isolated clone. No passwords.
INSERT INTO auth.users(id,email,aud,role,raw_user_meta_data)
SELECT ('b6300000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'local-admin-'||n||'@example.invalid','authenticated','authenticated',jsonb_build_object('full_name','Local isolation person '||n)
FROM generate_series(1,6) n;
INSERT INTO auth.sessions(id,user_id,created_at,updated_at,aal)
SELECT ('c6300000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,('b6300000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,now(),now(),'aal1' FROM generate_series(1,6) n;
CREATE TEMP TABLE admin_test_founder AS SELECT ps.user_id actor,'c6300000-0000-4000-8000-000000000007'::uuid session_id,EXISTS(SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=ps.user_id AND f.status='verified') mfa_verified FROM public.platform_superadmins ps LIMIT 1;
INSERT INTO auth.sessions(id,user_id,created_at,updated_at,aal) SELECT session_id,actor,now(),now(),'aal2' FROM admin_test_founder;
GRANT SELECT ON admin_test_founder TO authenticated;
INSERT INTO public.organization_members(organization_id,user_id,role,status,module_keys)
VALUES
('a5700000-0000-4000-8000-000000000001','b6300000-0000-4000-8000-000000000001','owner','active',ARRAY['admin']),
('a5700000-0000-4000-8000-000000000001','b6300000-0000-4000-8000-000000000002','admin','active',ARRAY['admin']),
('a5700000-0000-4000-8000-000000000001','b6300000-0000-4000-8000-000000000003','manager','active',ARRAY['admin']),
('a5700000-0000-4000-8000-000000000001','b6300000-0000-4000-8000-000000000004','member','active',ARRAY['admin']),
('a5700000-0000-4000-8000-000000000002','b6300000-0000-4000-8000-000000000005','admin','active',ARRAY['admin']),
('a5700000-0000-4000-8000-000000000003','b6300000-0000-4000-8000-000000000006','owner','active',ARRAY['admin']),
-- Same logical person across A and B must still occupy ONE platform row.
('a5700000-0000-4000-8000-000000000002','b6300000-0000-4000-8000-000000000004','member','active',ARRAY['admin']);
CREATE FUNCTION pg_temp.claim(n integer) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','b6300000-0000-4000-8000-'||lpad(n::text,12,'0'),'role','authenticated','aal','aal1','session_id','c6300000-0000-4000-8000-'||lpad(n::text,12,'0'))::text,true);
END $$;
CREATE FUNCTION pg_temp.expect_denied(p_sql text,p_code text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
 BEGIN EXECUTE p_sql;
 EXCEPTION WHEN OTHERS THEN
   IF position(p_code IN SQLERRM)>0 THEN RETURN; ELSE RAISE; END IF;
 END;
 RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING: %',p_code;
END $$;
SET LOCAL ROLE authenticated;
DO $$ DECLARE a uuid:='a5700000-0000-4000-8000-000000000001'; b uuid:='a5700000-0000-4000-8000-000000000002'; c uuid:='a5700000-0000-4000-8000-000000000003'; ctx jsonb; rows jsonb; actor uuid; session_id uuid; plan_id uuid; subscription_id uuid; BEGIN
 PERFORM pg_temp.claim(2);
 ctx:=public.p6_admin_context('tenant',a);
 IF ctx->>'authority_source'<>'tenant_admin' THEN RAISE EXCEPTION 'ADMIN_CONTEXT_FAIL'; END IF;
 PERFORM pg_temp.expect_denied(format('select public.p6_admin_context(''tenant'',%L)',b),'TENANT_DENIED');
 PERFORM pg_temp.expect_denied(format('select public.p6_admin_context(''tenant'',%L)',c),'TENANT_DENIED');
 PERFORM pg_temp.expect_denied('select public.p6_admin_context(''platform'')','ROLE_DENIED');
 rows:=public.p6_admin_people('tenant',a);
 IF (rows->>'total')::int<>4 OR jsonb_array_length(rows->'rows')<>4 THEN RAISE EXCEPTION 'PEOPLE_TENANT_COUNT_FAIL'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(rows->'rows') r WHERE r->>'organization'<>'ASTERIA INDUSTRIES') THEN RAISE EXCEPTION 'PEOPLE_LEAK'; END IF;
 PERFORM pg_temp.expect_denied(format('select public.p6_admin_people(''tenant'',%L)',b),'TENANT_DENIED');
 PERFORM pg_temp.expect_denied(format('select public.p6_admin_sessions(''tenant'',%L)',b),'TENANT_DENIED');
 rows:=public.p6_admin_sessions('tenant',a);
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(rows->'rows') r WHERE r ? 'refresh_token_hmac_key' OR r ? 'ip' OR r ? 'user_agent') THEN RAISE EXCEPTION 'SESSION_SECRET_LEAK'; END IF;
 PERFORM pg_temp.expect_denied(format('select public.p6_admin_command(''tenant'',%L,''suspend_membership'',''b6300000-0000-4000-8000-000000000005'',''Local isolation negative test'')',b),'TENANT_DENIED');
 PERFORM pg_temp.expect_denied(format('select public.p6_admin_command(''tenant'',%L,''suspend_membership'',''b6300000-0000-4000-8000-000000000005'',''Local isolation negative test'')',a),'TENANT_DENIED');
 PERFORM pg_temp.expect_denied(format('select public.p6_admin_command(''tenant'',%L,''set_membership_role'',''b6300000-0000-4000-8000-000000000004'',''Local isolation negative test'',''{"role":"admin"}'')',a),'ROLE_DENIED');
 PERFORM pg_temp.expect_denied(format('select public.p6_admin_command(''tenant'',%L,''suspend_membership'',''b6300000-0000-4000-8000-000000000002'',''Local isolation negative test'')',a),'ROLE_DENIED');
 PERFORM public.p6_admin_command('tenant',a,'set_membership_role','b6300000-0000-4000-8000-000000000004','Local role lifecycle update test','{"role":"manager"}');
 IF NOT EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id=a AND user_id='b6300000-0000-4000-8000-000000000004' AND role='manager') THEN RAISE EXCEPTION 'ROLE_SECOND_READ_FAIL'; END IF;
 PERFORM public.p6_admin_command('tenant',a,'set_membership_role','b6300000-0000-4000-8000-000000000004','Local role lifecycle restore test','{"role":"member"}');
 PERFORM public.p6_admin_command('tenant',a,'suspend_membership','b6300000-0000-4000-8000-000000000004','Local suspension lifecycle test');
 IF NOT EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id=a AND user_id='b6300000-0000-4000-8000-000000000004' AND status='suspended') THEN RAISE EXCEPTION 'SECOND_READ_FAIL'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE action_key='admin.suspend_membership' AND organization_id=a AND metadata->>'authority_source'='tenant_admin' AND metadata->>'active_context'=a::text AND metadata->>'target_tenant'=a::text) THEN RAISE EXCEPTION 'AUDIT_CONTEXT_FAIL'; END IF;
 PERFORM public.p6_admin_command('tenant',a,'reactivate_membership','b6300000-0000-4000-8000-000000000004','Local reactivation lifecycle test');
 PERFORM pg_temp.claim(3); PERFORM pg_temp.expect_denied(format('select public.p6_admin_context(''tenant'',%L)',a),'ROLE_DENIED');
 PERFORM pg_temp.claim(4); PERFORM pg_temp.expect_denied(format('select public.p6_admin_context(''tenant'',%L)',a),'ROLE_DENIED');
 PERFORM pg_temp.claim(5); PERFORM public.p6_admin_context('tenant',b); PERFORM pg_temp.expect_denied(format('select public.p6_admin_context(''tenant'',%L)',a),'TENANT_DENIED'); PERFORM pg_temp.expect_denied(format('select public.p6_admin_context(''tenant'',%L)',c),'TENANT_DENIED');
 PERFORM pg_temp.claim(6); PERFORM public.p6_admin_context('tenant',c); PERFORM pg_temp.expect_denied(format('select public.p6_admin_context(''tenant'',%L)',a),'TENANT_DENIED'); PERFORM pg_temp.expect_denied(format('select public.p6_admin_context(''tenant'',%L)',b),'TENANT_DENIED');
 SELECT f.actor,f.session_id INTO actor,session_id FROM admin_test_founder f;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','aal','aal2','session_id',session_id)::text,true);
 ctx:=public.p6_admin_context('platform');
 IF ctx->>'authority_source'<>'platform_superadmin' THEN RAISE EXCEPTION 'FOUNDER_CONTEXT_FAIL'; END IF;
 ctx:=public.p6_admin_context('tenant',a);
 IF ctx->>'authority_source'<>'platform_superadmin' OR ctx->>'active_context'<>a::text THEN RAISE EXCEPTION 'FOUNDER_TENANT_CONTEXT_FAIL'; END IF;
 PERFORM pg_temp.expect_denied(format('select public.p6_admin_command(''platform'',%L,''set_membership_role'',''b6300000-0000-4000-8000-000000000001'',''Local last owner negative test'',''{"role":"member"}'')',a),'ROLE_DENIED');
 rows:=public.p6_admin_people('platform');
 IF (rows->>'total')::int<>7 OR jsonb_array_length(rows->'rows')<>7 THEN RAISE EXCEPTION 'PERSON_DEDUP_FAIL'; END IF;
 PERFORM pg_temp.expect_denied('select public.p6_admin_people(''platform'',NULL,-1)','VALIDATION_ERROR');
 SELECT v.id INTO plan_id FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id WHERE p.code='solo' AND v.version=2;
 PERFORM pg_temp.expect_denied(format('select public.p6_admin_command(''platform'',%L,''change_plan'',%L,''Local capacity negative test'',%L)',a,a,jsonb_build_object('plan_version_id',plan_id,'billing_cycle','monthly')::text),'SEAT_LIMIT_EXCEEDED');
 SELECT v.id INTO plan_id FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id WHERE p.code='pro' AND v.version=2;
 rows:=public.p6_admin_command('platform',a,'change_plan',a,'Local subscription lifecycle test',jsonb_build_object('plan_version_id',plan_id,'billing_cycle','annual'));
 subscription_id:=(rows->'result'->>'subscription_id')::uuid;
 IF NOT EXISTS(SELECT 1 FROM public.platform_subscriptions WHERE organization_id=a AND id=subscription_id AND is_current AND plan_version_id=plan_id AND billing_cycle='annual') THEN RAISE EXCEPTION 'SUBSCRIPTION_SECOND_READ_FAIL'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE action_key='admin.change_plan' AND organization_id=a AND metadata->'resulting_state'->>'subscription_id'=subscription_id::text) THEN RAISE EXCEPTION 'SUBSCRIPTION_AUDIT_FAIL'; END IF;
 PERFORM public.p6_admin_command('platform',b,'suspend_membership','b6300000-0000-4000-8000-000000000004','Local Founder target audit test');
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE action_key='admin.suspend_membership' AND organization_id=b AND metadata->>'authority_source'='platform_superadmin' AND metadata->>'active_context'='platform' AND metadata->>'target_tenant'=b::text) THEN RAISE EXCEPTION 'FOUNDER_AUDIT_FAIL'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','aal','aal2','session_id','c6300000-0000-4000-8000-999999999999')::text,true);
 PERFORM pg_temp.expect_denied('select public.p6_admin_context(''platform'')','SESSION_REVOKED');
 IF EXISTS(SELECT 1 FROM admin_test_founder WHERE mfa_verified) THEN
   PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','aal','aal1','session_id',session_id)::text,true);
   PERFORM pg_temp.expect_denied('select public.p6_admin_context(''platform'')','MFA_REQUIRED');
 END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','aal','aal2')::text,true);
 PERFORM pg_temp.expect_denied('select public.p6_admin_context(''platform'')','SESSION_REQUIRED');
 RAISE NOTICE 'LOT3_LOCAL_ADMIN_ISOLATION_AND_AUDIT_PASS';
END $$;
RESET ROLE;
UPDATE auth.users SET banned_until=now()+interval '1 hour' WHERE id='b6300000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT pg_temp.claim(2);
SELECT pg_temp.expect_denied('select public.p6_admin_context(''tenant'',''a5700000-0000-4000-8000-000000000001'')','FORBIDDEN');
RESET ROLE;
DO $$ BEGIN
 IF has_function_privilege('anon','public.p6_admin_people(text,uuid,integer)','EXECUTE') OR has_function_privilege('anon','public.p6_admin_command(text,uuid,text,uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'ANON_ACL_FAIL'; END IF;
END $$;
ROLLBACK;
SELECT 'LOT3_FIXTURES_ROLLED_BACK' AS proof WHERE NOT EXISTS(SELECT 1 FROM auth.users WHERE email LIKE 'local-admin-%@example.invalid');
