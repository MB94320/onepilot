-- LOT4 consolidated candidate: reason contract + canonical SELF save. NO REMOTE EXECUTION.
BEGIN;
DO $guard$ BEGIN IF (SELECT md5(pg_get_functiondef(p.oid)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='operate_tenant_subscription') IS DISTINCT FROM '92c7eb18c59c55a0f5e1abb27da9ccee' THEN RAISE EXCEPTION 'LOT4_BASELINE_DRIFT_operate_tenant_subscription'; END IF; END $guard$;
CREATE OR REPLACE FUNCTION public.operate_tenant_subscription(p_organization_id uuid, p_operation text, p_plan_version_id uuid, p_billing_cycle text, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
 SET row_security TO 'off'
AS $function$
DECLARE actor uuid:=auth.uid(); current_sub public.platform_subscriptions%ROWTYPE;
  target_version uuid; next_status text; next_cycle text; next_renewal timestamptz;
  plan_code text; seat_limit integer; new_id uuid; actor_allowed boolean;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
  actor_allowed:=public.is_platform_superadmin() OR public.has_organization_role(p_organization_id,ARRAY['owner']) OR EXISTS(
    SELECT 1 FROM public.platform_access_grants g WHERE g.organization_id=p_organization_id AND g.user_id=actor
      AND g.status='active' AND g.module_key='administration' AND 'billing' = ANY(COALESCE(g.action_keys,'{}'::text[]))
      AND g.suspended_at IS NULL AND g.archived_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
  );
  IF NOT actor_allowed THEN RAISE EXCEPTION 'SUBSCRIPTION_OPERATION_FORBIDDEN' USING ERRCODE='42501'; END IF;
  IF p_operation NOT IN ('CHANGE_PLAN','CHANGE_CYCLE','CANCEL_AT_PERIOD_END','REACTIVATE') THEN RAISE EXCEPTION 'SUBSCRIPTION_OPERATION_INVALID'; END IF;
  IF COALESCE(p_reason,'') !~ '[^[:space:]]' THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
  PERFORM 1 FROM public.organization_admin_capacity WHERE organization_id=p_organization_id FOR UPDATE;
  SELECT * INTO current_sub FROM public.platform_subscriptions WHERE organization_id=p_organization_id AND is_current FOR UPDATE;
  IF current_sub.id IS NULL THEN RAISE EXCEPTION 'CURRENT_SUBSCRIPTION_REQUIRED'; END IF;
  target_version:=COALESCE(p_plan_version_id,current_sub.plan_version_id);
  next_cycle:=COALESCE(NULLIF(p_billing_cycle,''),current_sub.billing_cycle);
  IF next_cycle NOT IN ('monthly','annual','manual') THEN RAISE EXCEPTION 'BILLING_CYCLE_INVALID'; END IF;
  IF p_operation='CHANGE_PLAN' AND p_plan_version_id IS NULL THEN RAISE EXCEPTION 'PLAN_VERSION_REQUIRED'; END IF;
  IF p_operation='CANCEL_AT_PERIOD_END' THEN next_status:='cancel_at_period_end';
  ELSIF p_operation='REACTIVATE' THEN next_status:='active';
  ELSE next_status:=CASE WHEN current_sub.status='cancel_at_period_end' THEN 'active' ELSE current_sub.status END; END IF;
  SELECT p.code,v.included_seats INTO plan_code,seat_limit
  FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id
  WHERE v.id=target_version AND p.status='active' AND NOT p.is_qa_only
    AND (p.is_public OR public.is_platform_superadmin());
  IF plan_code IS NULL THEN RAISE EXCEPTION 'PLAN_VERSION_NOT_ASSIGNABLE'; END IF;
  next_renewal:=current_sub.renews_at;
  UPDATE public.platform_subscriptions SET is_current=false,updated_at=statement_timestamp() WHERE id=current_sub.id;
  INSERT INTO public.platform_subscriptions(organization_id,plan_version_id,billing_cycle,status,starts_at,renews_at,ends_at,cancel_at_period_end,is_current,source,reason,created_by)
  VALUES(p_organization_id,target_version,next_cycle,next_status,current_sub.starts_at,next_renewal,current_sub.ends_at,next_status='cancel_at_period_end',true,'manual_admin',p_reason,actor)
  RETURNING id INTO new_id;
  UPDATE public.organization_admin_capacity SET plan_key=plan_code,plan_version_id=target_version,billing_cycle=next_cycle,
    billing_status=CASE WHEN next_status='cancel_at_period_end' THEN 'active' ELSE next_status END,seats_limit=seat_limit,
    updated_at=statement_timestamp(),updated_by=actor WHERE organization_id=p_organization_id;
  INSERT INTO public.authorization_audit_logs(user_id,organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,metadata)
  VALUES(actor,p_organization_id,'administration',lower(p_operation),'platform_subscription',new_id,'allow',CASE WHEN public.is_platform_superadmin() THEN 'platform_superadmin' ELSE 'tenant_billing_authority' END,p_reason,
    jsonb_build_object('previous_subscription_id',current_sub.id,'previous_plan_version_id',current_sub.plan_version_id,'plan_version_id',target_version,'previous_cycle',current_sub.billing_cycle,'billing_cycle',next_cycle,'previous_status',current_sub.status,'status',next_status));
  RETURN jsonb_build_object('subscription_id',new_id,'operation',p_operation,'plan_key',plan_code,'billing_cycle',next_cycle,'status',next_status,'seats_limit',seat_limit);
END
$function$
;
DO $guard$ BEGIN IF (SELECT md5(pg_get_functiondef(p.oid)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='operate_admin_user_access') IS DISTINCT FROM 'b33fb6895272b26f102953a08a4710be' THEN RAISE EXCEPTION 'LOT4_BASELINE_DRIFT_operate_admin_user_access'; END IF; END $guard$;
CREATE OR REPLACE FUNCTION public.operate_admin_user_access(p_organization_id uuid, p_target_user_id uuid, p_source_type text, p_operation text, p_reason text, p_grant_id uuid DEFAULT NULL::uuid, p_role text DEFAULT NULL::text, p_access_type text DEFAULT NULL::text, p_module_key text DEFAULT NULL::text, p_module_keys text[] DEFAULT NULL::text[], p_entitlement_keys text[] DEFAULT NULL::text[], p_scope_keys text[] DEFAULT NULL::text[], p_access_level text DEFAULT NULL::text, p_can_export boolean DEFAULT NULL::boolean, p_can_share boolean DEFAULT NULL::boolean, p_starts_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_ends_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_clear_ends_at boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
 SET row_security TO 'off'
AS $function$
DECLARE
  actor_id uuid := auth.uid();
  source_name text := lower(btrim(COALESCE(p_source_type, '')));
  operation_name text := upper(btrim(COALESCE(p_operation, '')));
  reason_text text := btrim(COALESCE(p_reason, ''));
  normalized_role text := lower(btrim(COALESCE(p_role, '')));
  normalized_access_type text := lower(btrim(COALESCE(p_access_type, '')));
  actor_is_platform_admin boolean;
  actor_is_owner boolean;
  previous_state jsonb;
  resulting_state jsonb;
  target_grant public.platform_access_grants%ROWTYPE;
  target_membership public.organization_members%ROWTYPE;
  created_grant public.platform_access_grants%ROWTYPE;
  audit_resource_id uuid;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'ADMIN_V1_OPERATOR_AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_organization_id IS NULL OR p_target_user_id IS NULL THEN
    RAISE EXCEPTION 'ADMIN_V1_OPERATOR_TARGET_REQUIRED' USING ERRCODE = '22023';
  END IF;
  IF source_name NOT IN ('membership', 'grant') THEN
    RAISE EXCEPTION 'ADMIN_V1_OPERATOR_INVALID_SOURCE' USING ERRCODE = '22023';
  END IF;
  IF operation_name NOT IN (
    'VIEW_ACCESS', 'MODIFY_ACCESS', 'MODIFY_MEMBERSHIP_ACCESS',
    'SUSPEND_ACCESS', 'REACTIVATE_ACCESS', 'CREATE_MANUAL_ACCESS'
  ) THEN
    RAISE EXCEPTION 'ADMIN_V1_OPERATOR_INVALID_OPERATION' USING ERRCODE = '22023';
  END IF;
  IF operation_name <> 'VIEW_ACCESS' AND COALESCE(reason_text,'') !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'ADMIN_V1_OPERATOR_REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  actor_is_platform_admin := public.is_platform_superadmin();
  actor_is_owner := public.has_organization_role(p_organization_id, ARRAY['owner']);
  IF NOT actor_is_platform_admin
     AND NOT public.has_organization_role(p_organization_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'ADMIN_V1_OPERATOR_FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  IF source_name = 'membership' THEN
    IF operation_name = 'CREATE_MANUAL_ACCESS' THEN
      RAISE EXCEPTION 'ADMIN_V1_OPERATOR_SOURCE_OPERATION_MISMATCH' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO target_membership
    FROM public.organization_members
    WHERE organization_id = p_organization_id AND user_id = p_target_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ADMIN_V1_OPERATOR_MEMBERSHIP_NOT_FOUND' USING ERRCODE = 'P0002';
    END IF;
    IF NOT actor_is_platform_admin AND NOT actor_is_owner
       AND (target_membership.role = 'owner' OR normalized_role = 'owner') THEN
      RAISE EXCEPTION 'ADMIN_V1_OPERATOR_OWNER_PROTECTED' USING ERRCODE = '42501';
    END IF;
    IF operation_name = 'SUSPEND_ACCESS'
       AND target_membership.role = 'owner'
       AND (
         SELECT count(*)
         FROM public.organization_members AS owner_membership
         WHERE owner_membership.organization_id = p_organization_id
           AND owner_membership.role = 'owner'
           AND owner_membership.status = 'active'
           AND owner_membership.suspended_at IS NULL
           AND owner_membership.revoked_at IS NULL
           AND owner_membership.starts_at <= statement_timestamp()
           AND (owner_membership.ends_at IS NULL OR owner_membership.ends_at > statement_timestamp())
       ) <= 1 THEN
      RAISE EXCEPTION 'ADMIN_V1_OPERATOR_LAST_OWNER_PROTECTED' USING ERRCODE = '42501';
    END IF;

    previous_state := to_jsonb(target_membership);
    IF operation_name IN ('MODIFY_ACCESS', 'MODIFY_MEMBERSHIP_ACCESS') THEN
      IF normalized_role <> '' AND normalized_role NOT IN (
        'owner', 'admin', 'direction', 'project_director', 'project_manager',
        'manager', 'rh', 'hr', 'member', 'reader', 'external_client',
        'external_supplier'
      ) THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_INVALID_ROLE' USING ERRCODE = '22023';
      END IF;
      IF normalized_access_type <> '' AND normalized_access_type NOT IN (
        'subscription', 'trial', 'free', 'promotion', 'pilot', 'partner',
        'internal', 'exceptional', 'external_client', 'external_supplier',
        'subcontractor'
      ) THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_INVALID_ACCESS_TYPE' USING ERRCODE = '22023';
      END IF;
      UPDATE public.organization_members
      SET role = CASE WHEN normalized_role = '' THEN role ELSE normalized_role END,
          access_type = CASE WHEN normalized_access_type = '' THEN access_type ELSE normalized_access_type END,
          module_keys = COALESCE(p_module_keys, module_keys),
          entitlement_keys = COALESCE(p_entitlement_keys, entitlement_keys),
          scope_keys = COALESCE(p_scope_keys, scope_keys),
          starts_at = COALESCE(p_starts_at, starts_at),
          ends_at = CASE WHEN p_clear_ends_at THEN NULL ELSE COALESCE(p_ends_at, ends_at) END,
          justification = reason_text,
          updated_at = statement_timestamp(),
          updated_by = actor_id
      WHERE organization_id = p_organization_id AND user_id = p_target_user_id
      RETURNING * INTO target_membership;
    ELSIF operation_name = 'SUSPEND_ACCESS' THEN
      IF target_membership.status = 'suspended' THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_ALREADY_SUSPENDED' USING ERRCODE = '22023';
      END IF;
      UPDATE public.organization_members
      SET status = 'suspended', suspended_at = statement_timestamp(), justification = reason_text,
          updated_at = statement_timestamp(), updated_by = actor_id
      WHERE organization_id = p_organization_id AND user_id = p_target_user_id
      RETURNING * INTO target_membership;
    ELSIF operation_name = 'REACTIVATE_ACCESS' THEN
      IF target_membership.status <> 'suspended' THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_NOT_SUSPENDED' USING ERRCODE = '22023';
      END IF;
      UPDATE public.organization_members
      SET status = 'active', suspended_at = NULL,
          starts_at = COALESCE(p_starts_at, starts_at),
          ends_at = CASE WHEN p_clear_ends_at THEN NULL ELSE COALESCE(p_ends_at, ends_at) END,
          justification = reason_text, updated_at = statement_timestamp(), updated_by = actor_id
      WHERE organization_id = p_organization_id AND user_id = p_target_user_id
      RETURNING * INTO target_membership;
    END IF;
    resulting_state := to_jsonb(target_membership);
    audit_resource_id := p_target_user_id;
  ELSE
    IF operation_name = 'CREATE_MANUAL_ACCESS' THEN
      IF p_grant_id IS NOT NULL OR nullif(btrim(COALESCE(p_module_key, '')), '') IS NULL THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_MANUAL_ACCESS_INPUT_REQUIRED' USING ERRCODE = '22023';
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM public.organization_members
        WHERE organization_id = p_organization_id AND user_id = p_target_user_id
      ) THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_MEMBERSHIP_REQUIRED' USING ERRCODE = '42501';
      END IF;
      INSERT INTO public.platform_access_grants (
        organization_id, user_id, module_key, submodule_keys, action_keys,
        access_level, status, effect, can_export, can_share, starts_at, ends_at,
        access_type, granted_by, justification
      ) VALUES (
        p_organization_id, p_target_user_id, btrim(p_module_key),
        COALESCE(p_scope_keys, ARRAY[]::text[]), COALESCE(p_entitlement_keys, ARRAY[]::text[]),
        COALESCE(nullif(btrim(COALESCE(p_access_level, '')), ''), 'view'), 'active', 'allow',
        COALESCE(p_can_export, false), COALESCE(p_can_share, false),
        COALESCE(p_starts_at, statement_timestamp()), p_ends_at,
        COALESCE(nullif(normalized_access_type, ''), 'exceptional'), actor_id, reason_text
      ) RETURNING * INTO created_grant;
      target_grant := created_grant;
      previous_state := NULL;
    ELSE
      IF p_grant_id IS NULL THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_GRANT_REQUIRED' USING ERRCODE = '22023';
      END IF;
      SELECT * INTO target_grant
      FROM public.platform_access_grants
      WHERE id = p_grant_id
        AND organization_id = p_organization_id
        AND user_id = p_target_user_id
      FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_GRANT_NOT_FOUND' USING ERRCODE = 'P0002';
      END IF;
      previous_state := to_jsonb(target_grant);
      IF operation_name = 'MODIFY_ACCESS' THEN
        UPDATE public.platform_access_grants
        SET access_type = CASE WHEN normalized_access_type = '' THEN access_type ELSE normalized_access_type END,
            access_level = COALESCE(nullif(btrim(COALESCE(p_access_level, '')), ''), access_level),
            submodule_keys = COALESCE(p_scope_keys, submodule_keys),
            action_keys = COALESCE(p_entitlement_keys, action_keys),
            can_export = COALESCE(p_can_export, can_export),
            can_share = COALESCE(p_can_share, can_share),
            starts_at = COALESCE(p_starts_at, starts_at),
            ends_at = CASE WHEN p_clear_ends_at THEN NULL ELSE COALESCE(p_ends_at, ends_at) END,
            justification = reason_text, updated_at = statement_timestamp()
        WHERE id = p_grant_id RETURNING * INTO target_grant;
      ELSIF operation_name = 'SUSPEND_ACCESS' THEN
        IF target_grant.status = 'suspended' THEN
          RAISE EXCEPTION 'ADMIN_V1_OPERATOR_ALREADY_SUSPENDED' USING ERRCODE = '22023';
        END IF;
        UPDATE public.platform_access_grants
        SET status = 'suspended', suspended_at = statement_timestamp(),
            justification = reason_text, updated_at = statement_timestamp()
        WHERE id = p_grant_id RETURNING * INTO target_grant;
      ELSIF operation_name = 'REACTIVATE_ACCESS' THEN
        IF target_grant.status <> 'suspended' THEN
          RAISE EXCEPTION 'ADMIN_V1_OPERATOR_NOT_SUSPENDED' USING ERRCODE = '22023';
        END IF;
        UPDATE public.platform_access_grants
        SET status = 'active', suspended_at = NULL,
            starts_at = COALESCE(p_starts_at, starts_at),
            ends_at = CASE WHEN p_clear_ends_at THEN NULL ELSE COALESCE(p_ends_at, ends_at) END,
            justification = reason_text, updated_at = statement_timestamp()
        WHERE id = p_grant_id RETURNING * INTO target_grant;
      END IF;
    END IF;
    resulting_state := to_jsonb(target_grant);
    audit_resource_id := target_grant.id;
  END IF;

  IF operation_name <> 'VIEW_ACCESS' THEN
    INSERT INTO public.authorization_audit_logs (
      user_id, target_user_id, organization_id, module_key, submodule_key,
      action_key, resource_type, resource_id, decision, reason,
      decision_source, request_id, session_id, metadata
    ) VALUES (
      actor_id, p_target_user_id, p_organization_id, 'administration', 'access',
      lower(operation_name), 'admin_' || source_name, audit_resource_id, 'allow', reason_text,
      CASE WHEN actor_is_platform_admin THEN 'platform_superadmin' ELSE 'membership_role' END,
      NULLIF(current_setting('request.header.x-request-id', true), ''),
      NULLIF(current_setting('request.jwt.claim.session_id', true), ''),
      jsonb_build_object('source_type', source_name, 'previous', previous_state, 'new', resulting_state)
    );
  END IF;

  RETURN jsonb_build_object(
    'source_type', source_name,
    'operation', operation_name,
    'organization_id', p_organization_id,
    'target_user_id', p_target_user_id,
    'resource_id', audit_resource_id,
    'state', resulting_state
  );
END
$function$
;
DO $guard$ BEGIN IF (SELECT md5(pg_get_functiondef(p.oid)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='p6one_admin' AND p.proname='command') IS DISTINCT FROM 'b8f19799e6e2b291babb12cef2a7714a' THEN RAISE EXCEPTION 'LOT4_BASELINE_DRIFT_command'; END IF; END $guard$;
CREATE OR REPLACE FUNCTION p6one_admin.command(p_scope text, p_tenant uuid, p_action text, p_target uuid, p_reason text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
 SET row_security TO 'off'
AS $function$
DECLARE v_ctx jsonb; v_result jsonb; v_target public.organization_members%ROWTYPE; v_role text; v_limit integer; v_consumed bigint;
BEGIN
 v_ctx:=p6one_admin.require_context(p_scope,CASE WHEN p_scope='platform' THEN NULL ELSE p_tenant END);
 IF COALESCE(p_reason,'') !~ '[^[:space:]]' OR length(p_reason)>2000 OR jsonb_typeof(p_payload) <> 'object' OR p_payload IS NULL OR octet_length(p_payload::text)>8192 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 IF p_tenant IS NULL OR NOT EXISTS(SELECT 1 FROM public.organizations WHERE id=p_tenant) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 -- Serialize membership/plan operations per tenant (especially last-Owner transitions).
 PERFORM 1 FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 IF p_action IN ('suspend_membership','reactivate_membership','set_membership_role') THEN
   SELECT * INTO v_target FROM public.organization_members WHERE organization_id=p_tenant AND user_id=p_target FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
   IF EXISTS(SELECT 1 FROM public.platform_superadmins WHERE user_id=p_target) THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF p_target=auth.uid() AND p_action IN ('suspend_membership','set_membership_role') THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF v_ctx->>'authority_source'='tenant_admin' AND v_target.role IN ('owner','tenant_owner','admin','tenant_admin') THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF p_action='set_membership_role' THEN
     v_role:=p_payload->>'role';
     -- Owner creation/transfer requires a separate dedicated policy; absent here, so DENY.
     IF v_role NOT IN ('admin','manager','member') OR v_role IS NULL THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
     IF v_ctx->>'authority_source'='tenant_admin' AND v_role='admin' THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
     IF v_target.role IN ('owner','tenant_owner') AND (SELECT count(*) FROM public.organization_members WHERE organization_id=p_tenant AND role IN ('owner','tenant_owner') AND status='active' AND suspended_at IS NULL AND revoked_at IS NULL AND starts_at<=statement_timestamp() AND (ends_at IS NULL OR ends_at>statement_timestamp()))<=1 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   END IF;
   v_result:=public.operate_admin_user_access(p_tenant,p_target,'membership',CASE p_action WHEN 'suspend_membership' THEN 'SUSPEND_ACCESS' WHEN 'reactivate_membership' THEN 'REACTIVATE_ACCESS' ELSE 'MODIFY_MEMBERSHIP_ACCESS' END,p_reason,p_role=>v_role);
 ELSIF p_action='change_plan' THEN
   IF v_ctx->>'authority_source' NOT IN ('platform_superadmin','tenant_owner') THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF p_payload->>'billing_cycle' IS NULL OR p_payload->>'billing_cycle' NOT IN ('monthly','annual') OR p_payload->>'plan_version_id' IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
   PERFORM 1 FROM public.organizations WHERE id=p_tenant FOR UPDATE;
   SELECT included_seats INTO v_limit FROM public.platform_plan_versions WHERE id=(p_payload->>'plan_version_id')::uuid AND effective_from<=statement_timestamp() AND (effective_to IS NULL OR effective_to>statement_timestamp());
   IF NOT FOUND THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
   SELECT seats_used+seats_reserved INTO v_consumed FROM public.canonical_tenant_seats WHERE organization_id=p_tenant;
   IF v_limit IS NOT NULL AND v_consumed>v_limit THEN RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE='22023'; END IF;
   v_result:=public.operate_tenant_subscription(p_tenant,'CHANGE_PLAN',(p_payload->>'plan_version_id')::uuid,p_payload->>'billing_cycle',p_reason);
 ELSE RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'admin.'||p_action,CASE WHEN p_action='change_plan' THEN 'subscription' ELSE 'membership' END,p_target,'success',v_ctx||jsonb_build_object('target_tenant',p_tenant,'reason',p_reason,'resulting_state',v_result));
 RETURN jsonb_build_object('result',v_result,'audit_context',v_ctx||jsonb_build_object('target_tenant',p_tenant));
END $function$
;
DO $guard$ BEGIN IF (SELECT md5(pg_get_functiondef(p.oid)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='p6one_admin' AND p.proname='product_command') IS DISTINCT FROM 'd5cc98ca85c64762f51f40f5b74dd2a5' THEN RAISE EXCEPTION 'LOT4_BASELINE_DRIFT_product_command'; END IF; END $guard$;
CREATE OR REPLACE FUNCTION p6one_admin.product_command(p_scope text, p_tenant uuid, p_action text, p_target uuid, p_reason text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
 SET row_security TO 'off'
AS $function$
DECLARE v_ctx jsonb;v_result jsonb;v_before jsonb;v_user uuid;v_resource public.hr_employees%ROWTYPE;v_member public.organization_members%ROWTYPE;v_invite public.admin_user_invitations%ROWTYPE;v_grant public.canonical_access_grants%ROWTYPE;v_id uuid;v_email text;v_keys text[];v_modules text[];v_role text;v_target_type text;v_target_id uuid:=p_target;v_plan uuid;
BEGIN
 IF p_action IN ('suspend_membership','reactivate_membership','set_membership_role','change_plan') THEN RETURN p6one_admin.command(p_scope,p_tenant,p_action,p_target,p_reason,p_payload);END IF;
 v_ctx:=p6one_admin.require_context(p_scope,CASE WHEN p_scope='platform' THEN NULL ELSE p_tenant END);
 IF p_tenant IS NULL OR p_target IS NULL OR NOT EXISTS(SELECT 1 FROM public.organizations WHERE id=p_tenant) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF COALESCE(p_reason,'') !~ '[^[:space:]]' OR length(p_reason)>2000 OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR octet_length(p_payload::text)>8192 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';END IF;
 v_keys:=CASE p_action WHEN 'modify_profile' THEN ARRAY['full_name'] WHEN 'set_membership_modules' THEN ARRAY['module_keys'] WHEN 'create_project_grant' THEN ARRAY['project_id','effect'] WHEN 'revoke_project_grant' THEN ARRAY[]::text[] WHEN 'create_invitation' THEN ARRAY['email','first_name','last_name','role','module_keys'] WHEN 'cancel_invitation' THEN ARRAY[]::text[] WHEN 'attach_resource' THEN ARRAY['user_id','expected_email','confirmed'] WHEN 'detach_resource' THEN ARRAY['user_id','confirmed'] WHEN 'create_privacy_request' THEN ARRAY['request_type'] WHEN 'cancel_privacy_request' THEN ARRAY[]::text[] ELSE NULL END;
 IF v_keys IS NULL OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload)k WHERE NOT k=ANY(v_keys)) THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';END IF;
 PERFORM 1 FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 SELECT plan_version_id INTO v_plan FROM public.platform_subscriptions WHERE organization_id=p_tenant AND is_current AND status IN ('active','trialing');
 IF p_action IN ('modify_profile','set_membership_modules','create_project_grant','create_privacy_request') THEN v_user:=p_target;
 ELSIF p_action IN ('attach_resource','detach_resource') THEN v_user:=(p_payload->>'user_id')::uuid;
 ELSIF p_action='revoke_project_grant' THEN SELECT * INTO v_grant FROM public.canonical_access_grants WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;IF NOT FOUND OR v_grant.module_key<>'projects' OR v_grant.scope_key<>'project' OR v_grant.permission_key<>'READ' THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;v_user:=v_grant.user_id;
 ELSIF p_action='cancel_privacy_request' THEN SELECT user_id INTO v_user FROM public.account_privacy_requests WHERE id=p_target AND organization_id=p_tenant AND status='submitted' FOR UPDATE;IF NOT FOUND THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023';END IF;
 END IF;
 IF v_user IS NOT NULL THEN
  SELECT * INTO v_member FROM public.organization_members WHERE organization_id=p_tenant AND user_id=v_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
  IF EXISTS(SELECT 1 FROM public.platform_superadmins WHERE user_id=v_user) OR v_user=auth.uid() THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';END IF;
  IF v_ctx->>'authority_source'='tenant_admin' AND v_member.role IN ('owner','tenant_owner','admin','tenant_admin') THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';END IF;
 END IF;
 IF p_action='modify_profile' THEN
  IF length(btrim(COALESCE(p_payload->>'full_name','')))<2 OR length(p_payload->>'full_name')>160 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';END IF;
  -- Profile is global: tenant authority cannot edit an identity shared with another tenant.
  IF v_ctx->>'authority_source'<>'platform_superadmin' AND EXISTS(SELECT 1 FROM public.organization_members WHERE user_id=v_user AND organization_id<>p_tenant) THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';END IF;
  SELECT jsonb_build_object('full_name',full_name) INTO v_before FROM public.profiles WHERE id=v_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002';END IF;
  UPDATE public.profiles SET full_name=btrim(p_payload->>'full_name'),updated_at=statement_timestamp() WHERE id=v_user;
  v_result:=jsonb_build_object('user_id',v_user,'full_name',btrim(p_payload->>'full_name'));v_target_type:='profile';
 ELSIF p_action IN ('set_membership_modules','create_invitation') THEN
  IF jsonb_typeof(p_payload->'module_keys') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'module_keys')>20 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->'module_keys')x WHERE jsonb_typeof(x)<>'string') THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';END IF;
  SELECT COALESCE(array_agg(DISTINCT value ORDER BY value),ARRAY[]::text[]) INTO v_modules FROM jsonb_array_elements_text(p_payload->'module_keys');
  IF EXISTS(SELECT 1 FROM unnest(v_modules)m WHERE NOT EXISTS(SELECT 1 FROM public.canonical_module_registry r WHERE r.module_key=m AND r.active) OR NOT EXISTS(SELECT 1 FROM public.canonical_plan_entitlements e WHERE e.plan_version_id=v_plan AND e.entitlement_key='module.'||m AND e.enabled)) THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501';END IF;
  IF p_action='set_membership_modules' THEN
   v_before:=jsonb_build_object('module_keys',v_member.module_keys);
   v_result:=public.operate_admin_user_access(p_tenant,v_user,'membership','MODIFY_MEMBERSHIP_ACCESS',p_reason,p_module_keys=>v_modules);v_target_type:='membership';
  ELSE
   v_role:=p_payload->>'role';v_email:=lower(btrim(COALESCE(p_payload->>'email','')));
   IF v_role IS NULL OR v_role NOT IN ('admin','manager','member') OR (v_role='admin' AND v_ctx->>'authority_source'='tenant_admin') THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';END IF;
   IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' OR length(v_email)>254 OR length(COALESCE(p_payload->>'first_name',''))>100 OR length(COALESCE(p_payload->>'last_name',''))>100 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';END IF;
   IF EXISTS(SELECT 1 FROM auth.users u JOIN public.platform_superadmins ps ON ps.user_id=u.id WHERE lower(u.email)=v_email) THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';END IF;
   IF EXISTS(SELECT 1 FROM public.admin_user_invitations WHERE organization_id=p_tenant AND email=v_email AND status IN ('pending','sent') AND revoked_at IS NULL AND expires_at>statement_timestamp()) OR EXISTS(SELECT 1 FROM auth.users u JOIN public.organization_members m ON m.user_id=u.id WHERE m.organization_id=p_tenant AND lower(u.email)=v_email) THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023';END IF;
   IF NOT EXISTS(SELECT 1 FROM public.canonical_tenant_seats WHERE organization_id=p_tenant AND seats_available>0) THEN RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE='22023';END IF;
   INSERT INTO public.admin_user_invitations(id,organization_id,email,first_name,last_name,intended_role,access_type,module_keys,invited_by,reason,status)
   VALUES(p_target,p_tenant,v_email,NULLIF(btrim(p_payload->>'first_name'),''),NULLIF(btrim(p_payload->>'last_name'),''),v_role,'subscription',v_modules,auth.uid(),btrim(p_reason),'pending');
   v_result:=jsonb_build_object('invitation_id',p_target,'status','pending','delivery_state','READY_TO_SEND','email_sent',false);v_target_type:='invitation';
  END IF;
 ELSIF p_action='cancel_invitation' THEN
  SELECT * INTO v_invite FROM public.admin_user_invitations WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
  IF v_invite.status NOT IN ('pending','sent') OR v_invite.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023';END IF;
  IF v_ctx->>'authority_source'='tenant_admin' AND v_invite.intended_role IN ('owner','admin') THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';END IF;
  v_before:=jsonb_build_object('status',v_invite.status);
  UPDATE public.admin_user_invitations SET status='revoked',revoked_at=statement_timestamp(),updated_at=statement_timestamp() WHERE id=p_target AND organization_id=p_tenant;
  v_result:=jsonb_build_object('invitation_id',p_target,'status','revoked','email_sent',false);v_target_type:='invitation';
 ELSIF p_action='create_project_grant' THEN
  IF p_payload->>'effect' IS NULL OR p_payload->>'effect' NOT IN ('allow','deny') OR NOT EXISTS(SELECT 1 FROM public.project_projects WHERE id=(p_payload->>'project_id')::uuid AND organization_id=p_tenant) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
  IF NOT EXISTS(SELECT 1 FROM public.canonical_plan_entitlements WHERE plan_version_id=v_plan AND entitlement_key='module.projects' AND enabled) OR NOT EXISTS(SELECT 1 FROM public.canonical_role_permissions WHERE role_key=CASE v_member.role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE v_member.role END AND module_key='projects' AND permission_key='READ') THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501';END IF;
  INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,reason,created_by)
  VALUES(p_tenant,v_user,'projects','READ','project',(p_payload->>'project_id')::uuid,p_payload->>'effect',btrim(p_reason),auth.uid()) RETURNING id INTO v_id;
  v_result:=jsonb_build_object('grant_id',v_id,'user_id',v_user,'scope','project','scope_id',p_payload->>'project_id','effect',p_payload->>'effect');v_target_type:='grant';v_target_id:=v_id;
 ELSIF p_action='revoke_project_grant' THEN
  IF v_grant.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023';END IF;
  v_before:=jsonb_build_object('revoked_at',v_grant.revoked_at);
  UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp() WHERE id=p_target AND organization_id=p_tenant;
  v_result:=jsonb_build_object('grant_id',p_target,'revoked',true);v_target_type:='grant';
 ELSIF p_action IN ('attach_resource','detach_resource') THEN
  IF COALESCE((p_payload->>'confirmed')::boolean,false) IS DISTINCT FROM true THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';END IF;
  SELECT * INTO v_resource FROM public.hr_employees WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
  v_before:=jsonb_build_object('user_id',v_resource.user_id);
  IF p_action='attach_resource' THEN
   SELECT lower(email) INTO v_email FROM auth.users WHERE id=v_user AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND (banned_until IS NULL OR banned_until<=statement_timestamp());
   IF v_email IS NULL OR v_email<>lower(btrim(COALESCE(p_payload->>'expected_email',''))) OR v_email<>lower(btrim(COALESCE(v_resource.professional_email,''))) THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023';END IF;
   IF v_resource.user_id IS NOT NULL OR EXISTS(SELECT 1 FROM public.hr_employees WHERE organization_id=p_tenant AND user_id=v_user AND id<>p_target) THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023';END IF;
   UPDATE public.hr_employees SET user_id=v_user,updated_at=statement_timestamp(),updated_by=auth.uid() WHERE id=p_target AND organization_id=p_tenant;
  ELSE
   IF v_resource.user_id IS DISTINCT FROM v_user THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023';END IF;
   UPDATE public.hr_employees SET user_id=NULL,updated_at=statement_timestamp(),updated_by=auth.uid() WHERE id=p_target AND organization_id=p_tenant;
  END IF;
  v_result:=jsonb_build_object('resource_id',p_target,'user_id',CASE WHEN p_action='attach_resource' THEN v_user ELSE NULL END);v_target_type:='resource';
 ELSIF p_action='create_privacy_request' THEN
  IF p_payload->>'request_type' IS NULL OR p_payload->>'request_type' NOT IN ('export','rectification','erasure','anonymization') THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';END IF;
  INSERT INTO public.account_privacy_requests(organization_id,user_id,request_type,reason) VALUES(p_tenant,v_user,p_payload->>'request_type',btrim(p_reason)) RETURNING id INTO v_id;
  v_result:=jsonb_build_object('request_id',v_id,'status','submitted','automatic_processing',false);v_target_type:='privacy_request';v_target_id:=v_id;
 ELSIF p_action='cancel_privacy_request' THEN
  UPDATE public.account_privacy_requests SET status='cancelled',updated_at=statement_timestamp(),handled_by=auth.uid(),handled_at=statement_timestamp(),resolution=btrim(p_reason) WHERE id=p_target AND organization_id=p_tenant AND status='submitted';
  v_result:=jsonb_build_object('request_id',p_target,'status','cancelled');v_target_type:='privacy_request';
 END IF;
 IF v_result IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';END IF;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'admin.'||p_action,v_target_type,v_target_id,'success',v_ctx||jsonb_build_object('target_tenant',p_tenant,'reason',btrim(p_reason),'previous_state',v_before,'resulting_state',v_result));
 RETURN jsonb_build_object('result',v_result,'audit_context',v_ctx||jsonb_build_object('target_tenant',p_tenant));
END $function$
;
-- Local candidate only. Atomic canonical SELF save; no caller-controlled user_id.
CREATE SCHEMA IF NOT EXISTS p6one_profile;
REVOKE ALL ON SCHEMA p6one_profile FROM PUBLIC,anon,authenticated;
CREATE FUNCTION p6one_profile.save(p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth SET row_security=off AS $$
DECLARE actor uuid:=auth.uid(); meta jsonb; full_name_value text;
BEGIN
 IF actor IS NULL OR auth.role()<>'authenticated' THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM auth.users WHERE id=actor AND (deleted_at IS NOT NULL OR banned_until>statement_timestamp())) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.sessions WHERE id=(auth.jwt()->>'session_id')::uuid AND user_id=actor AND (not_after IS NULL OR not_after>statement_timestamp())) THEN RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501';END IF;
 IF EXISTS(SELECT 1 FROM auth.mfa_factors WHERE user_id=actor AND status='verified') AND auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501';END IF;
 IF NOT public.is_platform_superadmin() AND NOT EXISTS(SELECT 1 FROM public.organization_members WHERE user_id=actor AND status='active' AND suspended_at IS NULL AND revoked_at IS NULL AND starts_at<=statement_timestamp() AND (ends_at IS NULL OR ends_at>statement_timestamp())) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 IF p_payload->>'kind'='profile_preferences' THEN
  IF jsonb_typeof(p_payload)<>'object' OR (SELECT count(*) FROM jsonb_object_keys(p_payload))<>5 OR NOT p_payload ?& ARRAY['kind','language','theme','dateFormat','timezone'] OR EXISTS(SELECT 1 FROM jsonb_each(p_payload)e WHERE jsonb_typeof(e.value)<>'string') OR (p_payload->>'language') NOT IN ('fr','en','es') OR (p_payload->>'theme') NOT IN ('light','dark','system') OR (p_payload->>'dateFormat') NOT IN ('dd/MM/yyyy','MM/dd/yyyy','yyyy-MM-dd') OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=p_payload->>'timezone') THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';END IF;
  SELECT raw_user_meta_data INTO meta FROM auth.users WHERE id=actor FOR UPDATE;
  UPDATE auth.users SET raw_user_meta_data=COALESCE(meta,'{}'::jsonb)||jsonb_build_object('language',p_payload->>'language','theme',p_payload->>'theme','date_format',p_payload->>'dateFormat','timezone',p_payload->>'timezone'),updated_at=statement_timestamp() WHERE id=actor;
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
  VALUES(actor,NULL,'profile.preferences_updated','profile',actor,'success',jsonb_build_object('authority_source','self','reason','Mise à jour de mes préférences','changed_fields',ARRAY['language','theme','date_format','timezone']));
  RETURN jsonb_build_object('saved',true,'kind','profile_preferences');
 END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR (SELECT count(*) FROM jsonb_object_keys(p_payload))<>4 OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload)k WHERE k NOT IN ('firstName','lastName','displayName','phone')) OR EXISTS(SELECT 1 FROM jsonb_each(p_payload) e WHERE jsonb_typeof(e.value)<>'string') THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';END IF;
 IF NOT p_payload ?& ARRAY['firstName','lastName','displayName','phone'] OR length(p_payload->>'firstName')>100 OR length(p_payload->>'lastName')>100 OR length(p_payload->>'phone')>50 OR length(p_payload->>'displayName')>160 OR COALESCE(p_payload->>'displayName','') !~ '[^[:space:]]' THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';END IF;
 full_name_value:=btrim(p_payload->>'displayName');
 SELECT raw_user_meta_data INTO meta FROM auth.users WHERE id=actor FOR UPDATE;
 PERFORM 1 FROM public.profiles WHERE id=actor FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002';END IF;
 -- Only descriptive identity metadata, never roles or app_metadata.
 UPDATE auth.users SET raw_user_meta_data=COALESCE(meta,'{}'::jsonb)||jsonb_build_object('first_name',btrim(p_payload->>'firstName'),'last_name',btrim(p_payload->>'lastName'),'phone',btrim(p_payload->>'phone'),'display_name',full_name_value,'full_name',full_name_value),updated_at=statement_timestamp() WHERE id=actor;
 UPDATE public.profiles SET full_name=full_name_value,updated_at=statement_timestamp() WHERE id=actor;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(actor,NULL,'profile.self_updated','profile',actor,'success',jsonb_build_object('authority_source','self','reason','Mise à jour de mon profil','changed_fields',ARRAY['first_name','last_name','full_name','phone']));
 RETURN jsonb_build_object('saved',true,'full_name',full_name_value);
