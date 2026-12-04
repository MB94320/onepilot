\set ON_ERROR_STOP on
\ir admin-tenant-membership-revoke.test.pg.sql
\ir admin-tenant-membership-revoke.sql

CREATE TEMP TABLE fixture_archive_baseline AS SELECT to_jsonb(m) AS membership FROM public.organization_members m;
\ir admin-tenant-membership-archive.sql

DO $$
BEGIN
 IF has_function_privilege('anon','public.p6_admin_membership_archive_status(uuid,uuid)','EXECUTE')
 OR has_function_privilege('service_role','p6one_admin_membership.read_archive(uuid,uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.p6_admin_membership_archive_status(uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Invalid archive RPC ACL'; END IF;
END
$$;

CREATE FUNCTION public.fixture_archive(p_recipient integer,p_reason text DEFAULT 'Synthetic archive verification',p_tenant integer DEFAULT 1)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER AS $$
 SELECT public.p6_admin_command(p_scope=>'tenant',p_tenant=>('10000000-0000-4000-8000-00000000000'||p_tenant)::uuid,
  p_action=>'archive_membership',p_target=>('20000000-0000-4000-8000-'||lpad(p_recipient::text,12,'0'))::uuid,
  p_reason=>p_reason,p_payload=>'{}'::jsonb)
$$;

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal2';
SET fixture.session='active';
SET fixture.blocked='no';
DO $$
DECLARE
 v_tenant uuid:='10000000-0000-4000-8000-000000000001';
 v_target uuid:='20000000-0000-4000-8000-000000000004';
 v_before jsonb;
 v_written jsonb;
 v_after jsonb;
BEGIN
 v_before:=public.p6_admin_membership_archive_status(p_tenant=>v_tenant,p_target=>v_target);
 IF v_before->>'status' IS DISTINCT FROM 'revoked' OR v_before->>'revoked_at' IS NULL
 OR v_before->'archived_at' IS DISTINCT FROM 'null'::jsonb
 THEN RAISE EXCEPTION 'Pending archival does not preserve the revocation state'; END IF;

 BEGIN
  PERFORM public.fixture_archive(4,'Force audit failure');
  RAISE EXCEPTION 'Archive returned success despite a failed canonical audit';
 EXCEPTION WHEN check_violation THEN IF SQLERRM NOT LIKE '%fixture_audit_accepts_reason%' THEN RAISE; END IF;
 END;
 IF public.p6_admin_membership_archive_status(v_tenant,v_target) IS DISTINCT FROM v_before
 THEN RAISE EXCEPTION 'Failed audit changed the archive state'; END IF;

 v_written:=public.fixture_archive(4)->'result';
 v_after:=public.p6_admin_membership_archive_status(v_tenant,v_target);
 IF v_after IS DISTINCT FROM v_written OR v_after->>'archived_at' IS NULL
 OR v_after-'archived_at' IS DISTINCT FROM v_before-'archived_at'
 THEN RAISE EXCEPTION 'Archive readback does not match the authorized write'; END IF;

 BEGIN PERFORM public.fixture_archive(4); RAISE EXCEPTION 'Repeat archive accepted';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'CONFLICT' THEN RAISE; END IF; END;
 BEGIN PERFORM public.fixture_archive(11); RAISE EXCEPTION 'Active membership archived';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'CONFLICT' THEN RAISE; END IF; END;
 BEGIN PERFORM public.fixture_archive(12); RAISE EXCEPTION 'Historical active-status revocation was archived';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'CONFLICT' THEN RAISE; END IF; END;
 BEGIN PERFORM public.fixture_archive(1); RAISE EXCEPTION 'Owner archived';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.fixture_archive(8); RAISE EXCEPTION 'Platform superadmin archived';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.fixture_archive(4,p_tenant=>2); RAISE EXCEPTION 'Cross-tenant archive accepted';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ENTITLEMENT_DENIED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.p6_admin_membership_archive_status('10000000-0000-4000-8000-000000000002',v_target);
  RAISE EXCEPTION 'Cross-tenant archive history disclosed';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ENTITLEMENT_DENIED' THEN RAISE; END IF; END;
 PERFORM public.fixture_expect('reactivate_membership',4,1,'CONFLICT');
END
$$;

SET fixture.aal='aal1';
DO $$
BEGIN
 BEGIN PERFORM public.fixture_archive(9); RAISE EXCEPTION 'AAL1 write succeeded';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.p6_admin_membership_archive_status('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004');
  RAISE EXCEPTION 'AAL1 read succeeded';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF; END;
END
$$;
RESET ROLE;

\ir admin-tenant-membership-archive-rollback.sql
DO $$
BEGIN
 IF to_regprocedure('public.p6_admin_membership_archive_status(uuid,uuid)') IS NOT NULL
 OR to_regclass('public.canonical_audit_membership_archive_idx') IS NOT NULL
 OR 1<>(SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.archive_membership'
  AND metadata->>'reason'='Synthetic archive verification')
 OR 1<>(SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.revoke_membership'
  AND organization_id='10000000-0000-4000-8000-000000000001' AND target_id='20000000-0000-4000-8000-000000000004')
 OR EXISTS(SELECT membership FROM fixture_archive_baseline EXCEPT SELECT to_jsonb(m) FROM public.organization_members m)
 THEN RAISE EXCEPTION 'Archive rollback changed data or lost its audit proof'; END IF;
END
$$;
SELECT 'ADMIN_MEMBERSHIP_ARCHIVE_PASS' AS proof;
