-- Read designation changes in the existing platform audit register.
-- Apply after organization-creation audit coverage and the designation command.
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
 ), page AS (
  SELECT * FROM permitted ORDER BY occurred_at DESC,id DESC LIMIT 50 OFFSET p_offset
 )
 SELECT (SELECT count(*) FROM permitted),
   coalesce(jsonb_agg(to_jsonb(page) ORDER BY page.occurred_at DESC,page.id DESC),'[]'::jsonb)
 INTO v_total,v_rows FROM page;$anchor$;
 v_to constant text:=$anchor$
  UNION ALL
  SELECT a.id::text,a.user_id,a.organization_id,'admin.rename_organization','organization',
   a.resource_id,a.decision,a.occurred_at,a.decision_source
  FROM public.authorization_audit_logs a
  WHERE a.module_key='administration' AND a.action_key='organization_designation_changed'
    AND a.decision_source='platform_superadmin' AND a.decision='allow'
    AND a.resource_type='organization' AND a.resource_id=a.organization_id
    AND a.user_id IS NOT NULL AND a.session_id IS NOT NULL
    AND length(a.metadata->>'before_name') BETWEEN 3 AND 120
    AND length(a.metadata->>'after_name') BETWEEN 3 AND 120
    AND a.metadata->>'before_name' <> a.metadata->>'after_name'
    AND EXISTS (
      SELECT FROM public.authorization_audit_logs c WHERE c.organization_id=a.organization_id
       AND c.resource_id=a.resource_id AND c.user_id=a.user_id AND c.target_user_id IS NOT NULL AND c.session_id IS NOT NULL
       AND c.module_key='administration' AND c.action_key='organization_created'
       AND c.decision_source='platform_superadmin' AND c.decision='allow' AND c.resource_type='organization'
       AND c.metadata->>'type'='company' AND c.metadata->>'first_role'='owner'
       AND c.metadata->>'slug' ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'
    )
 ), page AS (
  SELECT * FROM permitted ORDER BY occurred_at DESC,id DESC LIMIT 50 OFFSET p_offset
 )
 SELECT (SELECT count(*) FROM permitted),
   coalesce(jsonb_agg(to_jsonb(page) || CASE WHEN detail.id IS NOT NULL THEN jsonb_build_object(
    'before_name',detail.metadata->>'before_name','after_name',detail.metadata->>'after_name'
   ) ELSE '{}'::jsonb END ORDER BY page.occurred_at DESC,page.id DESC),'[]'::jsonb)
 INTO v_total,v_rows FROM page
 LEFT JOIN public.authorization_audit_logs detail
  ON detail.id=CASE WHEN page.action_key='admin.rename_organization' THEN page.id::uuid END;$anchor$;
BEGIN
 IF v_target IS NULL OR to_regprocedure('public.p6_admin_platform_audit(integer)') IS NULL
    OR to_regprocedure('public.p6_admin_rename_organization(uuid,text,text,text)') IS NULL
 THEN RAISE EXCEPTION 'ADM_PLATFORM_DESIGNATION_AUDIT_BASELINE_MISMATCH'; END IF;
 SELECT md5(prosrc) INTO v_before FROM pg_proc WHERE oid=v_target;
 v_expected:=CASE v_before
  WHEN '9822194045aa24d1ec3c8fcb503d9df3' THEN '496508f29be5479b01c8d84362888350'
  WHEN '477f957c0bb62b7aa66fe39ecc6fcd70' THEN 'bf7385a0e6d6fdbe45b2f3034fb78581'
 END;
 IF v_expected IS NULL THEN RAISE EXCEPTION 'ADM_PLATFORM_DESIGNATION_AUDIT_BASELINE_MISMATCH'; END IF;

 v_definition:=pg_get_functiondef(v_target);
 IF strpos(v_definition,v_from)=0
 THEN RAISE EXCEPTION 'ADM_PLATFORM_DESIGNATION_AUDIT_ANCHOR_MISSING'; END IF;
 EXECUTE replace(v_definition,v_from,v_to);
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM v_expected
 THEN RAISE EXCEPTION 'ADM_PLATFORM_DESIGNATION_AUDIT_DEFINITION_MISMATCH'; END IF;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
