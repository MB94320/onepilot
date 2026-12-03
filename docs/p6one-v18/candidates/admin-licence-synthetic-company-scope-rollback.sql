-- Restore the four preceding definitions while retaining all issued company licences and audit.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $scope$
DECLARE
  item record;
  function_id regprocedure;
  definition text;
  body text;
  prior_command constant text := 'p6one_verified_tenant_admin.demo_business_role(p_organization_id) IS NULL';
  current_command constant text := 'NOT p6one_verified_tenant_admin.manual_licence_allowed(p_organization_id)';
  prior_targets constant text := $target$WHERE o.slug IN ('orion-freelance','nexa-conseil','asteria-industries')
      AND p6one_verified_tenant_admin.demo_business_role(o.id) IS NOT NULL$target$;
  current_targets constant text := $target$WHERE (o.slug IN ('orion-freelance','nexa-conseil','asteria-industries')
            OR (o.slug LIKE 'qa-%' AND o.type='company'))
      AND p6one_verified_tenant_admin.manual_licence_allowed(o.id)$target$;
  before_text text;
  after_text text;

BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)','65562c743e7ef1c490455550c9a65c46',false),
    ('public.p6_admin_manual_subscription_targets()','108205825cc233b8423cf548cc38aad8',true),
    ('public.p6_admin_manual_subscription_transition(uuid,uuid,text,timestamptz,text)','e8e04410206bd7459140bee71f788f9d',false),
    ('public.p6_admin_manual_subscription_lifecycle_targets()','0482bb59806be30b12983e66fd91cc2f',true)
  ) AS functions(signature, original_md5, targets) LOOP
    function_id := to_regprocedure(item.signature);
    definition := pg_get_functiondef(function_id);
    SELECT prosrc INTO body FROM pg_proc WHERE oid=function_id;
    before_text := CASE WHEN item.targets THEN current_targets ELSE current_command END;
    after_text := CASE WHEN item.targets THEN prior_targets ELSE prior_command END;
    IF strpos(definition,before_text)=0 OR md5(replace(body,before_text,after_text)) IS DISTINCT FROM item.original_md5
    THEN RAISE EXCEPTION 'ADM18_SYNTHETIC_LICENCE_ROLLBACK_MISMATCH: %',item.signature; END IF;
    EXECUTE replace(definition,before_text,after_text);
  END LOOP;
END
$scope$;
DROP FUNCTION p6one_verified_tenant_admin.manual_licence_allowed(uuid);
COMMIT;
