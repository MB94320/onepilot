\set ON_ERROR_STOP on
\ir admin-platform-audit-retention-drafts.test.pg.sql
\ir admin-platform-audit-retention-drafts.sql

-- This independent Audit fixture supplies the pinned event envelope. The real
-- command and its transactional mutation are covered by the ownership fixture.
CREATE FUNCTION public.p6_admin_transfer_company_owner(uuid,uuid,uuid,text,uuid)
RETURNS jsonb LANGUAGE sql AS $$ SELECT NULL::jsonb $$;
CREATE TEMP TABLE ownership_audit_baseline AS SELECT md5(prosrc) body,proacl::text acl,proowner owner
 FROM pg_proc WHERE oid='p6one_admin_platform_audit.read_page(integer)'::regprocedure;
SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
CREATE TEMP TABLE ownership_audit_prior_page AS SELECT public.p6_admin_platform_audit(0) page;
RESET ROLE;

WITH fixtures(id,company,session,old_owner,next_owner,after_role,reason) AS (VALUES
 ('1','10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000008',
  '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','owner','Transfer test company ownership'),
 ('2','10000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000008',
  '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','owner','SENTINEL outside governed company'),
 ('3','10000000-0000-4000-8000-000000000004',NULL,
  '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','owner','SENTINEL no active session recorded'),
 ('4','10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000008',
  '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','manager','SENTINEL unsupported role transition')
)
INSERT INTO public.authorization_audit_logs(id,user_id,target_user_id,organization_id,module_key,action_key,resource_type,
 resource_id,decision,decision_source,reason,session_id,occurred_at,metadata)
SELECT ('42000000-0000-4000-8000-'||lpad(id,12,'0'))::uuid,'10000000-0000-4000-8000-000000000001',next_owner::uuid,company::uuid,
 'administration','organization_owner_transferred','organization',company::uuid,'allow','platform_superadmin',reason,session::uuid,
 statement_timestamp(),jsonb_build_object('before_owner',old_owner,'after_owner',next_owner,
  'previous_owner_before_role','owner','previous_owner_after_role','admin','next_owner_before_role','admin',
  'next_owner_after_role',after_role,'secret','NEVER_MATERIALIZE') FROM fixtures;

\ir admin-platform-audit-company-owner-transfer.sql
SET ROLE authenticated;
DO $$
DECLARE v_page jsonb:=public.p6_admin_platform_audit(0);v_other jsonb:=public.p6_admin_platform_audit(50);
 v_prior jsonb:=(SELECT page FROM ownership_audit_prior_page);
BEGIN
 IF (v_page->>'total')::int<>(v_prior->>'total')::int+1 OR (v_page->>'total')<>(v_other->>'total')
 OR jsonb_array_length(v_page->'rows')<>50
 OR NOT v_page->'rows'@>'[{"action_key":"admin.transfer_company_owner","before_owner":"10000000-0000-4000-8000-000000000002","after_owner":"10000000-0000-4000-8000-000000000003","reason":"Transfer test company ownership"}]'
 OR EXISTS(SELECT FROM jsonb_array_elements(v_page->'rows') p JOIN jsonb_array_elements(v_other->'rows') n ON p->>'id'=n->>'id')
 OR NOT EXISTS(SELECT FROM jsonb_array_elements(v_page->'rows') p JOIN jsonb_array_elements(v_prior->'rows') o
    ON p=o WHERE p->>'action_key'='admin.archive_retention_draft')
 OR v_page::text LIKE '%SENTINEL%' OR v_page::text LIKE '%NEVER_MATERIALIZE%'
 THEN RAISE EXCEPTION 'organization owner audit projection or pagination mismatch: %',v_page; END IF;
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
\ir admin-platform-audit-company-owner-transfer-rollback.sql
DO $$
BEGIN
 IF EXISTS(SELECT FROM ownership_audit_baseline old JOIN pg_proc active ON active.oid='p6one_admin_platform_audit.read_page(integer)'::regprocedure
   WHERE md5(active.prosrc)<>old.body OR active.proacl::text IS DISTINCT FROM old.acl OR active.proowner IS DISTINCT FROM old.owner)
 OR to_regprocedure('public.p6_admin_transfer_company_owner(uuid,uuid,uuid,text,uuid)') IS NULL
 OR (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='organization_owner_transferred')<>4
 THEN RAISE EXCEPTION 'independent Audit rollback changed a command, ACL or source event'; END IF;
END
$$;
SET ROLE authenticated;
SET test.actor='10000000-0000-4000-8000-000000000001';
DO $$ BEGIN IF public.p6_admin_platform_audit(0) IS DISTINCT FROM (SELECT page FROM ownership_audit_prior_page)
 THEN RAISE EXCEPTION 'rollback changed the previous Audit page'; END IF; END $$;
RESET ROLE;
\echo ADMIN_PLATFORM_AUDIT_COMPANY_OWNER_TRANSFER_PASS
