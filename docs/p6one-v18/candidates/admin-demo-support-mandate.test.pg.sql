\set ON_ERROR_STOP on
\ir admin-platform-company-administrator.test.pg.sql
UPDATE public.organization_members SET role='owner' WHERE organization_id='10000000-0000-4000-8000-000000000001'
 AND user_id='20000000-0000-4000-8000-000000000001';
CREATE TEMP TABLE support_membership_baseline AS SELECT to_jsonb(m) row FROM public.organization_members m;
CREATE FUNCTION public.prevent_canonical_audit_mutation() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
 BEGIN RAISE EXCEPTION 'P6ONE_AUDIT_IMMUTABLE' USING ERRCODE='42501'; END $$;
CREATE TRIGGER canonical_audit_immutable BEFORE UPDATE OR DELETE ON public.canonical_audit_events
 FOR EACH ROW EXECUTE FUNCTION public.prevent_canonical_audit_mutation();
\ir admin-demo-support-mandate.sql

DO $$
BEGIN
 IF (SELECT proargnames FROM pg_proc WHERE oid='public.p6_admin_support_mandate_command(uuid,text,text,uuid,text)'::regprocedure)
    IS DISTINCT FROM ARRAY['p_tenant','p_party','p_action','p_request','p_reason']
 OR has_function_privilege('anon','public.p6_admin_support_mandate(uuid,text)','execute')
 OR has_function_privilege('service_role','public.p6_admin_support_mandate_command(uuid,text,text,uuid,text)','execute')
 THEN RAISE EXCEPTION 'support mandate public signature or ACL mismatch'; END IF;
END
$$;
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000006';
SET fixture.aal='aal2';
SET fixture.session='active';
SET fixture.blocked='no';
SET fixture.issuer='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
DO $$
DECLARE v_org uuid:='10000000-0000-4000-8000-000000000001'; v_other uuid:='10000000-0000-4000-8000-000000000002';
 v_request uuid:='30000000-0000-4000-8000-000000000001'; v_other_request uuid:='30000000-0000-4000-8000-000000000002';
 v_result jsonb;
BEGIN
 BEGIN PERFORM public.p6_admin_support_mandate(v_other,'platform'); RAISE EXCEPTION 'cross-company read';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'TENANT_DENIED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.p6_admin_support_mandate_command(v_org,'platform','approve',v_request,'Founder cannot self-approve'); RAISE EXCEPTION 'self approval accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('fixture.aal','aal1',false);
 BEGIN PERFORM public.p6_admin_support_mandate(v_org,'platform'); RAISE EXCEPTION 'AAL1 attained support access';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.aal','aal2',false);
 v_result:=public.p6_admin_support_mandate_command(p_tenant=>v_org,p_party=>'platform',p_action=>'request',p_request=>v_request,p_reason=>'Check synthetic access record');
 IF v_result#>>'{mandate,state}' IS DISTINCT FROM 'pending'
  OR (v_result#>>'{mandate,expires_at}')::timestamptz-(v_result#>>'{mandate,requested_at}')::timestamptz<>interval '2 hours'
  OR public.p6_admin_support_mandate_command(v_org,'platform','request',v_request,'Check synthetic access record') IS DISTINCT FROM v_result
 THEN RAISE EXCEPTION 'support request was not bounded and repeatable'; END IF;
 BEGIN PERFORM public.p6_admin_support_mandate_command(v_org,'platform','request',v_other_request,'Duplicate pending workflow'); RAISE EXCEPTION 'parallel mandate accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM public.p6_admin_support_mandate(v_org,'owner'); RAISE EXCEPTION 'Founder accessed owner decision surface';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000003',false);
 BEGIN PERFORM public.p6_admin_support_mandate_command(v_org,'owner','approve',v_request,'Non-owner must be denied'); RAISE EXCEPTION 'tenant admin approved';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000001',false);
 IF public.p6_admin_support_mandate(v_org,'owner')#>>'{mandate,reason}' IS DISTINCT FROM 'Check synthetic access record'
 THEN RAISE EXCEPTION 'owner cannot read exact administrative request'; END IF;
 BEGIN PERFORM public.p6_admin_support_mandate_command(v_org,'owner','approve',v_request,'Force audit failure'); RAISE EXCEPTION 'write succeeded despite audit failure';
 EXCEPTION WHEN check_violation THEN NULL; END;
 IF public.p6_admin_support_mandate(v_org,'owner')#>>'{mandate,state}' IS DISTINCT FROM 'pending'
 THEN RAISE EXCEPTION 'audit failure changed the mandate'; END IF;
 v_result:=public.p6_admin_support_mandate_command(v_org,'owner','approve',v_request,'Accept bounded administrative support');
 IF v_result#>>'{mandate,state}' IS DISTINCT FROM 'approved' OR
    public.p6_admin_support_mandate_command(v_org,'owner','approve',v_request,'Accept bounded administrative support') IS DISTINCT FROM v_result
 THEN RAISE EXCEPTION 'approval was not recorded exactly once'; END IF;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000006',false);
 IF public.p6_admin_support_mandate(v_org,'platform')#>>'{mandate,state}' IS DISTINCT FROM 'approved'
  OR public.p6one_authorize(v_org,'projects','READ','tenant',NULL) IS TRUE
 THEN RAISE EXCEPTION 'platform readback missing or mandate became data access'; END IF;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000001',false);
 IF public.p6_admin_support_mandate_command(v_org,'owner','revoke',v_request,'Revoke the synthetic support mandate')#>>'{mandate,state}' IS DISTINCT FROM 'revoked'
 THEN RAISE EXCEPTION 'owner revocation not recorded'; END IF;
END
$$;
RESET ROLE;
INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata,occurred_at)
 VALUES('20000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','admin.support_mandate.requested',
  'support_mandate','30000000-0000-4000-8000-000000000003','success','{"reason":"Expired historical support request"}',now()-interval '3 hours');
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000001';
DO $$
BEGIN
 IF public.p6_admin_support_mandate('10000000-0000-4000-8000-000000000001','owner')#>>'{mandate,state}' IS DISTINCT FROM 'expired'
 THEN RAISE EXCEPTION 'historical request did not expire'; END IF;
 BEGIN PERFORM public.p6_admin_support_mandate_command('10000000-0000-4000-8000-000000000001','owner','approve',
  '30000000-0000-4000-8000-000000000003','Late approval must be refused'); RAISE EXCEPTION 'expired mandate approved';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
END
$$;
RESET ROLE;
\ir admin-demo-support-mandate-rollback.sql
DO $$
BEGIN
 IF to_regnamespace('p6one_admin_support_mandate') IS NOT NULL OR to_regprocedure('public.p6_admin_support_mandate(uuid,text)') IS NOT NULL
 OR (SELECT count(*) FROM public.canonical_audit_events WHERE target_type='support_mandate')<>4
 OR EXISTS(SELECT row FROM support_membership_baseline EXCEPT SELECT to_jsonb(m) FROM public.organization_members m)
 THEN RAISE EXCEPTION 'support rollback, audit or membership isolation mismatch'; END IF;
END
$$;
\echo ADMIN_DEMO_SUPPORT_MANDATE_PASS
