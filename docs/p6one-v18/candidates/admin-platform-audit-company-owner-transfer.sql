-- Apply after the owner transfer command. Extend only the guarded platform Audit projection.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_admin_platform_audit.read_page(integer)');
 v_definition text;
 patch record;
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '50225ee4c40596f199063a77f50206e8'
  OR to_regprocedure('public.p6_admin_transfer_company_owner(uuid,uuid,uuid,text,uuid)') IS NULL
 THEN RAISE EXCEPTION 'ADM_PLATFORM_OWNER_AUDIT_BASELINE_DRIFT'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 FOR patch IN SELECT * FROM (VALUES
  (1, $anchor$  SELECT a.id::text,a.user_id,a.organization_id,'admin.create_organization','organization',$anchor$, $anchor$  SELECT a.id::text,a.user_id,a.organization_id,'admin.transfer_company_owner','organization',
   a.resource_id,a.decision,a.occurred_at,a.decision_source
  FROM public.authorization_audit_logs a
  WHERE a.module_key='administration' AND a.action_key='organization_owner_transferred'
   AND a.resource_type='organization' AND a.organization_id=a.resource_id
   AND a.decision_source='platform_superadmin' AND a.decision='allow'
   AND a.user_id IS NOT NULL AND a.target_user_id IS NOT NULL AND a.session_id IS NOT NULL
   AND length(btrim(a.reason)) BETWEEN 12 AND 500 AND a.reason!~'[[:cntrl:]]'
   AND a.metadata->>'after_owner'=a.target_user_id::text AND a.metadata->>'before_owner'<>a.target_user_id::text
   AND a.metadata->>'before_owner'~'^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
   AND a.metadata->>'before_owner'<>a.user_id::text AND a.target_user_id<>a.user_id
   AND a.metadata->>'previous_owner_before_role'='owner' AND a.metadata->>'previous_owner_after_role'='admin'
   AND a.metadata->>'next_owner_before_role'='admin' AND a.metadata->>'next_owner_after_role'='owner'
   AND EXISTS(SELECT FROM public.authorization_audit_logs c WHERE c.organization_id=a.organization_id
    AND c.resource_id=a.resource_id AND c.user_id=a.user_id AND c.target_user_id IS NOT NULL AND c.session_id IS NOT NULL
    AND c.module_key='administration' AND c.action_key='organization_created'
    AND c.decision_source='platform_superadmin' AND c.decision='allow' AND c.resource_type='organization'
    AND c.metadata->>'type'='company' AND c.metadata->>'first_role'='owner'
    AND c.metadata->>'slug'~'^qa-[a-z0-9]+(-[a-z0-9]+)*$')
  UNION ALL
  SELECT a.id::text,a.user_id,a.organization_id,'admin.create_organization','organization',$anchor$),
  (2, $anchor$    || CASE WHEN length(detail.reason) BETWEEN 12 AND 500 AND length(btrim(detail.reason))>=12 THEN jsonb_build_object('reason',detail.reason)$anchor$, $anchor$    || CASE WHEN page.action_key='admin.transfer_company_owner' AND detail.id IS NOT NULL THEN jsonb_build_object(
       'before_owner',detail.metadata->>'before_owner','after_owner',detail.metadata->>'after_owner'
      ) ELSE '{}'::jsonb END
    || CASE WHEN length(detail.reason) BETWEEN 12 AND 500 AND length(btrim(detail.reason))>=12 THEN jsonb_build_object('reason',detail.reason)$anchor$),
  (3, $anchor$       'admin.create_retention_draft','admin.update_retention_draft','admin.archive_retention_draft') THEN page.id::uuid END$anchor$, $anchor$       'admin.create_retention_draft','admin.update_retention_draft','admin.archive_retention_draft','admin.transfer_company_owner') THEN page.id::uuid END$anchor$),
  (4, $anchor$       WHEN 'admin.archive_retention_draft' THEN 'privacy_retention_policy_changed' END;$anchor$, $anchor$       WHEN 'admin.archive_retention_draft' THEN 'privacy_retention_policy_changed'
       WHEN 'admin.transfer_company_owner' THEN 'organization_owner_transferred' END;$anchor$)
 ) AS changes(sequence,previous,revised) ORDER BY sequence
 LOOP
  IF cardinality(string_to_array(v_definition,patch.previous)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_PLATFORM_OWNER_AUDIT_ANCHOR_DRIFT %',patch.sequence; END IF;
  v_definition:=replace(v_definition,patch.previous,patch.revised);
 END LOOP;
 EXECUTE v_definition;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '75d4f6ca5b7824f0af3552a3da6a4286'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_OWNER_AUDIT_RESULT_DRIFT'; END IF;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
