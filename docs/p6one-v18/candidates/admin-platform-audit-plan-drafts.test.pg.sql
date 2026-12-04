\set ON_ERROR_STOP on
\ir admin-platform-audit-organization-reason.test.pg.sql
\ir admin-platform-audit-organization-reason.sql

-- Canonical command payloads from admin-platform-plan-drafts.sql. Add decoys
-- from a tenant, an unrelated resource and an orphan update.
WITH fixtures(id,key,plan,tenant,actor,reason,code,before_name,after_name,before_desc,after_desc,previous,next,resource) AS (VALUES
 ('1','created','10',NULL,'1','Create a private draft','qa-draft-test',NULL,'Draft offer',NULL,NULL,NULL,'draft','platform_plan'),
 ('2','updated','10',NULL,'1','Change catalogue copy','qa-draft-test','Draft offer','Draft offer revised',NULL,'New text','draft','draft','platform_plan'),
 ('3','archived','10',NULL,'1','Archive the internal draft','qa-draft-test','Draft offer revised','Draft offer revised','New text','New text','draft','archived','platform_plan'),
 ('4','updated','11',NULL,'1','SENTINEL orphan update','qa-draft-orphan','Before','After',NULL,NULL,'draft','draft','platform_plan'),
 ('5','updated','10','4','1','SENTINEL wrong context','qa-draft-test','Before','After',NULL,NULL,'draft','draft','platform_plan'),
 ('6','created','10',NULL,'1','SENTINEL wrong resource','qa-draft-other',NULL,'Draft offer',NULL,NULL,NULL,'draft','organization'),
 ('7','created','13',NULL,'1','SENTINEL public plan','pro',NULL,'Commercial offer',NULL,NULL,NULL,'draft','platform_plan')
)
INSERT INTO public.authorization_audit_logs(id,user_id,organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,session_id,occurred_at,metadata)
SELECT ('30000000-0000-4000-8000-'||lpad(id,12,'0'))::uuid,('10000000-0000-4000-8000-'||lpad(actor,12,'0'))::uuid,
 CASE WHEN tenant IS NOT NULL THEN ('10000000-0000-4000-8000-'||lpad(tenant,12,'0'))::uuid END,
 'administration','platform_plan_draft_'||key,resource,('30000000-0000-4000-8000-'||lpad(plan,12,'0'))::uuid,
 'allow','platform_superadmin',reason,'10000000-0000-4000-8000-000000000008',statement_timestamp()+id::int*interval '1 second',
 jsonb_build_object('code',code,'SENTINEL','private command metadata','before',CASE WHEN previous IS NOT NULL
  THEN jsonb_build_object('code',code,'name',before_name,'description',before_desc,'status',previous,'revision','private-revision') END,
  'after',jsonb_build_object('code',code,'name',after_name,'description',after_desc,'status',next,'revision','private-revision'))
FROM fixtures;
INSERT INTO public.canonical_audit_events(id,actor_user_id,action_key,target_type,result,occurred_at,metadata)
 SELECT n+1000,'10000000-0000-4000-8000-000000000001','admin.people.read','account','success',
        statement_timestamp()-n*interval '1 day','{"authority_source":"platform_superadmin"}'::jsonb
 FROM generate_series(1,55) n;
CREATE TEMP TABLE plan_draft_baseline AS SELECT md5(prosrc) body,proacl::text acl,proowner owner
 FROM pg_proc WHERE oid='p6one_admin_platform_audit.read_page(integer)'::regprocedure;
GRANT SELECT ON plan_draft_baseline TO authenticated;
SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
SET test.session='10000000-0000-4000-8000-000000000008';
CREATE TEMP TABLE plan_draft_initial_pages AS SELECT public.p6_admin_platform_audit(0) page;
RESET ROLE;

\ir admin-platform-audit-plan-drafts.sql
SET ROLE authenticated;
DO $$
DECLARE v_page jsonb:=public.p6_admin_platform_audit(0); v_next jsonb:=public.p6_admin_platform_audit(50);
 v_old jsonb:=(SELECT page FROM plan_draft_initial_pages);
BEGIN
 IF (v_page->>'total')::int<>(v_old->>'total')::int+3 OR (v_page->>'total')<>(v_next->>'total')
  OR jsonb_array_length(v_page->'rows')<>50 OR (v_next->>'offset')::int<>50
  OR NOT v_page->'rows'@>'[{"action_key":"admin.create_plan_draft","draft_code":"qa-draft-test","reason":"Create a private draft","before_name":null,"after_name":"Draft offer","before_status":null,"after_status":"draft"}]'
  OR NOT v_page->'rows'@>'[{"action_key":"admin.update_plan_draft","reason":"Change catalogue copy","before_description":null,"after_description":"New text","before_status":"draft","after_status":"draft"}]'
  OR NOT v_page->'rows'@>'[{"action_key":"admin.archive_plan_draft","reason":"Archive the internal draft","before_name":"Draft offer revised","after_name":"Draft offer revised","before_status":"draft","after_status":"archived"}]'
  OR EXISTS(SELECT FROM jsonb_array_elements(v_page->'rows') p JOIN jsonb_array_elements(v_next->'rows') n ON p->>'id'=n->>'id')
  OR NOT EXISTS(SELECT FROM jsonb_array_elements(v_page->'rows') p JOIN jsonb_array_elements(v_old->'rows') o
    ON p=o WHERE p->>'action_key'='admin.rename_organization')
  OR v_page::text LIKE '%SENTINEL%' OR v_page::text LIKE '%private-revision%'
 THEN RAISE EXCEPTION 'platform draft events, bounded payload or page ordering mismatch'; END IF;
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

\ir admin-platform-audit-plan-drafts-rollback.sql
DO $$
BEGIN
 IF EXISTS(SELECT FROM plan_draft_baseline old JOIN pg_proc active ON active.oid='p6one_admin_platform_audit.read_page(integer)'::regprocedure
   WHERE md5(active.prosrc)<>old.body OR active.proacl::text IS DISTINCT FROM old.acl OR active.proowner IS DISTINCT FROM old.owner)
  OR (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key LIKE 'platform_plan_draft_%')<>7
 THEN RAISE EXCEPTION 'rollback changed Audit ACL, owner, body or source rows'; END IF;
END
$$;
SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
DO $$ BEGIN IF public.p6_admin_platform_audit(0) IS DISTINCT FROM (SELECT page FROM plan_draft_initial_pages)
 THEN RAISE EXCEPTION 'rollback changed the existing Audit payload'; END IF; END $$;
RESET ROLE;
\echo ADMIN_PLATFORM_AUDIT_PLAN_DRAFTS_PASS
