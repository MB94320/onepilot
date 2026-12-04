\set ON_ERROR_STOP on
\ir admin-platform-organization-designation.test.pg.sql
\ir admin-platform-organization-registry.sql
\ir admin-platform-organization-designation.sql
ALTER TABLE public.authorization_audit_logs ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ADD COLUMN occurred_at timestamptz NOT NULL DEFAULT statement_timestamp();
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('test.aal',true),'iss',current_setting('test.issuer',true))
$$;
\ir admin-platform-organization-classification.sql
CREATE TEMP TABLE preclassification_members AS SELECT * FROM public.organization_members;

DO $$
BEGIN
 IF (SELECT proargnames FROM pg_proc WHERE oid=to_regprocedure('public.p6_admin_set_company_classification(uuid,uuid,text,text,uuid)'))
    IS DISTINCT FROM ARRAY['p_organization','p_expected_revision','p_status','p_reason','p_request_id']
 OR has_function_privilege('anon','public.p6_admin_company_classification(uuid)','execute')
 OR has_function_privilege('service_role','public.p6_admin_set_company_classification(uuid,uuid,text,text,uuid)','execute')
 OR has_function_privilege('authenticated','p6one_admin_company_classification.current_entry(uuid)','execute')
 THEN RAISE EXCEPTION 'organization classification named RPC or ACL mismatch'; END IF;
END
$$;
SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
SET test.session='10000000-0000-4000-8000-000000000008';
SET test.issuer='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
DO $$
DECLARE
 v_org uuid:='10000000-0000-4000-8000-000000000004';
 v_archive uuid:='10000000-0000-4000-8000-000000000030';
 v_restore uuid:='10000000-0000-4000-8000-000000000031';
 v_reason text:='Administrative QA filing';
 v_entry jsonb;
BEGIN
 v_entry:=public.p6_admin_company_classification(p_organization=>v_org);
 IF v_entry IS DISTINCT FROM jsonb_build_object('id',v_org,'status','current','revision',NULL,'changed_at',NULL,'reason',NULL)
 OR EXISTS(SELECT FROM public.organizations WHERE id=v_org)
 THEN RAISE EXCEPTION 'initial classification or business RLS mismatch'; END IF;
 BEGIN
  PERFORM public.p6_admin_set_company_classification('20000000-0000-4000-8000-000000000006',NULL,'archived',v_reason,v_archive);
  RAISE EXCEPTION 'unrelated QA company was writable';
 EXCEPTION WHEN no_data_found THEN NULL;
 END;
 BEGIN
  PERFORM public.p6_admin_company_classification('20000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'existing tenant outside governed QA set was readable';
 EXCEPTION WHEN no_data_found THEN NULL;
 END;
 PERFORM set_config('test.issuer','https://outside-demo.invalid/auth/v1',false);
 BEGIN
  PERFORM public.p6_admin_company_classification(v_org);
  RAISE EXCEPTION 'different environment admitted';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ENVIRONMENT_DENIED' THEN RAISE; END IF;
 END;
 PERFORM set_config('test.issuer','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',false),set_config('test.aal','aal1',false);
 BEGIN
  PERFORM public.p6_admin_set_company_classification(v_org,NULL,'archived',v_reason,v_archive);
  RAISE EXCEPTION 'AAL1 request unexpectedly writable';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF;
 END;
 PERFORM set_config('test.aal','aal2',false),set_config('test.actor','10000000-0000-4000-8000-000000000002',false);
 BEGIN
  PERFORM public.p6_admin_company_classification(v_org);
  RAISE EXCEPTION 'tenant owner acquired platform read';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF;
 END;
 PERFORM set_config('test.actor','10000000-0000-4000-8000-000000000001',false);
 BEGIN
  PERFORM public.p6_admin_set_company_classification(v_org,NULL,'archived','simulate audit failure',v_archive);
  RAISE EXCEPTION 'archive survived failed audit';
 EXCEPTION WHEN check_violation THEN IF SQLERRM NOT LIKE '%audit_accepts_reason%' THEN RAISE; END IF;
 END;
 IF public.p6_admin_company_classification(v_org) IS DISTINCT FROM v_entry
 THEN RAISE EXCEPTION 'audit failure changed classification'; END IF;

 v_entry:=public.p6_admin_set_company_classification(p_organization=>v_org,p_expected_revision=>NULL,
  p_status=>'archived',p_reason=>v_reason,p_request_id=>v_archive);
 IF v_entry->>'status'<>'archived' OR v_entry->>'revision'<>v_archive::text OR v_entry->>'reason'<>v_reason
 OR v_entry IS DISTINCT FROM public.p6_admin_company_classification(v_org)
 OR v_entry IS DISTINCT FROM public.p6_admin_set_company_classification(v_org,NULL,'archived',v_reason,v_archive)
 THEN RAISE EXCEPTION 'archive, readback or idempotent retry mismatch'; END IF;
 BEGIN
  PERFORM public.p6_admin_set_company_classification(v_org,NULL,'current',v_reason,v_restore);
  RAISE EXCEPTION 'stale revision unexpectedly accepted';
 EXCEPTION WHEN serialization_failure THEN IF SQLERRM<>'ORGANIZATION_CONFLICT' THEN RAISE; END IF;
 END;
 v_entry:=public.p6_admin_set_company_classification(v_org,v_archive,'current',v_reason,v_restore);
 IF v_entry->>'status'<>'current' OR v_entry->>'revision'<>v_restore::text
 OR v_entry IS DISTINCT FROM public.p6_admin_company_classification(v_org)
 THEN RAISE EXCEPTION 'restore or readback mismatch'; END IF;
 BEGIN
  PERFORM public.p6_admin_set_company_classification(v_org,NULL,'archived',v_reason,v_archive);
  RAISE EXCEPTION 'superseded archive unexpectedly applied';
 EXCEPTION WHEN serialization_failure THEN IF SQLERRM<>'ORGANIZATION_CONFLICT' THEN RAISE; END IF;
 END;
END
$$;
RESET ROLE;

\ir admin-platform-organization-classification-rollback.sql
DO $$
BEGIN
 IF to_regnamespace('p6one_admin_company_classification') IS NOT NULL
 OR NOT EXISTS(SELECT FROM public.organizations WHERE slug='qa-example' AND name='QA Renamed'
               AND NOT administrative_archived AND administrative_classification_revision='10000000-0000-4000-8000-000000000031')
 OR (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='organization_classification_changed')<>2
 OR NOT EXISTS(SELECT FROM public.authorization_audit_logs WHERE action_key='organization_classification_changed'
               AND metadata->>'before_status'='current' AND metadata->>'after_status'='archived' AND session_id IS NOT NULL)
 OR EXISTS((SELECT * FROM public.organization_members EXCEPT SELECT * FROM preclassification_members)
           UNION ALL (SELECT * FROM preclassification_members EXCEPT SELECT * FROM public.organization_members))
 THEN RAISE EXCEPTION 'classification rollback, audit or business boundaries mismatch'; END IF;
END
$$;
\ir admin-platform-organization-classification.sql
SET ROLE authenticated;
DO $$
BEGIN
 IF public.p6_admin_company_classification('10000000-0000-4000-8000-000000000004')->>'revision'
    IS DISTINCT FROM '10000000-0000-4000-8000-000000000031'
 THEN RAISE EXCEPTION 'reinstallation lost state'; END IF;
END
$$;
RESET ROLE;
\echo ADMIN_PLATFORM_ORGANIZATION_CLASSIFICATION_PASS
