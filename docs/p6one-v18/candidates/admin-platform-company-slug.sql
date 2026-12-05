-- Allow normal company identifiers for server-attested synthetic DEMO provisioning.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE
 v_create regprocedure:=to_regprocedure('p6one_admin_organization_create.create_company(uuid,text,text,uuid,text)');
 v_audit regprocedure:=to_regprocedure('p6one_admin_platform_audit.read_page(integer)');
 patch record;
 definition text;
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES (v_create,'9b72565ec36ed35ff14fd491c2b149c5'),(v_audit,'391895f9eae62abe3959f771b6610498')) expected(fn,digest)
  LEFT JOIN pg_proc p ON p.oid=expected.fn
  WHERE md5(p.prosrc) IS DISTINCT FROM expected.digest OR p.proowner<>current_user::regrole OR NOT p.prosecdef
 ) THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_SLUG_BASELINE_DRIFT'; END IF;

 FOR patch IN SELECT * FROM (VALUES
  (1,v_create,$before$OR length(v_slug) NOT BETWEEN 7 AND 63 OR v_slug !~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'$before$,$after$OR length(v_slug) NOT BETWEEN 3 AND 63 OR v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    OR v_slug IN ('access-denied','api','auth','brand','demo','forgot-password','help','internal','invitation-rattachement','login','logout','p6-geography','platform','profile','reset-password','select-organization','templates')$after$),
  (2,v_audit,$before$AND c.metadata->>'slug'~'^qa-[a-z0-9]+(-[a-z0-9]+)*$'$before$,$after$AND ((NOT (c.metadata ?| ARRAY['provisioning_scope','project_ref']) AND c.metadata->>'slug'~'^qa-[a-z0-9]+(-[a-z0-9]+)*$')
         OR (c.metadata@>'{"provisioning_scope":"synthetic_demo","project_ref":"rstazhtzkfftspusooqc"}'::jsonb
             AND c.target_user_id<>c.user_id
             AND c.metadata->>'slug' ~ '^[a-z0-9]+(-[a-z0-9]+)*$'))$after$),
  (3,v_audit,$before$AND c.metadata->>'slug' ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'$before$,$after$AND ((NOT (c.metadata ?| ARRAY['provisioning_scope','project_ref']) AND c.metadata->>'slug' ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$')
         OR (c.metadata@>'{"provisioning_scope":"synthetic_demo","project_ref":"rstazhtzkfftspusooqc"}'::jsonb
             AND c.target_user_id<>c.user_id
             AND c.metadata->>'slug' ~ '^[a-z0-9]+(-[a-z0-9]+)*$'))$after$),
  (4,v_audit,$before$AND a.metadata->>'slug' ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'$before$,$after$AND ((NOT (a.metadata ?| ARRAY['provisioning_scope','project_ref']) AND a.metadata->>'slug' ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$')
         OR (a.metadata@>'{"provisioning_scope":"synthetic_demo","project_ref":"rstazhtzkfftspusooqc"}'::jsonb
             AND a.target_user_id<>a.user_id
             AND a.metadata->>'slug' ~ '^[a-z0-9]+(-[a-z0-9]+)*$'))$after$)
 ) changes(sequence,fn,previous,revised) ORDER BY sequence
 LOOP
  definition:=pg_get_functiondef(patch.fn);
  IF cardinality(string_to_array(definition,patch.previous)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_SLUG_ANCHOR_DRIFT %',patch.sequence; END IF;
  EXECUTE replace(definition,patch.previous,patch.revised);
 END LOOP;

 IF EXISTS (
  SELECT FROM (VALUES (v_create,'81ad53d3f514862c98ee66ec4fabc436'),(v_audit,'134436049f878826f5a7441f78b53257')) expected(fn,digest)
  LEFT JOIN pg_proc p ON p.oid=expected.fn
  WHERE md5(p.prosrc) IS DISTINCT FROM expected.digest
 ) THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_SLUG_RESULT_DRIFT'; END IF;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
