-- Read the three governed DEMO plan-draft events through the existing platform audit projection.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_admin_platform_audit.read_page(integer)');
 v_definition text;
 v_from_0 constant text:=$anchor$  SELECT a.id::text,a.user_id,a.organization_id,'admin.create_organization','organization',$anchor$;
 v_to_0 constant text:=$anchor$  SELECT a.id::text,a.user_id,a.organization_id,
   CASE a.action_key WHEN 'platform_plan_draft_created' THEN 'admin.create_plan_draft'
    WHEN 'platform_plan_draft_updated' THEN 'admin.update_plan_draft'
    WHEN 'platform_plan_draft_archived' THEN 'admin.archive_plan_draft' END,
   'platform',a.resource_id,a.decision,a.occurred_at,a.decision_source
  FROM public.authorization_audit_logs a
  WHERE a.module_key='administration' AND a.decision_source='platform_superadmin' AND a.decision='allow'
   AND a.resource_type='platform_plan' AND a.resource_id IS NOT NULL AND a.organization_id IS NULL
   AND a.user_id IS NOT NULL AND a.session_id IS NOT NULL
   AND a.action_key IN ('platform_plan_draft_created','platform_plan_draft_updated','platform_plan_draft_archived')
   AND length(a.metadata->>'code')<=64 AND a.metadata->>'code' ~ '^qa-draft-[a-z0-9]+(-[a-z0-9]+)*$'
   AND jsonb_typeof(a.metadata->'after')='object' AND a.metadata#>>'{after,code}'=a.metadata->>'code'
   AND jsonb_typeof(a.metadata#>'{after,name}')='string' AND length(a.metadata#>>'{after,name}') BETWEEN 2 AND 120
   AND jsonb_typeof(a.metadata#>'{after,description}') IN ('string','null')
   AND coalesce(length(a.metadata#>>'{after,description}'),0)<=500
   AND a.metadata#>>'{after,status}'=CASE a.action_key WHEN 'platform_plan_draft_archived' THEN 'archived' ELSE 'draft' END
   AND ((a.action_key='platform_plan_draft_created' AND a.metadata->'before'='null'::jsonb)
    OR (a.action_key IN ('platform_plan_draft_updated','platform_plan_draft_archived')
     AND jsonb_typeof(a.metadata->'before')='object' AND a.metadata#>>'{before,code}'=a.metadata->>'code'
     AND jsonb_typeof(a.metadata#>'{before,name}')='string' AND length(a.metadata#>>'{before,name}') BETWEEN 2 AND 120
     AND jsonb_typeof(a.metadata#>'{before,description}') IN ('string','null')
     AND coalesce(length(a.metadata#>>'{before,description}'),0)<=500 AND a.metadata#>>'{before,status}'='draft'
     AND EXISTS(SELECT FROM public.authorization_audit_logs c WHERE c.resource_id=a.resource_id AND c.user_id=a.user_id
      AND c.organization_id IS NULL AND c.session_id IS NOT NULL AND c.module_key='administration'
      AND c.action_key='platform_plan_draft_created' AND c.resource_type='platform_plan' AND c.decision='allow'
      AND c.decision_source='platform_superadmin' AND c.metadata->>'code'=a.metadata->>'code')))
  UNION ALL
  SELECT a.id::text,a.user_id,a.organization_id,'admin.create_organization','organization',$anchor$;
 v_from_1 constant text:=$anchor$    || CASE WHEN length(detail.reason) BETWEEN 12 AND 500 AND length(btrim(detail.reason))>=12 THEN jsonb_build_object('reason',detail.reason)$anchor$;
 v_to_1 constant text:=$anchor$    || CASE WHEN page.action_key IN ('admin.create_plan_draft','admin.update_plan_draft','admin.archive_plan_draft')
       AND detail.id IS NOT NULL THEN jsonb_build_object(
        'draft_code',detail.metadata->>'code','before_name',detail.metadata#>>'{before,name}',
        'after_name',detail.metadata#>>'{after,name}','before_description',detail.metadata#>>'{before,description}',
        'after_description',detail.metadata#>>'{after,description}','before_status',detail.metadata#>>'{before,status}',
        'after_status',detail.metadata#>>'{after,status}'
       ) ELSE '{}'::jsonb END
    || CASE WHEN length(detail.reason) BETWEEN 12 AND 500 AND length(btrim(detail.reason))>=12 THEN jsonb_build_object('reason',detail.reason)$anchor$;
 v_from_2 constant text:=$anchor$  ON detail.id=CASE WHEN page.action_key IN ('admin.create_organization','admin.rename_organization') THEN page.id::uuid END
  AND detail.action_key=CASE page.action_key WHEN 'admin.create_organization' THEN 'organization_created'
       WHEN 'admin.rename_organization' THEN 'organization_designation_changed' END;$anchor$;
 v_to_2 constant text:=$anchor$  ON detail.id=CASE WHEN page.action_key IN ('admin.create_organization','admin.rename_organization',
       'admin.create_plan_draft','admin.update_plan_draft','admin.archive_plan_draft') THEN page.id::uuid END
  AND detail.action_key=CASE page.action_key WHEN 'admin.create_organization' THEN 'organization_created'
       WHEN 'admin.rename_organization' THEN 'organization_designation_changed'
       WHEN 'admin.create_plan_draft' THEN 'platform_plan_draft_created'
       WHEN 'admin.update_plan_draft' THEN 'platform_plan_draft_updated'
       WHEN 'admin.archive_plan_draft' THEN 'platform_plan_draft_archived' END;$anchor$;
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '78aa1a72d436a9dcb12cccdaec0e5e2f'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_PLAN_DRAFT_AUDIT_BASELINE_DRIFT'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 IF cardinality(string_to_array(v_definition,v_from_0)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_PLATFORM_PLAN_DRAFT_AUDIT_ANCHOR_DRIFT'; END IF;
 v_definition:=replace(v_definition,v_from_0,v_to_0);
 IF cardinality(string_to_array(v_definition,v_from_1)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_PLATFORM_PLAN_DRAFT_AUDIT_ANCHOR_DRIFT'; END IF;
 v_definition:=replace(v_definition,v_from_1,v_to_1);
 IF cardinality(string_to_array(v_definition,v_from_2)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_PLATFORM_PLAN_DRAFT_AUDIT_ANCHOR_DRIFT'; END IF;
 v_definition:=replace(v_definition,v_from_2,v_to_2);
 EXECUTE v_definition;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '2d6681581a0a15fefd6f1d51a64cae54'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_PLAN_DRAFT_AUDIT_RESULT_DRIFT'; END IF;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
