-- Keep issued plan versions, subscriptions and audit. Use the existing lifecycle to revoke individual contracts.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $guard$
DECLARE
 v_assign regprocedure:=to_regprocedure('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)');
 v_definition text;
 v_old constant text:=$old$  IF NOT FOUND THEN RAISE EXCEPTION 'PLAN_VERSION_NOT_ASSIGNABLE' USING ERRCODE='22023'; END IF;$old$;
 v_new constant text:=$new$  IF NOT FOUND THEN RAISE EXCEPTION 'PLAN_VERSION_NOT_ASSIGNABLE' USING ERRCODE='22023'; END IF;

  IF (v_plan_code LIKE 'qa-manual-pilot-%' AND p_status IS DISTINCT FROM 'trialing')
     OR ((v_plan_code LIKE 'qa-manual-offered-%' OR v_plan_code LIKE 'qa-manual-partner-%')
         AND p_status IS DISTINCT FROM 'active')
  THEN RAISE EXCEPTION 'CUSTOM_LICENCE_INVALID' USING ERRCODE='22023'; END IF;$new$;
BEGIN
 v_definition:=pg_get_functiondef(v_assign);
 IF strpos(v_definition,v_new)=0 THEN RAISE EXCEPTION 'ADM18_CUSTOM_LICENCE_KIND_BASELINE'; END IF;
 EXECUTE replace(v_definition,v_new,v_old);
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_assign) IS DISTINCT FROM '4d5a496e20980ca2fb9f99f0cc8707cb'
 THEN RAISE EXCEPTION 'ADM18_CUSTOM_LICENCE_ROLLBACK_BASELINE'; END IF;
END
$guard$;

DROP FUNCTION public.p6_admin_assign_custom_manual_licence(uuid,uuid,text,text[],integer,timestamptz,timestamptz,text);
DROP FUNCTION public.p6_admin_custom_manual_licence_options(uuid);
DROP FUNCTION p6one_admin_custom_licence.assign(uuid,uuid,text,text[],integer,timestamptz,timestamptz,text);
DROP FUNCTION p6one_admin_custom_licence.options(uuid);
DROP FUNCTION p6one_admin_custom_licence.require_tenant(uuid);
DROP VIEW p6one_admin_custom_licence.eligible_modules;
DROP SCHEMA p6one_admin_custom_licence;
NOTIFY pgrst,'reload schema';
COMMIT;
