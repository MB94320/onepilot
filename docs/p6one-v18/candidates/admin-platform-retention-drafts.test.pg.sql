\set ON_ERROR_STOP on
\ir admin-platform-organization-designation.test.pg.sql
\ir admin-platform-organization-registry.sql
\ir admin-platform-organization-designation.sql
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('test.aal',true),'iss',current_setting('test.issuer',true))
$$;
ALTER TABLE public.authorization_audit_logs FORCE ROW LEVEL SECURITY;
\ir admin-platform-retention-drafts.sql
INSERT INTO public.privacy_retention_policies(organization_id,data_category,legal_basis,retention_months,action_after_expiry,status,created_by) VALUES
 ('10000000-0000-4000-8000-000000000004','qa-test','Tenant rule untouched',9,'review','draft','10000000-0000-4000-8000-000000000001'),
 (NULL,'qa-other','Rule owned by another actor',7,'review','draft','10000000-0000-4000-8000-000000000002'),
 (NULL,'qa-active','Already effective rule',8,'review','active','10000000-0000-4000-8000-000000000001');
DO $$
BEGIN
 IF (SELECT proargnames FROM pg_proc WHERE oid='public.p6_admin_retention_draft_save(text,text,text,integer,timestamptz,text)'::regprocedure)
    IS DISTINCT FROM ARRAY['p_action','p_category','p_basis','p_months','p_revision','p_reason']
 OR has_function_privilege('anon','public.p6_admin_retention_drafts(text)','execute')
 OR has_function_privilege('service_role','public.p6_admin_retention_draft_save(text,text,text,integer,timestamptz,text)','execute')
 OR has_table_privilege('authenticated','public.privacy_retention_policies','select,update,truncate')
 THEN RAISE EXCEPTION 'retention draft RPC or table ACL mismatch'; END IF;
END
$$;

SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
SET test.session='10000000-0000-4000-8000-000000000008';
SET test.issuer='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
DO $$
DECLARE v_created jsonb; v_updated jsonb; v_archived jsonb; v_category text:='qa-test'; v_reason text:='Verify retention configuration';
BEGIN
 IF public.p6_admin_retention_drafts()->'drafts' IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'another scope, owner or active policy was visible'; END IF;
 BEGIN PERFORM public.p6_admin_retention_draft_save('update','qa-other','Another actor',1,now(),v_reason);
  RAISE EXCEPTION 'another actor policy became writable'; EXCEPTION WHEN no_data_found THEN NULL; END;
 BEGIN PERFORM public.p6_admin_retention_draft_save('update','qa-active','Already active',1,now(),v_reason);
  RAISE EXCEPTION 'active policy became writable'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM public.p6_admin_retention_draft_save('publish',v_category,'Too broad',12,now(),v_reason);
  RAISE EXCEPTION 'publication became available'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('test.issuer','https://other.example/auth/v1',false);
 BEGIN PERFORM public.p6_admin_retention_drafts(); RAISE EXCEPTION 'non-DEMO attained access';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'FOUNDER_DEMO_REQUIRED' THEN RAISE; END IF; END;
 PERFORM set_config('test.issuer','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',false),set_config('test.aal','aal1',false);
 BEGIN PERFORM public.p6_admin_retention_drafts(); RAISE EXCEPTION 'AAL1 attained access';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF; END;
 PERFORM set_config('test.aal','aal2',false),set_config('test.actor','10000000-0000-4000-8000-000000000002',false);
 BEGIN PERFORM public.p6_admin_retention_drafts(); RAISE EXCEPTION 'ordinary actor attained access';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('test.actor','10000000-0000-4000-8000-000000000001',false);
 BEGIN PERFORM public.p6_admin_retention_draft_save('create',v_category,'Test rationale',12,NULL,'simulate audit failure');
  RAISE EXCEPTION 'write succeeded despite audit failure'; EXCEPTION WHEN check_violation THEN NULL; END;
 IF public.p6_admin_retention_drafts()->'drafts' IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'failed audit retained a write'; END IF;
 v_created:=public.p6_admin_retention_draft_save(p_action=>'create',p_category=>v_category,p_basis=>'Test rationale',p_months=>12,p_revision=>NULL,p_reason=>v_reason);
 IF v_created->>'state'<>'draft' OR public.p6_admin_retention_drafts()#>'{drafts,0}' IS DISTINCT FROM v_created
    OR public.p6_admin_retention_draft_save('create',v_category,'Test rationale',12,NULL,v_reason) IS DISTINCT FROM v_created
 THEN RAISE EXCEPTION 'draft was not persisted or idempotent'; END IF;
 v_updated:=public.p6_admin_retention_draft_save('update',v_category,'Revised rationale',18,(v_created->>'revision')::timestamptz,v_reason);
 BEGIN PERFORM public.p6_admin_retention_draft_save('update',v_category,'Stale change',4,(v_created->>'revision')::timestamptz,v_reason);
  RAISE EXCEPTION 'stale overwrite accepted'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 v_archived:=public.p6_admin_retention_draft_save('archive',v_category,NULL,NULL,(v_updated->>'revision')::timestamptz,v_reason);
 IF v_archived->>'state'<>'archived' OR public.p6_admin_retention_drafts()->'drafts' IS DISTINCT FROM '[]'::jsonb
    OR public.p6_admin_retention_draft_save('archive',v_category,NULL,NULL,(v_updated->>'revision')::timestamptz,v_reason) IS DISTINCT FROM v_archived
 THEN RAISE EXCEPTION 'archive mismatch'; END IF;
END
$$;
RESET ROLE;
\ir admin-platform-retention-drafts-rollback.sql
DO $$
BEGIN
 IF to_regnamespace('p6one_admin_retention_drafts') IS NOT NULL OR to_regprocedure('public.p6_admin_retention_drafts(text)') IS NOT NULL
 OR (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='privacy_retention_policy_changed')<>3
 OR NOT EXISTS(SELECT FROM public.authorization_audit_logs WHERE action_key='privacy_retention_policy_changed'
    AND organization_id IS NULL AND session_id IS NOT NULL AND metadata#>>'{before,months}'='12' AND metadata#>>'{after,months}'='18')
 OR NOT EXISTS(SELECT FROM public.privacy_retention_policies WHERE organization_id IS NULL AND data_category='qa-test'
    AND status='archived' AND retention_months=18 AND legal_basis='Revised rationale' AND action_after_expiry='review')
 OR NOT EXISTS(SELECT FROM public.privacy_retention_policies WHERE organization_id='10000000-0000-4000-8000-000000000004'
    AND data_category='qa-test' AND status='draft' AND retention_months=9)
 OR NOT EXISTS(SELECT FROM public.privacy_retention_policies WHERE data_category='qa-active' AND status='active' AND retention_months=8)
 THEN RAISE EXCEPTION 'retention audit or rollback mismatch'; END IF;
END
$$;
\ir admin-platform-retention-drafts.sql
\ir admin-platform-retention-drafts-rollback.sql
\echo ADMIN_PLATFORM_RETENTION_DRAFTS_PASS
