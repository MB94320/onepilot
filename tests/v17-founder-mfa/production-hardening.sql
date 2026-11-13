-- Disposable-target tests only. Every mutation below is ROLLED BACK.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'p6one_mfa_production_like_20261022' THEN RAISE EXCEPTION 'DISPOSABLE_TARGET_REQUIRED'; END IF;
 IF (SELECT delay_seconds FROM p6one_admin.mfa_recovery_deployment)<>86400 THEN RAISE EXCEPTION 'POLICY_NOT_24H'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_db_role_setting s JOIN pg_roles r ON r.oid=s.setrole
  WHERE s.setdatabase=(SELECT oid FROM pg_database WHERE datname=current_database()) AND r.rolname='authenticator'
  AND 'pgrst.db_pre_request=public.p6one_mfa_recovery_guard'=ANY(s.setconfig)) THEN RAISE EXCEPTION 'HOOK_NOT_CONFIGURED'; END IF;
 IF has_function_privilege('anon','public.p6one_mfa_recovery_control(text,uuid,uuid,jsonb)','EXECUTE')
  OR has_function_privilege('authenticated','public.p6one_mfa_recovery_control(text,uuid,uuid,jsonb)','EXECUTE')
  OR NOT has_function_privilege('service_role','public.p6one_mfa_recovery_control(text,uuid,uuid,jsonb)','EXECUTE')
  THEN RAISE EXCEPTION 'CONTROL_SURFACE_TOO_BROAD'; END IF;
 IF has_schema_privilege('authenticated','p6one_admin','USAGE')
  OR has_table_privilege('service_role','p6one_admin.mfa_recovery_codes','SELECT') THEN RAISE EXCEPTION 'PRIVATE_STATE_EXPOSED'; END IF;
 IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname IN ('p6one_mfa_recovery_control','p6one_mfa_recovery_guard')
   AND (p.proowner<>(SELECT oid FROM pg_roles WHERE rolname='postgres') OR NOT p.prosecdef
    OR NOT 'search_path=pg_catalog'=ANY(p.proconfig))) THEN RAISE EXCEPTION 'DEFINER_NOT_PINNED'; END IF;
 BEGIN UPDATE p6one_admin.mfa_recovery_deployment SET delay_seconds=300; RAISE EXCEPTION 'QA_DELAY_ACCEPTED';
 EXCEPTION WHEN check_violation THEN null; END;
 BEGIN UPDATE p6one_admin.mfa_recovery_deployment SET environment='qa'; RAISE EXCEPTION 'QA_MODE_ACCEPTED';
 EXCEPTION WHEN check_violation THEN null; END;
 RAISE NOTICE 'PASS SQL exact ACL / 24h constraints / hook / owner / path / private storage';
END $$;
DO $$ DECLARE a uuid:='10000000-0000-4000-8000-000000000001'; b uuid:='10000000-0000-4000-8000-000000000002'; i int;
BEGIN
 -- Synthetic subject identifiers for a pure limiter test, NOT user accounts.
 FOR i IN 1..5 LOOP
  IF NOT p6one_admin.mfa_recovery_attempt(a,'start') THEN RAISE EXCEPTION 'LIMIT_EARLY'; END IF;
 END LOOP;
 IF p6one_admin.mfa_recovery_attempt(a,'authorize-code') THEN RAISE EXCEPTION 'SHARED_CLASS_BYPASSED'; END IF;
 IF NOT p6one_admin.mfa_recovery_attempt(b,'start') THEN RAISE EXCEPTION 'OTHER_ACCOUNT_AFFECTED'; END IF;
 UPDATE p6one_admin.mfa_test_clock SET offset_seconds=offset_seconds+901;
 IF NOT p6one_admin.mfa_recovery_attempt(a,'start') THEN RAISE EXCEPTION 'WINDOW_NOT_RESET'; END IF;
 IF (SELECT attempts FROM p6one_admin.mfa_recovery_rate_limits WHERE subject_id=a AND action_class='recovery')<>1 THEN RAISE EXCEPTION 'BAD_RESET_COUNT'; END IF;
 IF p6one_admin.mfa_recovery_attempt(a,'reset') THEN RAISE EXCEPTION 'PUBLIC_RESET_ALLOWED'; END IF;
 RAISE NOTICE 'PASS SQL limiter reset / class / account / unknown operation';
END $$;
DO $$ DECLARE a uuid;
BEGIN
 SELECT user_id INTO a FROM public.platform_superadmins LIMIT 1;
 BEGIN
 INSERT INTO p6one_admin.mfa_founder_bootstrap_authorizations(request_id,subject_id,approved_at,expires_at,approval_reference,operator_reference)
 VALUES(gen_random_uuid(),a,clock_timestamp(),clock_timestamp()+interval '27 hours','SYNTHETIC_UNIT_EVIDENCE_NOT_A_REAL_APPROVAL','SYNTHETIC_UNIT_REFERENCE');
 RAISE EXCEPTION 'UNBOUNDED_BOOTSTRAP_ALLOWED';
 EXCEPTION WHEN check_violation THEN null; END;
 IF (SELECT count(*) FROM p6one_admin.mfa_founder_bootstrap_authorizations)<>0 THEN RAISE EXCEPTION 'UNEXPECTED_BOOTSTRAP_AUTHORITY'; END IF;
 RAISE NOTICE 'PASS SQL no manufactured authority / bounded exceptional window';
END $$;
ROLLBACK;
