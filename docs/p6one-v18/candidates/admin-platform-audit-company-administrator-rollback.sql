-- Restore the previous Audit projection. Existing commercial events are retained.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_admin_platform_audit.read_page(integer)');
 v_definition text;
 patch record;
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '391895f9eae62abe3959f771b6610498'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_ADMIN_AUDIT_ROLLBACK_BASELINE_DRIFT'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 FOR patch IN SELECT * FROM (VALUES
  (1,$anchor$    || CASE WHEN membership_detail.id IS NOT NULL THEN jsonb_build_object(
       'before_role',membership_detail.metadata#>>'{previous_state,role}',
       'after_role',membership_detail.metadata#>>'{resulting_state,role}',
       'reason',membership_detail.metadata->>'reason'
      ) ELSE '{}'::jsonb END
    || CASE WHEN length(detail.reason) BETWEEN 12 AND 500 AND length(btrim(detail.reason))>=12 THEN jsonb_build_object('reason',detail.reason)$anchor$,$anchor$    || CASE WHEN length(detail.reason) BETWEEN 12 AND 500 AND length(btrim(detail.reason))>=12 THEN jsonb_build_object('reason',detail.reason)$anchor$),
  (2,$anchor$       WHEN 'admin.transfer_company_owner' THEN 'organization_owner_transferred' END
 LEFT JOIN public.canonical_audit_events membership_detail
   ON membership_detail.id=CASE WHEN page.action_key='admin.set_membership_role' AND page.target_type='membership'
      AND page.authority_source='platform_superadmin' AND page.result='success' THEN page.id::bigint END
   AND page.organization_id IS NOT NULL AND page.target_id<>page.actor_user_id
   AND membership_detail.metadata->>'scope'='platform'
   AND membership_detail.metadata->'active_context'='null'::jsonb
   AND membership_detail.metadata->>'actor'=page.actor_user_id::text
   AND membership_detail.metadata->>'target_tenant'=page.organization_id::text
   AND membership_detail.metadata->>'session_id'~'^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
   AND membership_detail.metadata#>>'{resulting_state,user_id}'=page.target_id::text
   AND membership_detail.metadata#>>'{resulting_state,organization_id}'=page.organization_id::text
   AND membership_detail.metadata#>>'{previous_state,status}'='active'
   AND membership_detail.metadata#>>'{resulting_state,status}'='active'
   AND (membership_detail.metadata#>>'{previous_state,role}',membership_detail.metadata#>>'{resulting_state,role}')
     IN (('member','admin'),('admin','member'))
   AND length(btrim(membership_detail.metadata->>'reason')) BETWEEN 12 AND 500
   AND length(membership_detail.metadata->>'reason')<=500
   AND membership_detail.metadata->>'reason'!~'[[:cntrl:]]';$anchor$,$anchor$       WHEN 'admin.transfer_company_owner' THEN 'organization_owner_transferred' END;$anchor$)
 ) AS changes(sequence,previous,revised) ORDER BY sequence
 LOOP
  IF cardinality(string_to_array(v_definition,patch.previous)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_ADMIN_AUDIT_ROLLBACK_ANCHOR_DRIFT %',patch.sequence; END IF;
  v_definition:=replace(v_definition,patch.previous,patch.revised);
 END LOOP;
 EXECUTE v_definition;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '75d4f6ca5b7824f0af3552a3da6a4286'
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_ADMIN_AUDIT_ROLLBACK_RESULT_DRIFT'; END IF;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
