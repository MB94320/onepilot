\set ON_ERROR_STOP on
\ir admin-platform-audit-plan-drafts.test.pg.sql
\ir admin-platform-audit-plan-drafts.sql
\ir admin-platform-retention-drafts.sql
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('test.aal',true),'iss',current_setting('test.issuer',true))
$$;

SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
SET test.session='10000000-0000-4000-8000-000000000008';
SET test.issuer='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
DO $$
DECLARE v_created jsonb; v_updated jsonb;
BEGIN
 v_created:=public.p6_admin_retention_draft_save('create','qa-audit-retention','Test rationale',12,NULL,'Create retention test draft');
 v_updated:=public.p6_admin_retention_draft_save('update','qa-audit-retention','Revised rationale',18,(v_created->>'revision')::timestamptz,'Update retention test draft');
 PERFORM public.p6_admin_retention_draft_save('archive','qa-audit-retention',NULL,NULL,(v_updated->>'revision')::timestamptz,'Archive retention test draft');
END
$$;
CREATE TEMP TABLE retention_audit_prior_page AS SELECT public.p6_admin_platform_audit(0) page;
RESET ROLE;

-- Historical non-draft/tenant/malformed payloads with the same old action must stay out.
WITH fixtures(id,tenant,operation,category,next_state,months) AS (VALUES
 ('1','10000000-0000-4000-8000-000000000004','create','qa-tenant','draft',12),
 ('2',NULL,'create','qa-active','active',12),
 ('3',NULL,'create','live','draft',12),
 ('4',NULL,'create','qa-invalid','draft',1201),
 ('5',NULL,'update','qa-orphan','draft',12)
)
INSERT INTO public.authorization_audit_logs(id,user_id,organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,session_id,occurred_at,metadata)
SELECT ('40000000-0000-4000-8000-'||lpad(id,12,'0'))::uuid,'10000000-0000-4000-8000-000000000001',tenant::uuid,
 'administration','privacy_retention_policy_changed','privacy_retention_policy',('50000000-0000-4000-8000-'||lpad(id,12,'0'))::uuid,
 'allow','platform_superadmin','SENTINEL excluded policy','10000000-0000-4000-8000-000000000008',statement_timestamp(),
 jsonb_build_object('category',category,'operation',operation,'before',CASE WHEN operation='update'
    THEN jsonb_build_object('category',category,'basis','Before','months',6,'state','draft') END,
   'after',jsonb_build_object('category',category,'basis','After','months',months,'state',next_state)) FROM fixtures;
CREATE TEMP TABLE retention_audit_baseline AS SELECT md5(prosrc) body,proacl::text acl,proowner owner
 FROM pg_proc WHERE oid='p6one_admin_platform_audit.read_page(integer)'::regprocedure;

\ir admin-platform-audit-retention-drafts.sql
SET ROLE authenticated;
DO $$
DECLARE v_page jsonb:=public.p6_admin_platform_audit(0);v_other jsonb:=public.p6_admin_platform_audit(50);
 v_prior jsonb:=(SELECT page FROM retention_audit_prior_page);
BEGIN
 IF (v_page->>'total')::int<>(v_prior->>'total')::int+3 OR (v_page->>'total')<>(v_other->>'total')
 OR jsonb_array_length(v_page->'rows')<>50 OR (v_other->>'offset')::int<>50
 OR NOT v_page->'rows'@>'[{"action_key":"admin.create_retention_draft","retention_category":"qa-audit-retention","reason":"Create retention test draft","before_basis":null,"after_basis":"Test rationale","before_months":null,"after_months":12,"before_status":null,"after_status":"draft"}]'
 OR NOT v_page->'rows'@>'[{"action_key":"admin.update_retention_draft","reason":"Update retention test draft","before_basis":"Test rationale","after_basis":"Revised rationale","before_months":12,"after_months":18,"before_status":"draft","after_status":"draft"}]'
 OR NOT v_page->'rows'@>'[{"action_key":"admin.archive_retention_draft","reason":"Archive retention test draft","before_months":18,"after_months":18,"before_status":"draft","after_status":"archived"}]'
 OR EXISTS(SELECT FROM jsonb_array_elements(v_page->'rows') p JOIN jsonb_array_elements(v_other->'rows') n ON p->>'id'=n->>'id')
 OR NOT EXISTS(SELECT FROM jsonb_array_elements(v_page->'rows') p JOIN jsonb_array_elements(v_prior->'rows') o
    ON p=o WHERE p->>'action_key'='admin.archive_plan_draft')
 OR v_page::text LIKE '%SENTINEL%' OR v_page::text LIKE '%"revision"%'
 THEN RAISE EXCEPTION 'retention draft audit projection, historical preservation or pagination mismatch'; END IF;
END
$$;
SET test.aal='aal1';
DO $$ BEGIN PERFORM public.p6_admin_platform_audit(0); RAISE EXCEPTION 'AAL1 escaped Audit guard';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF; END $$;
SET test.aal='aal2';
SET test.actor='10000000-0000-4000-8000-000000000003';
DO $$ BEGIN PERFORM public.p6_admin_platform_audit(0); RAISE EXCEPTION 'Tenant administrator escaped Audit guard';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END $$;
RESET ROLE;

\ir admin-platform-audit-retention-drafts-rollback.sql
DO $$
BEGIN
 IF EXISTS(SELECT FROM retention_audit_baseline old JOIN pg_proc active ON active.oid='p6one_admin_platform_audit.read_page(integer)'::regprocedure
   WHERE md5(active.prosrc)<>old.body OR active.proacl::text IS DISTINCT FROM old.acl OR active.proowner IS DISTINCT FROM old.owner)
 OR to_regprocedure('public.p6_admin_retention_draft_save(text,text,text,integer,timestamptz,text)') IS NULL
 OR (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='privacy_retention_policy_changed')<>8
 THEN RAISE EXCEPTION 'independent Audit rollback changed a command, ACL or source event'; END IF;
END
$$;
SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
DO $$ BEGIN IF public.p6_admin_platform_audit(0) IS DISTINCT FROM (SELECT page FROM retention_audit_prior_page)
 THEN RAISE EXCEPTION 'rollback changed the previous Audit page'; END IF; END $$;
RESET ROLE;
\echo ADMIN_PLATFORM_AUDIT_RETENTION_DRAFTS_PASS
