\set ON_ERROR_STOP on
\ir admin-platform-company-administrator.test.pg.sql
\ir admin-platform-company-administrator.sql
ALTER TABLE public.authorization_audit_logs ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ADD CONSTRAINT ownership_audit_accepts_reason CHECK(reason<>'simulate audit failure');

CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users,full_name text);
INSERT INTO public.profiles VALUES
 ('20000000-0000-4000-8000-000000000001','Propriétaire de recette'),
 ('20000000-0000-4000-8000-000000000003','Administrateur 3'),
 ('20000000-0000-4000-8000-000000000005','fixture-name-is-email@example.test'),
 ('20000000-0000-4000-8000-000000000016','Administrateur de recette'),
 ('20000000-0000-4000-8000-000000000017','Administrateur sans marqueur'),
 ('20000000-0000-4000-8000-000000000018','Administrateur expiré');
INSERT INTO auth.users(id,role,email_confirmed_at,raw_app_meta_data)
 VALUES('20000000-0000-4000-8000-000000000019','authenticated',now(),
 '{"p6one_demo360_bootstrap":"rstazhtzkfftspusooqc/20000000-0000-4000-8000-000000000001/member"}');
INSERT INTO public.organization_members(organization_id,user_id,role,status)
 VALUES('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000019','admin','active');
UPDATE public.organization_members SET role='admin' WHERE organization_id='10000000-0000-4000-8000-000000000001'
 AND user_id IN ('20000000-0000-4000-8000-000000000016','20000000-0000-4000-8000-000000000017','20000000-0000-4000-8000-000000000018');
\ir admin-platform-company-owner-transfer.sql

DO $$
BEGIN
 IF has_function_privilege('anon','public.p6_admin_company_owner_options(uuid,uuid)','execute')
  OR has_function_privilege('service_role','public.p6_admin_transfer_company_owner(uuid,uuid,uuid,text,uuid)','execute')
  OR has_function_privilege('authenticated','p6one_admin_company_owner.eligible_membership(uuid,uuid,text,timestamptz)','execute')
  OR (SELECT proargnames FROM pg_proc WHERE oid=to_regprocedure('public.p6_admin_transfer_company_owner(uuid,uuid,uuid,text,uuid)'))
    IS DISTINCT FROM ARRAY['p_company','p_expected_owner','p_next_owner','p_reason','p_request_id']
 THEN RAISE EXCEPTION 'ownership ACL or named RPC mismatch'; END IF;
END
$$;
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000006';
SET fixture.aal='aal2';
SET fixture.session='active';
SET fixture.issuer='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
DO $$
DECLARE
 v_company uuid:='10000000-0000-4000-8000-000000000001';
 v_owner uuid:='20000000-0000-4000-8000-000000000001';
 v_next uuid:='20000000-0000-4000-8000-000000000016';
 v_actor uuid:='20000000-0000-4000-8000-000000000006';
 v_request uuid:='10000000-0000-4000-8000-000000000091';
 v_test_reason text:='Transfer a synthetic company';
 v_other_admins jsonb:='[{"id":"20000000-0000-4000-8000-000000000003","name":"Administrateur 3"},{"id":"20000000-0000-4000-8000-000000000005","name":null}]';
 v_read jsonb;
 v_initial jsonb;
 v_receipt jsonb;
 v_candidate uuid;
