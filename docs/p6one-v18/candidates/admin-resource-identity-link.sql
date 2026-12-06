-- Restore the audited tenant resource-link operation on the canonical admin command.
BEGIN;
DO $precondition$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)')
    AND md5(prosrc)='20ff5d888294c81041c035c453245930' AND NOT prosecdef AND provolatile='v' AND pronargdefaults=1
    AND pg_get_function_arguments(oid)=$args$p_scope text, p_tenant uuid, p_action text, p_target uuid, p_reason text, p_payload jsonb DEFAULT '{}'::jsonb$args$)
   OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=to_regprocedure('public.p6_admin_membership_capabilities(uuid)')
    AND md5(prosrc)='4fe3841201157aebc4074af4e0266274' AND NOT prosecdef AND provolatile='s' AND pronargdefaults=0
    AND pg_get_function_arguments(oid)='p_tenant uuid')
   OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_membership.require_authority(uuid)')
    AND md5(prosrc)='72182ef4c9aea8f19b59fc9e50374f75' AND prosecdef)
   OR NOT EXISTS(SELECT FROM pg_index i WHERE i.indexrelid=to_regclass('public.hr_employees_user_unique')
     AND i.indrelid='public.hr_employees'::regclass AND i.indisunique AND i.indisvalid
     AND i.indpred IS NULL AND i.indexprs IS NULL
     AND pg_get_indexdef(i.indexrelid,1,true)='organization_id' AND pg_get_indexdef(i.indexrelid,2,true)='user_id')
   OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.hr_employees'::regclass)
 THEN RAISE EXCEPTION 'RESOURCE_LINK_PRECONDITION'; END IF;
END
$precondition$;

CREATE FUNCTION p6one_admin_membership.resource_link_visible(p_tenant uuid,p_authority text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $visible$
 SELECT coalesce(public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL)
   AND (p_authority='tenant_owner' OR (p_authority='tenant_admin'
     AND public.p6one_authorize(p_tenant,'resources','ADMIN','tenant',NULL)
     AND public.p6one_authorize(p_tenant,'resources','READ','reporting',p_tenant))),false)
