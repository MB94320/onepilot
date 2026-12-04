-- Reuse the canonical DEMO provenance for the existing manual-licence workflow.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE item record; definition text; previous text; revised text;
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_organization_designation.governed_company(uuid)'))
    IS DISTINCT FROM 'fccd9f315372ca9240d3cf55406c4a27'
 THEN RAISE EXCEPTION 'ADM_LICENCE_COMPANY_PROVENANCE_GUARD_DRIFT'; END IF;
 FOR item IN SELECT * FROM (VALUES
  ('p6one_verified_tenant_admin.manual_licence_allowed(uuid)','c04b7e43434c0def7b76bad801fd579b','4be1bff71276f81345f74a0256d6642e',false),
  ('public.p6_admin_manual_subscription_targets()','22c7eeefc29c8cebc870a4d36ec154ac','829571231d1f501191c3d7e6c1d80f89',true),
  ('public.p6_admin_manual_subscription_targets(boolean)','29018e1e1f4753c109471b3157f3db70','ec58081d0cc90da1c0998d2f498b22dd',true),
  ('public.p6_admin_manual_subscription_lifecycle_targets()','311f11e4856fd798ce8a769524e05640','0b4cb34320a7b453cdcc39af1e48bcc4',true)
 ) signatures(signature,body_hash,result_hash,targets)
 LOOP
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(item.signature)) IS DISTINCT FROM item.body_hash
  THEN RAISE EXCEPTION 'ADM_LICENCE_COMPANY_PROVENANCE_BASELINE_DRIFT %',item.signature; END IF;
  definition:=pg_get_functiondef(item.signature::regprocedure);
  IF item.targets THEN
   previous:=$old$OR (o.slug LIKE 'qa-%' AND o.type='company')$old$;
   revised:=$new$OR o.type='company'$new$;
   IF cardinality(string_to_array(definition,previous)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_LICENCE_COMPANY_PROVENANCE_TARGET_ANCHOR %',item.signature; END IF;
   EXECUTE replace(definition,previous,revised);
  ELSE
   previous:=$old$WHERE o.id=p_tenant AND o.type='company' AND o.slug ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'$old$;
   revised:=$new$WHERE o.id=p_tenant AND o.type='company' AND p6one_admin_organization_designation.governed_company(o.id)$new$;
   IF cardinality(string_to_array(definition,previous)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_LICENCE_COMPANY_PROVENANCE_AUTHORITY_ANCHOR'; END IF;
   definition:=replace(definition,previous,revised);
   previous:=$old$AND a.metadata->>'slug'=o.slug AND a.metadata->>'first_role'='owner' AND a.metadata->>'type'='company'$old$;
   revised:=$new$AND a.metadata->>'first_role'='owner' AND a.metadata->>'type'='company'
   AND (
     (a.metadata@>'{"provisioning_scope":"synthetic_demo","project_ref":"rstazhtzkfftspusooqc"}'::jsonb
        AND a.target_user_id<>a.user_id AND a.metadata->>'slug' ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
     OR (NOT (a.metadata ?| ARRAY['provisioning_scope','project_ref'])
        AND o.slug ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$' AND a.metadata->>'slug'=o.slug)
   )$new$;
   IF cardinality(string_to_array(definition,previous)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_LICENCE_COMPANY_PROVENANCE_OWNER_ANCHOR'; END IF;
   EXECUTE replace(definition,previous,revised);
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(item.signature)) IS DISTINCT FROM item.result_hash
  THEN RAISE EXCEPTION 'ADM_LICENCE_COMPANY_PROVENANCE_RESULT_DRIFT %',item.signature; END IF;
 END LOOP;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