BEGIN
 v_read:=public.p6_admin_company_owner_options(p_company=>v_company,p_after=>NULL);
 v_initial:=v_read;
 IF v_read IS DISTINCT FROM jsonb_build_object('organization_id',v_company,'owner_id',v_owner,'owner_name','Propriétaire de recette','available',true,
   'candidates',v_other_admins||jsonb_build_array(jsonb_build_object('id',v_next,'name','Administrateur de recette')),'next_after',NULL)
 THEN RAISE EXCEPTION 'eligible owner projection mismatch: %',v_read; END IF;
 BEGIN
  PERFORM public.p6_admin_company_owner_options('10000000-0000-4000-8000-000000000002',NULL);
  RAISE EXCEPTION 'unrelated company admitted';
 EXCEPTION WHEN no_data_found THEN NULL; END;
 FOREACH v_candidate IN ARRAY ARRAY[v_actor,'20000000-0000-4000-8000-000000000017'::uuid,
   '20000000-0000-4000-8000-000000000018'::uuid,'20000000-0000-4000-8000-000000000019'::uuid] LOOP
  BEGIN
   PERFORM public.p6_admin_transfer_company_owner(v_company,v_owner,v_candidate,v_test_reason,v_request);
   RAISE EXCEPTION 'protected, unmarked, expired or unprofiled account promoted';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'OWNER_NOT_ELIGIBLE' THEN RAISE; END IF; END;
 END LOOP;
 PERFORM set_config('fixture.aal','aal1',false);
 BEGIN
  PERFORM public.p6_admin_transfer_company_owner(v_company,v_owner,v_next,v_test_reason,v_request);
  RAISE EXCEPTION 'AAL1 transfer succeeded';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.aal','aal2',false),set_config('fixture.issuer','https://outside-demo.invalid/auth/v1',false);
 BEGIN
  PERFORM public.p6_admin_company_owner_options(v_company,NULL);
  RAISE EXCEPTION 'outside DEMO ownership read succeeded';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ENVIRONMENT_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.issuer','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',false),set_config('fixture.actor',v_owner::text,false);
 BEGIN
  PERFORM public.p6_admin_transfer_company_owner(v_company,v_owner,v_next,v_test_reason,v_request);
  RAISE EXCEPTION 'ordinary owner transferred through the platform command';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.actor',v_actor::text,false);
 BEGIN
  PERFORM public.p6_admin_transfer_company_owner(v_company,v_owner,v_next,'simulate audit failure',v_request);
  RAISE EXCEPTION 'transfer survived failed audit';
 EXCEPTION WHEN check_violation THEN IF SQLERRM NOT LIKE '%ownership_audit_accepts_reason%' THEN RAISE; END IF; END;
 IF public.p6_admin_company_owner_options(v_company,NULL) IS DISTINCT FROM v_read
 THEN RAISE EXCEPTION 'failed audit changed the owner or memberships'; END IF;

 v_receipt:=public.p6_admin_transfer_company_owner(p_company=>v_company,p_expected_owner=>v_owner,p_next_owner=>v_next,
  p_reason=>v_test_reason,p_request_id=>v_request);
 IF v_receipt IS DISTINCT FROM jsonb_build_object('organization_id',v_company,'previous_owner',v_owner,'owner_id',v_next,'request_id',v_request)
 OR v_receipt IS DISTINCT FROM public.p6_admin_transfer_company_owner(v_company,v_owner,v_next,v_test_reason,v_request)
 THEN RAISE EXCEPTION 'transfer receipt or retry mismatch'; END IF;
 v_read:=public.p6_admin_company_owner_options(v_company,NULL);
 IF v_read->>'owner_id' IS DISTINCT FROM v_next::text OR v_read->>'owner_name' IS DISTINCT FROM 'Administrateur de recette'
 OR v_read->'candidates' IS DISTINCT FROM (jsonb_build_array(jsonb_build_object('id',v_owner,'name','Propriétaire de recette'))||v_other_admins)
 THEN RAISE EXCEPTION 'refreshed ownership or outgoing administrator mismatch'; END IF;
 BEGIN
  PERFORM public.p6_admin_transfer_company_owner(v_company,v_owner,v_next,v_test_reason,gen_random_uuid());
  RAISE EXCEPTION 'stale owner was writable';
 EXCEPTION WHEN serialization_failure THEN IF SQLERRM<>'ORGANIZATION_CONFLICT' THEN RAISE; END IF; END;
 v_receipt:=public.p6_admin_transfer_company_owner(v_company,v_next,v_owner,
   'Restore the original synthetic owner','10000000-0000-4000-8000-000000000092');
 IF v_receipt->>'owner_id' IS DISTINCT FROM v_owner::text
 OR public.p6_admin_company_owner_options(v_company,NULL) IS DISTINCT FROM v_initial
 THEN RAISE EXCEPTION 'reverse transfer did not restore the original profiles and roles'; END IF;
END
$$;
RESET ROLE;
\ir admin-platform-company-owner-transfer-rollback.sql
DO $$
BEGIN
 IF to_regnamespace('p6one_admin_company_owner') IS NOT NULL
  OR NOT EXISTS(SELECT FROM public.organizations WHERE id='10000000-0000-4000-8000-000000000001'
     AND owner_user_id='20000000-0000-4000-8000-000000000001' AND slug='qa-administrator-test')
  OR (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='organization_owner_transferred')<>2
  OR NOT EXISTS(SELECT FROM public.authorization_audit_logs WHERE action_key='organization_owner_transferred'
    AND metadata->>'before_owner'='20000000-0000-4000-8000-000000000001'
    AND metadata->>'after_owner'='20000000-0000-4000-8000-000000000016' AND session_id IS NOT NULL)
  OR NOT EXISTS(SELECT FROM public.authorization_audit_logs WHERE action_key='organization_owner_transferred'
    AND metadata->>'before_owner'='20000000-0000-4000-8000-000000000016'
    AND metadata->>'after_owner'='20000000-0000-4000-8000-000000000001'
    AND reason='Restore the original synthetic owner' AND session_id IS NOT NULL)
  OR NOT EXISTS(SELECT FROM public.organization_members WHERE organization_id='10000000-0000-4000-8000-000000000001'
    AND user_id='20000000-0000-4000-8000-000000000016' AND role='admin')
  OR (SELECT count(*) FROM public.organization_members WHERE organization_id='10000000-0000-4000-8000-000000000001' AND role='owner')<>1
  OR NOT EXISTS(SELECT FROM public.organization_members WHERE organization_id='10000000-0000-4000-8000-000000000002'
    AND user_id='20000000-0000-4000-8000-000000000016' AND role='member')
 THEN RAISE EXCEPTION 'rollback lost audit or changed ownership outside the command'; END IF;
END
$$;
\echo ADMIN_PLATFORM_COMPANY_OWNER_TRANSFER_PASS
