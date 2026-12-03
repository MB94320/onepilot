-- Tenant invitation preparation and cancellation only. No Auth provisioning or delivery.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
DECLARE
 v_authority regprocedure := to_regprocedure('p6one_admin_membership.require_authority(uuid)');
BEGIN
 IF v_authority IS NULL OR md5(pg_get_functiondef(v_authority)) IS DISTINCT FROM '60ab870969d7b3a589329d376d84aaf3'
    OR to_regnamespace('p6one_admin_invitation') IS NOT NULL
    OR to_regprocedure('public.p6_admin_invitation_command(uuid,text,uuid,text,jsonb)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_invitation_capability(uuid)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_invitation_read(uuid,uuid)') IS NOT NULL
    OR to_regclass('public.canonical_tenant_seats') IS NULL
    OR NOT EXISTS (
      SELECT FROM pg_class i JOIN pg_index x ON x.indexrelid=i.oid
      WHERE i.oid=to_regclass('public.admin_user_invitations_open_email_idx')
        AND x.indrelid=to_regclass('public.admin_user_invitations') AND x.indisunique AND x.indisvalid)
    OR NOT EXISTS (SELECT FROM pg_class WHERE oid=to_regclass('public.admin_user_invitations') AND relrowsecurity AND relforcerowsecurity)
    OR EXISTS (SELECT FROM pg_trigger WHERE tgrelid=to_regclass('public.admin_user_invitations') AND NOT tgisinternal)
    OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
    OR NOT has_function_privilege(current_user,v_authority,'EXECUTE')
    OR NOT has_table_privilege(current_user,'public.admin_user_invitations','SELECT')
    OR NOT has_table_privilege(current_user,'public.admin_user_invitations','INSERT')
    OR NOT has_table_privilege(current_user,'public.admin_user_invitations','UPDATE')
    OR NOT has_table_privilege(current_user,'public.canonical_audit_events','INSERT')
 THEN RAISE EXCEPTION 'ADMIN_INVITATION_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_admin_invitation;
REVOKE ALL ON SCHEMA p6one_admin_invitation FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA p6one_admin_invitation TO authenticated;

CREATE FUNCTION p6one_admin_invitation.receipt(p_row public.admin_user_invitations)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $receipt$
 SELECT jsonb_build_object('invitation_id',p_row.id,'organization_id',p_row.organization_id,
   'status',p_row.status,'sent_at',p_row.sent_at,'revoked_at',p_row.revoked_at,
   'intended_role',p_row.intended_role,'module_keys',p_row.module_keys,
   'email_sent',false)
$receipt$;

