-- Extend the existing AAL2 audit projection to the two exact command families.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_admin_platform_audit.read_page(integer)');
 v_definition text;
 v_previous constant text:=$previous$  WHERE a.target_type IN ('account','organization','platform','membership','invitation','grant','canonical_access_grants','subscription')
    AND (
      a.action_key IN ('admin.people.read','admin.sessions.read','admin.suspend_membership','admin.reactivate_membership',
        'admin.set_membership_role','admin.set_membership_modules','admin.modify_profile','admin.create_project_grant',
        'admin.revoke_project_grant','admin.create_invitation','admin.cancel_invitation','admin.change_plan',
        'admin.invitation_claim.prepare','admin.invitation_claim.verify','admin.invitation_claim.activate')
      OR a.action_key ~ '^admin\.(access_delegation|project_role_assignment)\.(create|extend|suspend|reactivate|revoke)$'
    )
  UNION ALL
  SELECT a.id::text,a.user_id,a.organization_id,
   CASE a.action_key WHEN 'platform_plan_version_created' THEN 'admin.publish_plan_version' ELSE 'admin.assign_subscription' END,
   CASE a.resource_type WHEN 'platform_plan' THEN 'platform' ELSE 'subscription' END,
   a.resource_id,a.decision,a.occurred_at,a.decision_source
  FROM public.authorization_audit_logs a
  WHERE a.module_key='administration' AND a.decision_source='platform_superadmin'
    AND ((a.action_key='platform_plan_version_created' AND a.organization_id IS NULL AND a.resource_type='platform_plan')
      OR (a.action_key='subscription_assigned' AND a.organization_id IS NOT NULL AND a.resource_type='platform_subscription'))
$previous$;
 v_replacement constant text:=$replacement$  WHERE (a.target_type IN ('account','organization','platform','membership','invitation','grant','canonical_access_grants','subscription')
    AND (
      a.action_key IN ('admin.people.read','admin.sessions.read','admin.suspend_membership','admin.reactivate_membership',
        'admin.set_membership_role','admin.set_membership_modules','admin.modify_profile','admin.create_project_grant',
        'admin.revoke_project_grant','admin.create_invitation','admin.cancel_invitation','admin.change_plan',
        'admin.invitation_claim.prepare','admin.invitation_claim.verify','admin.invitation_claim.activate')
      OR a.action_key ~ '^admin\.access_delegation\.(create|extend|suspend|reactivate|revoke)$'
    ))
    OR (a.target_type='role_assignment' AND a.organization_id IS NOT NULL AND a.target_id IS NOT NULL
      AND a.action_key IN ('admin.project_role_assignment.create','admin.project_role_assignment.extend',
        'admin.project_role_assignment.suspend','admin.project_role_assignment.reactivate','admin.project_role_assignment.revoke'))
  UNION ALL
  SELECT a.id::text,a.user_id,a.organization_id,
   CASE a.action_key
     WHEN 'platform_plan_version_created' THEN 'admin.publish_plan_version'
     WHEN 'subscription_assigned' THEN 'admin.assign_subscription'
     WHEN 'subscription_manual_extend' THEN 'admin.extend_manual_subscription'
     WHEN 'subscription_manual_suspend' THEN 'admin.suspend_manual_subscription'
     WHEN 'subscription_manual_reactivate' THEN 'admin.reactivate_manual_subscription'
     WHEN 'subscription_manual_revoke' THEN 'admin.revoke_manual_subscription'
   END,
   CASE a.resource_type WHEN 'platform_plan' THEN 'platform' ELSE 'subscription' END,
   a.resource_id,a.decision,a.occurred_at,a.decision_source
  FROM public.authorization_audit_logs a
  WHERE a.module_key='administration' AND a.decision_source='platform_superadmin'
    AND ((a.action_key='platform_plan_version_created' AND a.organization_id IS NULL AND a.resource_type='platform_plan')
      OR (a.action_key='subscription_assigned' AND a.organization_id IS NOT NULL AND a.resource_type='platform_subscription')
      OR (a.action_key IN ('subscription_manual_extend','subscription_manual_suspend',
            'subscription_manual_reactivate','subscription_manual_revoke')
          AND a.organization_id IS NOT NULL AND a.resource_type='platform_subscription' AND a.resource_id IS NOT NULL))
$replacement$;
BEGIN
 IF v_target IS NULL OR to_regprocedure('public.p6_admin_platform_audit(integer)') IS NULL
    OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '49b63e6672365bda0bb09a1bea9ca277'
 THEN RAISE EXCEPTION 'ADMIN_PLATFORM_AUDIT_COVERAGE_BASELINE_MISMATCH'; END IF;

 v_definition:=pg_get_functiondef(v_target);
 IF strpos(v_definition,v_previous)=0
 THEN RAISE EXCEPTION 'ADMIN_PLATFORM_AUDIT_COVERAGE_ANCHOR_MISSING'; END IF;
 EXECUTE replace(v_definition,v_previous,v_replacement);

 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM '757def9cfdd6e88c8f0f5e5a19cdffd9'
 THEN RAISE EXCEPTION 'ADMIN_PLATFORM_AUDIT_COVERAGE_DEFINITION_MISMATCH'; END IF;
END
$patch$;

NOTIFY pgrst,'reload schema';
COMMIT;
