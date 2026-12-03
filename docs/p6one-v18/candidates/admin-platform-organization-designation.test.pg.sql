\set ON_ERROR_STOP on
\ir admin-platform-organization-registry.test.pg.sql
\ir admin-platform-organization-registry.sql
ALTER TABLE public.organizations ADD COLUMN updated_at timestamptz NOT NULL DEFAULT statement_timestamp();
\ir admin-platform-organization-designation.sql

DO $$
BEGIN
 IF (SELECT proargnames FROM pg_proc WHERE oid=to_regprocedure('public.p6_admin_organization_designation(uuid)'))
    IS DISTINCT FROM ARRAY['p_organization']
 OR (SELECT proargnames FROM pg_proc WHERE oid=to_regprocedure('public.p6_admin_rename_organization(uuid,text,text,text)'))
    IS DISTINCT FROM ARRAY['p_organization','p_expected_name','p_name','p_reason']
 OR has_function_privilege('anon','public.p6_admin_rename_organization(uuid,text,text,text)','execute')
 OR has_function_privilege('service_role','public.p6_admin_rename_organization(uuid,text,text,text)','execute')
 OR has_function_privilege('authenticated','p6one_admin_organization_designation.governed_company(uuid)','execute')
 THEN RAISE EXCEPTION 'organization designation named RPC or ACL mismatch'; END IF;
END
$$;
SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
SET test.session='10000000-0000-4000-8000-000000000008';
DO $$
DECLARE
 v_org uuid:='10000000-0000-4000-8000-000000000004';
 v_member_tenant uuid:='20000000-0000-4000-8000-000000000001';
 v_foreign uuid:='20000000-0000-4000-8000-000000000006';
 v_reason text:='Administrative QA rename';
 v_receipt jsonb;
BEGIN
 IF EXISTS(SELECT FROM public.organizations WHERE id=v_org)
 THEN RAISE EXCEPTION 'direct business RLS unexpectedly expanded'; END IF;
 v_receipt:=public.p6_admin_organization_designation(p_organization=>v_org);
 IF v_receipt IS DISTINCT FROM jsonb_build_object('id',v_org,'name','QA Company')
 THEN RAISE EXCEPTION 'eligible designation not returned'; END IF;
 BEGIN
  PERFORM public.p6_admin_rename_organization(v_member_tenant,'ORION','Must stay unchanged',v_reason);
  RAISE EXCEPTION 'existing tenant outside governed QA set was writable';
 EXCEPTION WHEN no_data_found THEN NULL;
 END;
 BEGIN
  PERFORM public.p6_admin_organization_designation(v_foreign);
  RAISE EXCEPTION 'unrelated QA company was readable';
 EXCEPTION WHEN no_data_found THEN NULL;
 END;
 PERFORM set_config('test.aal','aal1',false);
 BEGIN
  PERFORM public.p6_admin_rename_organization(v_org,'QA Company','QA Renamed',v_reason);
  RAISE EXCEPTION 'AAL1 request unexpectedly writable';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF;
 END;
 PERFORM set_config('test.aal','aal2',false),set_config('test.actor','10000000-0000-4000-8000-000000000002',false);
 BEGIN
  PERFORM public.p6_admin_rename_organization(v_org,'QA Company','QA Renamed',v_reason);
  RAISE EXCEPTION 'tenant owner acquired platform write';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF;
 END;
 PERFORM set_config('test.actor','10000000-0000-4000-8000-000000000001',false);
 v_receipt:=public.p6_admin_rename_organization(p_organization=>v_org,p_expected_name=>'QA Company',p_name=>'QA Renamed',p_reason=>v_reason);
 IF v_receipt IS DISTINCT FROM jsonb_build_object('id',v_org,'name','QA Renamed')
 OR v_receipt IS DISTINCT FROM public.p6_admin_organization_designation(v_org)
 OR v_receipt IS DISTINCT FROM public.p6_admin_rename_organization(v_org,'QA Company','QA Renamed',v_reason)
 THEN RAISE EXCEPTION 'rename, readback or idempotent retry mismatch'; END IF;
 BEGIN
  PERFORM public.p6_admin_rename_organization(v_org,'QA Company','QA Conflict',v_reason);
  RAISE EXCEPTION 'stale change unexpectedly accepted';
 EXCEPTION WHEN serialization_failure THEN IF SQLERRM<>'ORGANIZATION_CONFLICT' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.p6_admin_rename_organization(v_org,'QA Renamed','QA Audit Failure','simulate audit failure');
  RAISE EXCEPTION 'write survived failed audit';
 EXCEPTION WHEN check_violation THEN IF SQLERRM NOT LIKE '%audit_accepts_reason%' THEN RAISE; END IF;
 END;
 IF (public.p6_admin_platform_organization_registry(0,'name','QA Renamed')->>'total')::integer<>1
 OR (public.p6_admin_platform_organization_registry(0,'name','QA Company')->>'total')::integer<>0
 THEN RAISE EXCEPTION 'registry did not follow designation'; END IF;
END
$$;
RESET ROLE;

DO $$
BEGIN
 IF NOT EXISTS(SELECT FROM public.organizations WHERE id='10000000-0000-4000-8000-000000000004'
  AND name='QA Renamed' AND slug='qa-example' AND type='company' AND owner_user_id='10000000-0000-4000-8000-000000000002')
 OR (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='organization_designation_changed')<>1
 OR NOT EXISTS(SELECT FROM public.authorization_audit_logs WHERE action_key='organization_designation_changed'
  AND metadata->>'before_name'='QA Company' AND metadata->>'after_name'='QA Renamed' AND session_id IS NOT NULL)
 OR (SELECT count(*) FROM public.organization_members)<>60
 THEN RAISE EXCEPTION 'designation scope and transactional audit mismatch'; END IF;
END
$$;

\ir admin-platform-organization-designation-rollback.sql
DO $$
BEGIN
 IF to_regnamespace('p6one_admin_organization_designation') IS NOT NULL
 OR to_regprocedure('public.p6_admin_rename_organization(uuid,text,text,text)') IS NOT NULL
 OR NOT EXISTS(SELECT FROM public.organizations WHERE slug='qa-example' AND name='QA Renamed')
 OR (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='organization_designation_changed')<>1
 THEN RAISE EXCEPTION 'rollback did not retain the approved local mutation evidence'; END IF;
END
$$;
\ir admin-platform-organization-registry-rollback.sql
\echo ADMIN_PLATFORM_ORGANIZATION_DESIGNATION_PASS
