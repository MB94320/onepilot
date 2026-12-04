\set ON_ERROR_STOP on
\ir admin-platform-organization-designation.test.pg.sql
\ir admin-platform-organization-registry.sql
\ir admin-platform-organization-designation.sql
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('test.aal',true),'iss',current_setting('test.issuer',true))
$$;
CREATE TABLE public.platform_plans(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),code text NOT NULL UNIQUE CHECK(code~'^[a-z0-9][a-z0-9_-]{1,63}$'),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 2 AND 120),description text,status text NOT NULL DEFAULT 'draft'
  CHECK(status IN ('draft','active','inactive','archived')),featured boolean NOT NULL DEFAULT false,display_order integer NOT NULL DEFAULT 100,
 created_by uuid NOT NULL REFERENCES auth.users,created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),archived_at timestamptz,
 is_public boolean NOT NULL DEFAULT false,is_qa_only boolean NOT NULL DEFAULT false,
 self_service_enabled boolean NOT NULL DEFAULT false,quote_only boolean NOT NULL DEFAULT false);
CREATE TABLE public.platform_plan_versions(id uuid PRIMARY KEY,plan_id uuid NOT NULL REFERENCES public.platform_plans(id));
ALTER TABLE public.platform_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_plan_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authorization_audit_logs FORCE ROW LEVEL SECURITY;
INSERT INTO public.platform_plans(id,code,name,status,is_public,self_service_enabled,created_by) VALUES
 ('30000000-0000-4000-8000-000000000001','pro','Commercial public','active',true,true,'10000000-0000-4000-8000-000000000001');
INSERT INTO public.platform_plan_versions VALUES('30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001');
INSERT INTO public.platform_plans(code,name,status,is_qa_only,created_by) VALUES
 ('qa-draft-unproved','An unrelated private draft','draft',true,'10000000-0000-4000-8000-000000000001');
\ir admin-platform-plan-drafts.sql

DO $$
BEGIN
 IF (SELECT proargnames FROM pg_proc WHERE oid='public.p6_admin_plan_draft_save(text,text,text,text,timestamptz,text)'::regprocedure)
    IS DISTINCT FROM ARRAY['p_action','p_code','p_name','p_description','p_expected_revision','p_reason']
 OR has_function_privilege('anon','public.p6_admin_plan_draft_save(text,text,text,text,timestamptz,text)','execute')
 OR has_function_privilege('service_role','public.p6_admin_plan_drafts(text)','execute')
 OR has_table_privilege('authenticated','public.platform_plans','UPDATE')
 THEN RAISE EXCEPTION 'platform draft RPC or table ACL mismatch'; END IF;
END
$$;

SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
SET test.session='10000000-0000-4000-8000-000000000008';
SET test.issuer='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
DO $$
DECLARE v_created jsonb; v_updated jsonb; v_archived jsonb; v_code text:='qa-draft-recipe'; v_reason text:='Local catalogue acceptance'; v_page jsonb;
BEGIN
 IF jsonb_array_length(public.p6_admin_plan_drafts()->'drafts')<>0 THEN RAISE EXCEPTION 'unproved or commercial plan leaked'; END IF;
 BEGIN
  PERFORM public.p6_admin_plan_draft_save('update','qa-draft-unproved','Mismatched proof',NULL,now(),v_reason);
  RAISE EXCEPTION 'untouched draft was writable';
 EXCEPTION WHEN no_data_found THEN NULL; END;
 BEGIN
  PERFORM public.p6_admin_plan_draft_save('create','pro','Production price',NULL,NULL,v_reason);
  RAISE EXCEPTION 'commercial plan unexpectedly writable';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('test.issuer','https://other.example/auth/v1',false);
 BEGIN
  PERFORM public.p6_admin_plan_draft_save('create',v_code,'Wrong issuer',NULL,NULL,v_reason);
  RAISE EXCEPTION 'non-DEMO session unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'FOUNDER_DEMO_REQUIRED' THEN RAISE; END IF; END;
 PERFORM set_config('test.issuer','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',false),set_config('test.aal','aal1',false);
 BEGIN
  PERFORM public.p6_admin_plan_drafts(); RAISE EXCEPTION 'AAL1 unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF; END;
 PERFORM set_config('test.aal','aal2',false),set_config('test.actor','10000000-0000-4000-8000-000000000002',false);
 BEGIN
  PERFORM public.p6_admin_plan_drafts(); RAISE EXCEPTION 'ordinary actor unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('test.actor','10000000-0000-4000-8000-000000000001',false);
 v_created:=public.p6_admin_plan_draft_save(p_action=>'create',p_code=>v_code,p_name=>'QA Draft',p_description=>'Initial',p_expected_revision=>NULL,p_reason=>v_reason);
 IF v_created->>'status' IS DISTINCT FROM 'draft' OR v_created IS DISTINCT FROM public.p6_admin_plan_draft_save('create',v_code,'QA Draft','Initial',NULL,v_reason)
    OR public.p6_admin_plan_drafts()#>'{drafts,0}' IS DISTINCT FROM v_created
 THEN RAISE EXCEPTION 'initial receipt or idempotent retry mismatch'; END IF;
 v_updated:=public.p6_admin_plan_draft_save('update',v_code,'QA Draft updated','Revised',(v_created->>'revision')::timestamptz,v_reason);
 BEGIN
  PERFORM public.p6_admin_plan_draft_save('update',v_code,'Stale update',NULL,(v_created->>'revision')::timestamptz,v_reason);
  RAISE EXCEPTION 'stale overwrite accepted';
 EXCEPTION WHEN serialization_failure THEN IF SQLERRM<>'PLAN_DRAFT_CONFLICT' THEN RAISE; END IF; END;
 v_archived:=public.p6_admin_plan_draft_save('archive',v_code,NULL,NULL,(v_updated->>'revision')::timestamptz,v_reason);
 IF v_archived->>'status' IS DISTINCT FROM 'archived' OR public.p6_admin_plan_drafts()->'drafts' IS DISTINCT FROM '[]'::jsonb
    OR v_archived IS DISTINCT FROM public.p6_admin_plan_draft_save('archive',v_code,NULL,NULL,(v_updated->>'revision')::timestamptz,v_reason)
 THEN RAISE EXCEPTION 'archive receipt or idempotency mismatch'; END IF;
 FOR i IN 1..51 LOOP
  PERFORM public.p6_admin_plan_draft_save('create','qa-draft-page-'||lpad(i::text,2,'0'),'Paged draft',NULL,NULL,v_reason);
 END LOOP;
 v_page:=public.p6_admin_plan_drafts();
 IF jsonb_array_length(v_page->'drafts')<>50 OR v_page->>'next_after' IS DISTINCT FROM 'qa-draft-page-50'
    OR public.p6_admin_plan_drafts(v_page->>'next_after')#>>'{drafts,0,code}' IS DISTINCT FROM 'qa-draft-page-51'
 THEN RAISE EXCEPTION 'cursor page integrity mismatch'; END IF;
END
$$;
RESET ROLE;
\ir admin-platform-plan-drafts-rollback.sql
DO $$
BEGIN
 IF to_regnamespace('p6one_admin_plan_drafts') IS NOT NULL OR to_regprocedure('public.p6_admin_plan_drafts(text)') IS NOT NULL
 OR (SELECT count(*) FROM public.authorization_audit_logs WHERE metadata->>'code'='qa-draft-recipe')<>3
 OR NOT EXISTS(SELECT FROM public.authorization_audit_logs WHERE action_key='platform_plan_draft_updated'
  AND metadata#>>'{before,name}'='QA Draft' AND metadata#>>'{after,name}'='QA Draft updated' AND session_id IS NOT NULL)
 OR NOT EXISTS(SELECT FROM public.platform_plans WHERE code='qa-draft-recipe' AND status='archived' AND NOT is_public AND is_qa_only AND NOT self_service_enabled)
 OR (SELECT count(*) FROM public.platform_plan_versions)<>1
 THEN RAISE EXCEPTION 'draft rollback, audited lifecycle or version isolation mismatch'; END IF;
END
$$;
\echo ADMIN_PLATFORM_PLAN_DRAFTS_PASS
