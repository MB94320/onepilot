-- Expose the bounded DEMO organization creation event through the existing platform audit reader.
-- Install after the platform Audit reader, and after roles/licences coverage when that lot is also planned.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_admin_platform_audit.read_page(integer)');
 v_before text;
 v_expected text;
 v_definition text;
 v_from constant text:=$anchor$
 ), page AS ($anchor$;
 v_to constant text:=$anchor$
  UNION ALL
  SELECT a.id::text,a.user_id,a.organization_id,'admin.create_organization','organization',
   a.resource_id,a.decision,a.occurred_at,a.decision_source
  FROM public.authorization_audit_logs a
  WHERE a.module_key='administration' AND a.action_key='organization_created'
    AND a.decision_source='platform_superadmin' AND a.decision='allow'
    AND a.resource_type='organization' AND a.resource_id=a.organization_id
    AND a.user_id IS NOT NULL AND a.target_user_id IS NOT NULL AND a.session_id IS NOT NULL
    AND a.metadata->>'type'='company' AND a.metadata->>'first_role'='owner'
    AND a.metadata->>'slug' ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'
 ), page AS ($anchor$;
BEGIN
 IF v_target IS NULL OR to_regprocedure('public.p6_admin_platform_audit(integer)') IS NULL
 THEN RAISE EXCEPTION 'ADMIN_PLATFORM_AUDIT_ORGANIZATION_BASELINE_MISMATCH'; END IF;
 SELECT md5(prosrc) INTO v_before FROM pg_proc WHERE oid=v_target;
 v_expected:=CASE v_before
  WHEN '49b63e6672365bda0bb09a1bea9ca277' THEN '9822194045aa24d1ec3c8fcb503d9df3'
  WHEN '757def9cfdd6e88c8f0f5e5a19cdffd9' THEN '477f957c0bb62b7aa66fe39ecc6fcd70'
 END;
 IF v_expected IS NULL THEN RAISE EXCEPTION 'ADMIN_PLATFORM_AUDIT_ORGANIZATION_BASELINE_MISMATCH'; END IF;

 v_definition:=pg_get_functiondef(v_target);
 IF strpos(v_definition,v_from)=0
 THEN RAISE EXCEPTION 'ADMIN_PLATFORM_AUDIT_ORGANIZATION_ANCHOR_MISSING'; END IF;
 EXECUTE replace(v_definition,v_from,v_to);
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM v_expected
 THEN RAISE EXCEPTION 'ADMIN_PLATFORM_AUDIT_ORGANIZATION_DEFINITION_MISMATCH'; END IF;
END
$patch$;

NOTIFY pgrst,'reload schema';
COMMIT;