$visible$;
REVOKE ALL ON FUNCTION p6one_admin_membership.resource_link_visible(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_membership.resource_link_visible(uuid,text) TO authenticated;

CREATE FUNCTION p6one_admin_membership.operate_resource_link(
 p_scope text,p_tenant uuid,p_action text,p_target uuid,p_reason text,p_payload jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $operation$
DECLARE
 v_actor uuid:=auth.uid();
 v_now timestamptz:=statement_timestamp();
 v_authority text;
 v_user uuid;
 v_owner uuid;
 v_email text;
 v_resource public.hr_employees%ROWTYPE;
 v_membership public.organization_members%ROWTYPE;
 v_active boolean;
 v_result jsonb;
BEGIN
 IF p_scope IS DISTINCT FROM 'tenant' OR p_tenant IS NULL
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('attach_resource','detach_resource')
   OR p_target IS NULL OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 8 AND 500
   OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR p_payload->'confirmed' IS DISTINCT FROM 'true'::jsonb
   OR jsonb_typeof(p_payload->'user_id') IS DISTINCT FROM 'string'
   OR coalesce(p_payload->>'user_id','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
   OR (p_action='attach_resource' AND (
     p_payload IS DISTINCT FROM jsonb_build_object('user_id',p_payload->'user_id','expected_email',p_payload->'expected_email','confirmed',true)
     OR jsonb_typeof(p_payload->'expected_email') IS DISTINCT FROM 'string'
     OR length(btrim(coalesce(p_payload->>'expected_email',''))) NOT BETWEEN 3 AND 320))
   OR (p_action='detach_resource' AND p_payload IS DISTINCT FROM jsonb_build_object('user_id',p_payload->'user_id','confirmed',true))
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;

 v_user:=(p_payload->>'user_id')::uuid;
 -- Lock in the same order as the canonical membership command.
 v_authority:=p6one_admin_membership.require_authority(p_tenant);
 IF p6one_admin_membership.resource_link_visible(p_tenant,v_authority) IS NOT TRUE
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT owner_user_id INTO v_owner FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND OR v_actor=v_user OR v_user=v_owner
    OR EXISTS(SELECT FROM public.platform_superadmins WHERE user_id=v_user)
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.organization_members
 WHERE organization_id=p_tenant AND user_id=v_actor AND status='active'
   AND CASE role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE role END=v_authority
   AND suspended_at IS NULL AND revoked_at IS NULL AND starts_at<=v_now AND (ends_at IS NULL OR ends_at>v_now)
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 SELECT * INTO v_membership FROM public.organization_members
 WHERE organization_id=p_tenant AND user_id=v_user FOR UPDATE;
 IF NOT FOUND OR coalesce(v_membership.role,'') NOT IN ('manager','member','user')
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 v_active:=coalesce(v_membership.status='active' AND v_membership.suspended_at IS NULL AND v_membership.revoked_at IS NULL
    AND v_membership.starts_at<=v_now AND (v_membership.ends_at IS NULL OR v_membership.ends_at>v_now),false);
 SELECT * INTO v_resource FROM public.hr_employees WHERE organization_id=p_tenant AND id=p_target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='attach_resource' THEN
   IF NOT v_active OR v_resource.is_active IS NOT TRUE THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   SELECT lower(btrim(email)) INTO v_email FROM auth.users
   WHERE id=v_user AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND is_anonymous IS FALSE
     AND (banned_until IS NULL OR banned_until<=v_now) FOR SHARE;
   IF NOT FOUND OR nullif(v_email,'') IS NULL OR v_email IS DISTINCT FROM lower(btrim(p_payload->>'expected_email'))
      OR v_email IS DISTINCT FROM lower(btrim(v_resource.professional_email))
      OR v_resource.user_id IS NOT NULL
      OR EXISTS(SELECT FROM public.hr_employees WHERE organization_id=p_tenant AND user_id=v_user)
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='23505'; END IF;
 ELSE
   -- Keep an audited role or beneficiary tied to the historical evidence.
   IF v_active OR v_resource.user_id IS DISTINCT FROM v_user
      OR EXISTS(SELECT FROM public.finance_expense_reports r WHERE r.organization_id=p_tenant
        AND p_target IN (r.employee_id,r.manager_approved_by,r.finance_approved_by))
      OR EXISTS(SELECT FROM public.canonical_audit_events a WHERE a.organization_id=p_tenant
        AND a.actor_user_id=v_user AND a.result='success' AND a.action_key LIKE 'finance.expense.%')
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='23505'; END IF;
 END IF;

 UPDATE public.hr_employees
 SET user_id=CASE WHEN p_action='attach_resource' THEN v_user ELSE NULL END,updated_at=clock_timestamp(),updated_by=v_actor
 WHERE id=p_target AND organization_id=p_tenant
 RETURNING jsonb_build_object('resource_id',id,'user_id',user_id) INTO STRICT v_result;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(v_actor,p_tenant,'admin.'||p_action,'resource',p_target,'success',
   jsonb_build_object('before',jsonb_build_object('user_id',v_resource.user_id),'after',v_result,'reason',btrim(p_reason)));
 RETURN jsonb_build_object('result',v_result);
EXCEPTION WHEN unique_violation THEN
 RAISE EXCEPTION 'CONFLICT' USING ERRCODE='23505';
END
$operation$;
REVOKE ALL ON FUNCTION p6one_admin_membership.operate_resource_link(text,uuid,text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_membership.operate_resource_link(text,uuid,text,uuid,text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.p6_admin_command(p_scope text,p_tenant uuid,p_action text,p_target uuid,p_reason text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $command$
 SELECT CASE WHEN p_action IN ('attach_resource','detach_resource')
   THEN p6one_admin_membership.operate_resource_link(p_scope,p_tenant,p_action,p_target,p_reason,p_payload)
   ELSE p6one_admin_membership.operate(p_scope,p_tenant,p_action,p_target,p_reason,p_payload) END
$command$;

CREATE OR REPLACE FUNCTION public.p6_admin_membership_capabilities(p_tenant uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $capability$
 SELECT jsonb_build_object(
   'authority',actor.authority,
   'external_role_transition',true,
   'executive_role_transition',EXISTS(SELECT FROM public.organizations o WHERE o.id=p_tenant AND o.owner_user_id=auth.uid()),
   'actions',jsonb_build_array('suspend_membership','reactivate_membership','set_membership_role','set_membership_expiry','revoke_membership'),
   'resource_link_actions',p6one_admin_membership.resource_link_visible(p_tenant,actor.authority)
 )
 FROM (SELECT p6one_admin_membership.require_authority(p_tenant) AS authority) actor
$capability$;
COMMIT;
