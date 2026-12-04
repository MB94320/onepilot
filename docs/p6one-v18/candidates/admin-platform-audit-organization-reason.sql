-- Project only the recorded reasons for already-governed company creation and designation events.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_admin_platform_audit.read_page(integer)');
 v_definition text;
 v_from constant text:=$anchor$   coalesce(jsonb_agg(to_jsonb(page) || CASE WHEN detail.id IS NOT NULL THEN jsonb_build_object(
    'before_name',detail.metadata->>'before_name','after_name',detail.metadata->>'after_name'
   ) ELSE '{}'::jsonb END ORDER BY page.occurred_at DESC,page.id DESC),'[]'::jsonb)
 INTO v_total,v_rows FROM page
 LEFT JOIN public.authorization_audit_logs detail
  ON detail.id=CASE WHEN page.action_key='admin.rename_organization' THEN page.id::uuid END;$anchor$;
 v_to constant text:=$anchor$   coalesce(jsonb_agg(to_jsonb(page) || CASE WHEN page.action_key='admin.rename_organization' AND detail.id IS NOT NULL THEN jsonb_build_object(
    'before_name',detail.metadata->>'before_name','after_name',detail.metadata->>'after_name'
   ) ELSE '{}'::jsonb END
    || CASE WHEN length(detail.reason) BETWEEN 12 AND 500 AND length(btrim(detail.reason))>=12 THEN jsonb_build_object('reason',detail.reason)
       ELSE '{}'::jsonb END ORDER BY page.occurred_at DESC,page.id DESC),'[]'::jsonb)
 INTO v_total,v_rows FROM page
 LEFT JOIN public.authorization_audit_logs detail
  ON detail.id=CASE WHEN page.action_key IN ('admin.create_organization','admin.rename_organization') THEN page.id::uuid END
  AND detail.action_key=CASE page.action_key WHEN 'admin.create_organization' THEN 'organization_created'
       WHEN 'admin.rename_organization' THEN 'organization_designation_changed' END;$anchor$;
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM 'bf7385a0e6d6fdbe45b2f3034fb78581'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_ORGANIZATION_AUDIT_REASON_BASELINE_DRIFT'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 IF cardinality(string_to_array(v_definition,v_from)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_PLATFORM_ORGANIZATION_AUDIT_REASON_ANCHOR_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_from,v_to);
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '78aa1a72d436a9dcb12cccdaec0e5e2f'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_ORGANIZATION_AUDIT_REASON_RESULT_DRIFT'; END IF;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
