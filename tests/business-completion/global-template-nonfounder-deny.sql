-- Existing Admin fixture only. No Founder creation/activation or privilege change.
BEGIN;
CREATE TEMP TABLE qa_templates_before ON COMMIT DROP AS SELECT md5(string_agg(to_jsonb(t)::text,'' ORDER BY id)) value FROM p6one_delivery.gate_templates t;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"bbd4e1cb-208d-430e-ab55-d4f278da415c","role":"authenticated","aal":"aal2"}',true);
DO $test$
BEGIN
 IF public.is_platform_superadmin() THEN RAISE EXCEPTION 'FIXTURE_IS_UNEXPECTEDLY_FOUNDER';END IF;
 BEGIN
  PERFORM public.p6_business_command('a5700000-0000-4000-8000-000000000001','PUBLISH_GATE_TEMPLATE',gen_random_uuid(),NULL,'{"kind":"AVV","title":"QA denied publication — must never persist","criteria":[],"go":80,"conditional":60,"allowWaiver":false}'::jsonb,'QA structure : Admin non Founder refusé');
  RAISE EXCEPTION 'NONFOUNDER_PUBLISH_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'ROLE_DENIED' THEN RAISE;END IF;
 END;
 RAISE NOTICE 'PASS: existing Admin denied by installed Founder publication guard; templates unchanged';
END $test$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT value FROM qa_templates_before) IS DISTINCT FROM (SELECT md5(string_agg(to_jsonb(t)::text,'' ORDER BY id)) FROM p6one_delivery.gate_templates t) THEN RAISE EXCEPTION 'TEMPLATE_CHANGED_ON_DENY';END IF;
END $$;
ROLLBACK;
