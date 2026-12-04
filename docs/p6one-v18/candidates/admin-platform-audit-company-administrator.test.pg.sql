\set ON_ERROR_STOP on
\ir admin-platform-audit-company-owner-transfer.test.pg.sql
\ir admin-platform-audit-company-owner-transfer.sql

WITH fixture(id,scope,authority,tenant_check,before_role,after_role,reason) AS (VALUES
 (1201,'platform','platform_superadmin',true,'member','admin','Appoint test company administrator'),
 (1202,'platform','platform_superadmin',true,'admin','member','Restore previous membership role'),
 (1203,'tenant','tenant_owner',true,'member','admin','PRIVATE TENANT MOTIVE'),
 (1204,'platform','platform_superadmin',false,'member','admin','PRIVATE WRONG TENANT'),
 (1205,'platform','platform_superadmin',true,'owner','member','PRIVATE UNSUPPORTED TRANSITION')
), ids(actor,company,member,other) AS (VALUES (
 '10000000-0000-4000-8000-000000000001'::uuid,'10000000-0000-4000-8000-000000000004'::uuid,
 '10000000-0000-4000-8000-000000000003'::uuid,'10000000-0000-4000-8000-000000000005'::uuid))
INSERT INTO public.canonical_audit_events(id,actor_user_id,organization_id,action_key,target_type,target_id,result,metadata,occurred_at)
SELECT id,actor,company,'admin.set_membership_role','membership',member,'success',jsonb_build_object(
 'actor',actor,'scope',scope,'authority_source',authority,'active_context',NULL,'target_tenant',CASE WHEN tenant_check THEN company ELSE other END,
 'session_id','10000000-0000-4000-8000-000000000008','reason',reason,'extra','PRIVATE RAW METADATA',
 'previous_state',jsonb_build_object('role',before_role,'status','active'),
 'resulting_state',jsonb_build_object('role',after_role,'status','active','organization_id',company,'user_id',member)),
 statement_timestamp() FROM fixture CROSS JOIN ids;

CREATE TEMP TABLE admin_role_audit_function AS SELECT md5(prosrc) body,proacl::text acl,proowner owner
 FROM pg_proc WHERE oid='p6one_admin_platform_audit.read_page(integer)'::regprocedure;
SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
CREATE TEMP TABLE admin_role_audit_prior AS SELECT public.p6_admin_platform_audit(0) first,public.p6_admin_platform_audit(50) next;
RESET ROLE;

\ir admin-platform-audit-company-administrator.sql
SET ROLE authenticated;
DO $$
DECLARE v_page jsonb:=public.p6_admin_platform_audit(0);v_other jsonb:=public.p6_admin_platform_audit(50);
 v_first jsonb:=(SELECT first FROM admin_role_audit_prior);v_second jsonb:=(SELECT next FROM admin_role_audit_prior);
BEGIN
 IF v_page->>'total' IS DISTINCT FROM v_first->>'total' OR v_other IS DISTINCT FROM v_second
 OR (SELECT jsonb_agg(CASE WHEN line->>'id' IN ('1201','1202') THEN line-'reason'-'before_role'-'after_role' ELSE line END ORDER BY n)
  FROM jsonb_array_elements(v_page->'rows') WITH ORDINALITY AS rows(line,n)) IS DISTINCT FROM v_first->'rows'
 OR NOT v_page->'rows'@>'[{"id":"1201","before_role":"member","after_role":"admin","reason":"Appoint test company administrator"}]'
 OR NOT v_page->'rows'@>'[{"id":"1202","before_role":"admin","after_role":"member","reason":"Restore previous membership role"}]'
 OR v_page::text LIKE '%PRIVATE%'
 THEN RAISE EXCEPTION 'company administrator audit scope, pagination or detail mismatch'; END IF;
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

\ir admin-platform-audit-company-administrator-rollback.sql
DO $$ BEGIN
 IF EXISTS(SELECT FROM admin_role_audit_function old JOIN pg_proc active ON active.oid='p6one_admin_platform_audit.read_page(integer)'::regprocedure
   WHERE md5(active.prosrc)<>old.body OR active.proacl::text IS DISTINCT FROM old.acl OR active.proowner IS DISTINCT FROM old.owner)
 OR (SELECT count(*) FROM public.canonical_audit_events WHERE id BETWEEN 1201 AND 1205)<>5
 THEN RAISE EXCEPTION 'Audit rollback changed an ACL or source event'; END IF;
END $$;
SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
DO $$ BEGIN IF public.p6_admin_platform_audit(0) IS DISTINCT FROM (SELECT first FROM admin_role_audit_prior)
 THEN RAISE EXCEPTION 'rollback changed the previous Audit page'; END IF; END $$;
RESET ROLE;
\echo ADMIN_PLATFORM_AUDIT_COMPANY_ADMINISTRATOR_PASS