END $$;
REVOKE ALL ON FUNCTION p6one_profile.save(jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.p6_save_self_profile(p_payload jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog,p6one_profile AS $$ SELECT p6one_profile.save(p_payload); $$;
REVOKE ALL ON FUNCTION public.p6_save_self_profile(jsonb) FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA p6one_profile TO authenticated;
GRANT EXECUTE ON FUNCTION p6one_profile.save(jsonb),public.p6_save_self_profile(jsonb) TO authenticated;
CREATE FUNCTION public.p6_profile_capabilities()
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT jsonb_build_object('save',auth.uid() IS NOT NULL); $$;
REVOKE ALL ON FUNCTION public.p6_profile_capabilities() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_profile_capabilities() TO authenticated;
CREATE FUNCTION p6one_profile.sessions()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth SET row_security=off AS $$
DECLARE actor uuid:=auth.uid(); rows jsonb;
BEGIN
 IF actor IS NULL OR auth.role()<>'authenticated' THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='42501';END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.sessions WHERE id=(auth.jwt()->>'session_id')::uuid AND user_id=actor AND (not_after IS NULL OR not_after>statement_timestamp())) THEN RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501';END IF;
 IF EXISTS(SELECT 1 FROM auth.mfa_factors WHERE user_id=actor AND status='verified') AND auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501';END IF;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'created_at',created_at,'updated_at',updated_at,'aal',aal,'current',id=(auth.jwt()->>'session_id')::uuid) ORDER BY created_at DESC),'[]'::jsonb) INTO rows FROM (SELECT id,created_at,updated_at,aal FROM auth.sessions WHERE user_id=actor AND (not_after IS NULL OR not_after>statement_timestamp()) ORDER BY created_at DESC LIMIT 50)s;
 RETURN rows;
END $$;
REVOKE ALL ON FUNCTION p6one_profile.sessions() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION p6one_profile.sessions() TO authenticated;
CREATE FUNCTION public.p6_self_sessions()
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog,p6one_profile AS $$ SELECT p6one_profile.sessions(); $$;
REVOKE ALL ON FUNCTION public.p6_self_sessions() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_self_sessions() TO authenticated;

COMMIT;
