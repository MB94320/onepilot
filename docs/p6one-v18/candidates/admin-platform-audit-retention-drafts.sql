-- Include only DEMO retention-draft operations in the existing platform audit projection.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_admin_platform_audit.read_page(integer)');
 v_definition text;
 patch record;
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '2d6681581a0a15fefd6f1d51a64cae54'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_RETENTION_AUDIT_BASELINE_DRIFT'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 FOR patch IN SELECT * FROM (VALUES
  (1, $anchor$  SELECT a.id::text,a.user_id,a.organization_id,'admin.create_organization','organization',$anchor$, $anchor$  SELECT a.id::text,a.user_id,a.organization_id,
   CASE a.metadata->>'operation' WHEN 'create' THEN 'admin.create_retention_draft'
    WHEN 'update' THEN 'admin.update_retention_draft'
    WHEN 'archive' THEN 'admin.archive_retention_draft' END,
   'platform',a.resource_id,a.decision,a.occurred_at,a.decision_source
  FROM public.authorization_audit_logs a
  WHERE a.module_key='administration' AND a.decision_source='platform_superadmin' AND a.decision='allow'
   AND a.action_key='privacy_retention_policy_changed' AND a.resource_type='privacy_retention_policy'
   AND a.resource_id IS NOT NULL AND a.organization_id IS NULL AND a.user_id IS NOT NULL AND a.session_id IS NOT NULL
   AND a.metadata->>'operation' IN ('create','update','archive')
   AND length(a.metadata->>'category')<=120 AND a.metadata->>'category' ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'
   AND jsonb_typeof(a.metadata->'after')='object' AND a.metadata#>>'{after,category}'=a.metadata->>'category'
   AND jsonb_typeof(a.metadata#>'{after,basis}')='string' AND length(a.metadata#>>'{after,basis}') BETWEEN 2 AND 240
   AND jsonb_typeof(a.metadata#>'{after,months}')='number' AND a.metadata#>>'{after,months}' ~ '^([1-9][0-9]{0,2}|1[01][0-9]{2}|1200)$'
   AND a.metadata#>>'{after,state}'=CASE a.metadata->>'operation' WHEN 'archive' THEN 'archived' ELSE 'draft' END
   AND ((a.metadata->>'operation'='create' AND a.metadata->'before'='null'::jsonb)
    OR (a.metadata->>'operation' IN ('update','archive')
     AND jsonb_typeof(a.metadata->'before')='object' AND a.metadata#>>'{before,category}'=a.metadata->>'category'
     AND jsonb_typeof(a.metadata#>'{before,basis}')='string' AND length(a.metadata#>>'{before,basis}') BETWEEN 2 AND 240
     AND jsonb_typeof(a.metadata#>'{before,months}')='number' AND a.metadata#>>'{before,months}' ~ '^([1-9][0-9]{0,2}|1[01][0-9]{2}|1200)$'
     AND a.metadata#>>'{before,state}'='draft'
     AND EXISTS(SELECT FROM public.authorization_audit_logs c WHERE c.resource_id=a.resource_id AND c.user_id=a.user_id
      AND c.organization_id IS NULL AND c.session_id IS NOT NULL AND c.module_key='administration'
      AND c.action_key='privacy_retention_policy_changed' AND c.resource_type='privacy_retention_policy' AND c.decision='allow'
      AND c.decision_source='platform_superadmin' AND c.metadata->>'category'=a.metadata->>'category'
      AND c.metadata->>'operation'='create' AND c.metadata#>>'{after,state}'='draft')))
  UNION ALL
  SELECT a.id::text,a.user_id,a.organization_id,'admin.create_organization','organization',$anchor$),
  (2, $anchor$    || CASE WHEN length(detail.reason) BETWEEN 12 AND 500 AND length(btrim(detail.reason))>=12 THEN jsonb_build_object('reason',detail.reason)$anchor$, $anchor$    || CASE WHEN page.action_key IN ('admin.create_retention_draft','admin.update_retention_draft','admin.archive_retention_draft')
       AND detail.id IS NOT NULL THEN jsonb_build_object(
        'retention_category',detail.metadata->>'category','before_basis',detail.metadata#>>'{before,basis}',
        'after_basis',detail.metadata#>>'{after,basis}','before_months',detail.metadata#>'{before,months}',
        'after_months',detail.metadata#>'{after,months}','before_status',detail.metadata#>>'{before,state}',
        'after_status',detail.metadata#>>'{after,state}'
       ) ELSE '{}'::jsonb END
    || CASE WHEN length(detail.reason) BETWEEN 12 AND 500 AND length(btrim(detail.reason))>=12 THEN jsonb_build_object('reason',detail.reason)$anchor$),
  (3, $anchor$       'admin.create_plan_draft','admin.update_plan_draft','admin.archive_plan_draft') THEN page.id::uuid END$anchor$, $anchor$       'admin.create_plan_draft','admin.update_plan_draft','admin.archive_plan_draft',
       'admin.create_retention_draft','admin.update_retention_draft','admin.archive_retention_draft') THEN page.id::uuid END$anchor$),
  (4, $anchor$       WHEN 'admin.archive_plan_draft' THEN 'platform_plan_draft_archived' END;$anchor$, $anchor$       WHEN 'admin.archive_plan_draft' THEN 'platform_plan_draft_archived'
       WHEN 'admin.create_retention_draft' THEN 'privacy_retention_policy_changed'
       WHEN 'admin.update_retention_draft' THEN 'privacy_retention_policy_changed'
       WHEN 'admin.archive_retention_draft' THEN 'privacy_retention_policy_changed' END;$anchor$)
 ) AS changes(sequence,previous,revised) ORDER BY sequence
 LOOP
  IF cardinality(string_to_array(v_definition,patch.previous)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_PLATFORM_RETENTION_AUDIT_ANCHOR_DRIFT %',patch.sequence; END IF;
  v_definition:=replace(v_definition,patch.previous,patch.revised);
 END LOOP;
 EXECUTE v_definition;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '50225ee4c40596f199063a77f50206e8'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_RETENTION_AUDIT_RESULT_DRIFT'; END IF;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
