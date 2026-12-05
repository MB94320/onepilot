\set ON_ERROR_STOP on
\ir admin-executive-tenant-profiles.test.pg.sql
\ir admin-executive-tenant-profiles.sql

CREATE TEMP TABLE lifecycle_baseline AS
 SELECT oid,prosrc,proacl::text acl,proowner FROM pg_proc WHERE oid IN (
 'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'::regprocedure,
 'p6one_admin_organization_members.read_page(uuid,uuid)'::regprocedure
 );
\ir admin-platform-company-membership-lifecycle.sql

CREATE FUNCTION public.fixture_company_lifecycle_revision() RETURNS text LANGUAGE sql SECURITY INVOKER AS $$
 SELECT value->>'lifecycle_revision'
 FROM jsonb_array_elements(public.p6_admin_platform_organization_members('10000000-0000-4000-8000-000000000001')->'members')
 WHERE value->>'user_id'='20000000-0000-4000-8000-000000000016'
$$;

CREATE FUNCTION public.fixture_company_lifecycle(p_action text,p_revision text,p_target int DEFAULT 16,p_tenant int DEFAULT 1)
 RETURNS jsonb LANGUAGE sql SECURITY INVOKER AS $$
 SELECT public.p6_admin_command(p_scope=>'platform',p_tenant=>('10000000-0000-4000-8000-00000000000'||p_tenant)::uuid,
  p_action=>p_action,p_target=>('20000000-0000-4000-8000-'||lpad(p_target::text,12,'0'))::uuid,
  p_reason=>'Synthetic company lifecycle verification',p_payload=>jsonb_build_object('expected_role','member','expected_revision',p_revision))
$$;

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000006';
SET fixture.aal='aal2';
SET fixture.session='active';
SET fixture.issuer='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.seats='1';
DO $$
DECLARE original text; current_revision text; reply jsonb;
BEGIN
 original:=public.fixture_company_lifecycle_revision();
 IF original IS NULL THEN RAISE EXCEPTION 'Eligible synthetic member missing an optimistic revision'; END IF;
 BEGIN PERFORM public.fixture_company_lifecycle('suspend_membership',original,16,2); RAISE EXCEPTION 'Cross-tenant mutation allowed';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'TENANT_DENIED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.fixture_company_lifecycle('suspend_membership',original,1); RAISE EXCEPTION 'Owner mutation allowed';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.fixture_company_lifecycle('suspend_membership',original,17); RAISE EXCEPTION 'Ineligible target allowed';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000003',false);
 BEGIN PERFORM public.fixture_company_lifecycle('suspend_membership',original); RAISE EXCEPTION 'Unauthorized tenant administrator allowed';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000006',false),set_config('fixture.aal','aal1',false);
 BEGIN PERFORM public.fixture_company_lifecycle('suspend_membership',original); RAISE EXCEPTION 'AAL1 mutation allowed';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.aal','aal2',false);
 reply:=public.fixture_company_lifecycle('suspend_membership',original);
 IF reply#>>'{result,status}' IS DISTINCT FROM 'suspended'
  OR reply#>>'{audit_context,authority_source}' IS DISTINCT FROM 'platform_superadmin'
  OR reply#>>'{audit_context,active_context}' IS NOT NULL OR reply#>>'{audit_context,session_id}' IS NULL
 THEN RAISE EXCEPTION 'Unsound suspension receipt'; END IF;
 BEGIN PERFORM public.fixture_company_lifecycle('reactivate_membership',original); RAISE EXCEPTION 'Stale revision replay allowed';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'CONFLICT' THEN RAISE; END IF; END;
 current_revision:=public.fixture_company_lifecycle_revision();
 PERFORM set_config('fixture.seats','0',false);
 BEGIN PERFORM public.fixture_company_lifecycle('reactivate_membership',current_revision); RAISE EXCEPTION 'Seat over-allocation allowed';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'SEAT_LIMIT_EXCEEDED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.seats','1',false);
 IF public.fixture_company_lifecycle('reactivate_membership',current_revision)#>>'{result,status}' IS DISTINCT FROM 'active'
  THEN RAISE EXCEPTION 'Reactivation failed'; END IF;
 IF public.fixture_company_lifecycle('revoke_membership',public.fixture_company_lifecycle_revision())#>>'{result,status}' IS DISTINCT FROM 'revoked'
  OR public.fixture_company_lifecycle_revision() IS NOT NULL THEN RAISE EXCEPTION 'Revocation failed'; END IF;
END
$$;
RESET ROLE;

\ir admin-platform-company-membership-lifecycle-rollback.sql
DO $$
BEGIN
 IF EXISTS(SELECT FROM lifecycle_baseline base JOIN pg_proc active USING (oid)
  WHERE active.prosrc IS DISTINCT FROM base.prosrc OR active.proacl::text IS DISTINCT FROM base.acl OR active.proowner IS DISTINCT FROM base.proowner)
 OR EXISTS(SELECT FROM public.organization_members WHERE organization_id='10000000-0000-4000-8000-000000000001'
  AND user_id='20000000-0000-4000-8000-000000000006')
 OR NOT EXISTS(SELECT FROM public.organization_members WHERE organization_id='10000000-0000-4000-8000-000000000002'
  AND user_id='20000000-0000-4000-8000-000000000016' AND status='active')
 OR NOT EXISTS(SELECT FROM public.organization_members WHERE organization_id='10000000-0000-4000-8000-000000000001'
  AND user_id='20000000-0000-4000-8000-000000000016' AND status='revoked' AND role='member')
 OR (SELECT count(*) FROM public.canonical_audit_events WHERE organization_id='10000000-0000-4000-8000-000000000001'
  AND target_id='20000000-0000-4000-8000-000000000016' AND metadata->>'scope'='platform'
  AND action_key IN ('admin.suspend_membership','admin.reactivate_membership','admin.revoke_membership'))<>3
 THEN RAISE EXCEPTION 'Rollback or retained memberships and audit boundary mismatch'; END IF;
END
$$;
\echo ADMIN_PLATFORM_COMPANY_MEMBERSHIP_LIFECYCLE_PASS
