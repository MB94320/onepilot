-- Remove the command path and capability, preserving links and their audit history.
BEGIN;
DO $precondition$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)')
    AND md5(prosrc)='1718338c989946d0ff3ac8d03ed42075' AND NOT prosecdef AND provolatile='v' AND pronargdefaults=1
    AND pg_get_function_arguments(oid)=$args$p_scope text, p_tenant uuid, p_action text, p_target uuid, p_reason text, p_payload jsonb DEFAULT '{}'::jsonb$args$)
   OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=to_regprocedure('public.p6_admin_membership_capabilities(uuid)')
    AND md5(prosrc)='f4332cf1aa1210929165a20b4e6e43a5' AND NOT prosecdef AND provolatile='s' AND pronargdefaults=0
    AND pg_get_function_arguments(oid)='p_tenant uuid')
 THEN RAISE EXCEPTION 'RESOURCE_LINK_ROLLBACK_PRECONDITION'; END IF;
END
$precondition$;
CREATE OR REPLACE FUNCTION public.p6_admin_command(p_scope text,p_tenant uuid,p_action text,p_target uuid,p_reason text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $command$
 SELECT p6one_admin_membership.operate(p_scope,p_tenant,p_action,p_target,p_reason,p_payload)
$command$;
CREATE OR REPLACE FUNCTION public.p6_admin_membership_capabilities(p_tenant uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $capability$
 SELECT jsonb_build_object(
   'authority',p6one_admin_membership.require_authority(p_tenant),
   'external_role_transition',true,
   'executive_role_transition',EXISTS(SELECT FROM public.organizations o WHERE o.id=p_tenant AND o.owner_user_id=auth.uid()),
   'actions',jsonb_build_array('suspend_membership','reactivate_membership','set_membership_role','set_membership_expiry','revoke_membership')
 )
$capability$;
DROP FUNCTION p6one_admin_membership.operate_resource_link(text,uuid,text,uuid,text,jsonb);
DROP FUNCTION p6one_admin_membership.resource_link_visible(uuid,text);
COMMIT;