CREATE FUNCTION p6one_admin_invitation.capability(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $capability$
DECLARE v_role text;
BEGIN
 v_role:=p6one_admin_membership.require_authority(p_tenant);
 RETURN jsonb_build_object('organization_id',p_tenant,'authority',v_role,
   'actions',jsonb_build_array('create_invitation','cancel_invitation'));
END
$capability$;

CREATE FUNCTION p6one_admin_invitation.read_receipt(p_tenant uuid,p_target uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $read$
DECLARE
 v_role text := p6one_admin_membership.require_authority(p_tenant);
 v_row public.admin_user_invitations%ROWTYPE;
BEGIN
 SELECT * INTO v_row FROM public.admin_user_invitations WHERE id=p_target AND organization_id=p_tenant;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF v_row.intended_role NOT IN ('admin','manager','member')
    OR (v_role='tenant_admin' AND v_row.intended_role='admin')
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 RETURN p6one_admin_invitation.receipt(v_row);
END
$read$;

CREATE FUNCTION p6one_admin_invitation.operate(
 p_tenant uuid,p_action text,p_target uuid,p_reason text,p_payload jsonb
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $command$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_authority text;
 v_owner uuid;
 v_plan uuid;
 v_row public.admin_user_invitations%ROWTYPE;
 v_before jsonb;
 v_result jsonb;
 v_role text;
 v_email text;
 v_modules text[];
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('create_invitation','cancel_invitation')
    OR p_target IS NULL OR length(btrim(coalesce(p_reason,'')))<12 OR length(p_reason)>2000
    OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR octet_length(p_payload::text)>8192
    OR (p_action='cancel_invitation' AND p_payload IS DISTINCT FROM '{}'::jsonb)
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 v_authority:=p6one_admin_membership.require_authority(p_tenant);

 -- Share the seat serialization boundary with the existing membership lifecycle.
 SELECT owner_user_id INTO v_owner FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.organization_members
 WHERE organization_id=p_tenant AND user_id=v_actor
   AND CASE role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE role END=v_authority
   AND status='active' AND suspended_at IS NULL AND revoked_at IS NULL
   AND starts_at<=v_now AND (ends_at IS NULL OR ends_at>v_now)
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='create_invitation' THEN
   IF EXISTS(SELECT FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('email','first_name','last_name','role','module_keys'))
      OR jsonb_typeof(p_payload->'email') IS DISTINCT FROM 'string'
      OR jsonb_typeof(p_payload->'role') IS DISTINCT FROM 'string'
      OR (p_payload?'first_name' AND jsonb_typeof(p_payload->'first_name') IS DISTINCT FROM 'string')
      OR (p_payload?'last_name' AND jsonb_typeof(p_payload->'last_name') IS DISTINCT FROM 'string')
      OR jsonb_typeof(p_payload->'module_keys') IS DISTINCT FROM 'array'
   THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
   IF jsonb_array_length(p_payload->'module_keys')>20
      OR EXISTS(SELECT FROM jsonb_array_elements(p_payload->'module_keys') m WHERE jsonb_typeof(m)<>'string')
   THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
   v_role:=p_payload->>'role';
   v_email:=lower(btrim(p_payload->>'email'));
   IF v_role NOT IN ('admin','manager','member') OR (v_role='admin' AND v_authority<>'tenant_owner')
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' OR length(v_email)>254
      OR length(coalesce(p_payload->>'first_name',''))>100 OR length(coalesce(p_payload->>'last_name',''))>100
   THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;

   SELECT plan_version_id INTO v_plan FROM public.platform_subscriptions
   WHERE organization_id=p_tenant AND is_current AND status IN ('active','trialing') FOR SHARE;
   IF v_plan IS NULL THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501'; END IF;
   SELECT coalesce(array_agg(DISTINCT value ORDER BY value),ARRAY[]::text[]) INTO v_modules
     FROM jsonb_array_elements_text(p_payload->'module_keys');
   IF EXISTS(
      SELECT FROM unnest(v_modules) m
      WHERE NOT EXISTS(SELECT FROM public.canonical_module_registry r WHERE r.module_key=m AND r.active)
         OR NOT EXISTS(SELECT FROM public.canonical_plan_entitlements e
           WHERE e.plan_version_id=v_plan AND e.entitlement_key='module.'||m AND e.enabled)
   ) THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501'; END IF;

   IF EXISTS(
     SELECT FROM auth.users u WHERE lower(u.email)=v_email AND (
       u.id=v_actor OR u.id=v_owner OR EXISTS(SELECT FROM public.platform_superadmins p WHERE p.user_id=u.id)
     )
   ) THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF EXISTS(
     SELECT FROM auth.users u JOIN public.organization_members m ON m.user_id=u.id
     WHERE lower(u.email)=v_email AND m.organization_id=p_tenant
   ) OR EXISTS(
     SELECT FROM public.admin_user_invitations i
     WHERE i.organization_id=p_tenant AND lower(i.email)=v_email AND i.status IN ('pending','sent')
   ) THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;

   IF NOT EXISTS(SELECT FROM public.canonical_tenant_seats WHERE organization_id=p_tenant AND seats_available>0)
   THEN RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE='22023'; END IF;
   BEGIN
     INSERT INTO public.admin_user_invitations(
       id,organization_id,email,first_name,last_name,intended_role,access_type,module_keys,invited_by,reason,status)
     VALUES(
       p_target,p_tenant,v_email,nullif(btrim(p_payload->>'first_name'),''),nullif(btrim(p_payload->>'last_name'),''),
       v_role,'subscription',v_modules,v_actor,btrim(p_reason),'pending') RETURNING * INTO STRICT v_row;
   EXCEPTION WHEN unique_violation THEN
     RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023';
   END;
   IF v_row.status<>'pending' OR v_row.sent_at IS NOT NULL OR v_row.revoked_at IS NOT NULL OR v_row.invited_user_id IS NOT NULL
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 ELSE
   SELECT * INTO v_row FROM public.admin_user_invitations WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
   IF v_row.intended_role NOT IN ('admin','manager','member')
      OR (v_authority='tenant_admin' AND v_row.intended_role='admin')
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF EXISTS(
      SELECT FROM auth.users u WHERE (u.id=v_row.invited_user_id OR lower(u.email)=lower(v_row.email)) AND (
        u.id=v_actor OR u.id=v_owner OR EXISTS(SELECT FROM public.platform_superadmins p WHERE p.user_id=u.id)
      )
   ) THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF v_row.status NOT IN ('pending','sent') OR v_row.revoked_at IS NOT NULL OR v_row.accepted_at IS NOT NULL
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   v_before:=p6one_admin_invitation.receipt(v_row);
   UPDATE public.admin_user_invitations SET status='revoked',revoked_at=v_now,updated_at=v_now
   WHERE id=p_target AND organization_id=p_tenant RETURNING * INTO STRICT v_row;
 END IF;
 v_result:=p6one_admin_invitation.receipt(v_row);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES (v_actor,p_tenant,'admin.'||p_action,'invitation',p_target,'success',
   jsonb_build_object('authority_source',v_authority,'reason',btrim(p_reason),'before',v_before,'after',v_result));
 RETURN v_result;
END
$command$;

CREATE FUNCTION public.p6_admin_invitation_command(
 p_tenant uuid,p_action text,p_target uuid,p_reason text,p_payload jsonb
)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $wrapper$
 SELECT p6one_admin_invitation.operate(p_tenant,p_action,p_target,p_reason,p_payload)
$wrapper$;

CREATE FUNCTION public.p6_admin_invitation_capability(p_tenant uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $wrapper$
 SELECT p6one_admin_invitation.capability(p_tenant)
$wrapper$;

CREATE FUNCTION public.p6_admin_invitation_read(p_tenant uuid,p_target uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $wrapper$
 SELECT p6one_admin_invitation.read_receipt(p_tenant,p_target)
$wrapper$;

REVOKE ALL ON FUNCTION p6one_admin_invitation.receipt(public.admin_user_invitations),
 p6one_admin_invitation.operate(uuid,text,uuid,text,jsonb),p6one_admin_invitation.capability(uuid),
 p6one_admin_invitation.read_receipt(uuid,uuid),
 public.p6_admin_invitation_command(uuid,text,uuid,text,jsonb),public.p6_admin_invitation_capability(uuid),
 public.p6_admin_invitation_read(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_invitation.operate(uuid,text,uuid,text,jsonb),
 p6one_admin_invitation.capability(uuid),p6one_admin_invitation.read_receipt(uuid,uuid),
 public.p6_admin_invitation_command(uuid,text,uuid,text,jsonb),public.p6_admin_invitation_capability(uuid),
 public.p6_admin_invitation_read(uuid,uuid) TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
