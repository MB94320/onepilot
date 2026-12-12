BEGIN;
SET LOCAL p6one.rh_demo_ref='rstazhtzkfftspusooqc';
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
SET LOCAL search_path=pg_catalog;

DO $target$
DECLARE
 expected_project constant text:='rstazhtzkfftspusooqc';
 expected_issuer constant text:='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
 expected_extended_source constant text:='6953d7815f2aefe54e8794647275e433';
BEGIN
 IF current_setting('server_version_num') IS DISTINCT FROM '170012'
    OR position('aarch64' in version())=0
    OR current_database() IS DISTINCT FROM 'postgres'
    OR current_setting('p6one.rh_demo_ref',true) IS DISTINCT FROM expected_project
 THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_DEMO_TARGET_MISMATCH'; END IF;

 IF NOT EXISTS (
   SELECT FROM pg_proc p
   WHERE p.oid=to_regprocedure('public.create_hr_employee_with_contract(jsonb,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text)')
     AND p.prokind='f' AND p.pronargs=52
     AND position(expected_issuer in p.prosrc)>0
     AND md5(btrim(replace(p.prosrc,chr(13),'')))=expected_extended_source
 ) OR EXISTS (
  SELECT FROM (VALUES
   ('d3600000-0000-4000-8001-000000000000'::uuid,'asteria-industries'),
   ('d3600000-0000-4000-8002-000000000000'::uuid,'nexa-conseil'),
   ('d3600000-0000-4000-8003-000000000000'::uuid,'orion-freelance')
  ) expected(id,slug)
  LEFT JOIN public.organizations o ON (o.id,o.slug)=(expected.id,expected.slug)
  WHERE o.id IS NULL
 ) THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_DEMO_ANCHOR_MISMATCH'; END IF;
END
$target$;

-- The candidate scripts independently compare this setting with current_database().
-- The connector must also explicitly select the independently observed project ref.
SET LOCAL p6one.rh_apply_target='postgres';

DO $receipt_guard$
BEGIN
 IF to_regclass('p6one_hr_time_delegation.origin') IS NULL OR NOT EXISTS (
   SELECT FROM pg_trigger t WHERE t.tgrelid='public.hr_time_activity_entries'::regclass
    AND t.tgname='p6one_hr_delegated_time_guard' AND t.tgenabled IN ('O','A')
    AND t.tgfoid=to_regprocedure('p6one_hr_time_delegation.guard()')
 )
 THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_PROTECTION_MISSING'; END IF;
END
$receipt_guard$;

-- Disable ingress only. Keep the provenance relation, FK, and transition guard.
REVOKE EXECUTE ON FUNCTION public.p6one_hr_delegated_time_preflight(uuid,uuid,uuid,date)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_create_delegated_time_draft(uuid,uuid,uuid,date,uuid,jsonb,text)
 FROM PUBLIC,anon,authenticated,service_role;

DO $disabled$
BEGIN
 IF EXISTS (
   SELECT FROM (VALUES ('anon'),('authenticated'),('service_role')) principal(name)
   CROSS JOIN (VALUES
     ('public.p6one_hr_delegated_time_preflight(uuid,uuid,uuid,date)'),
     ('public.p6one_hr_create_delegated_time_draft(uuid,uuid,uuid,date,uuid,jsonb,text)')
   ) fn(signature) WHERE has_function_privilege(principal.name,fn.signature,'EXECUTE')
 ) THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_ENDPOINT_STILL_GRANTED'; END IF;
END
$disabled$;

DO $receipt_guard$
BEGIN
 IF to_regclass('p6one_hr_time_delegation.origin') IS NULL OR NOT EXISTS (
   SELECT FROM pg_trigger t WHERE t.tgrelid='public.hr_time_activity_entries'::regclass
    AND t.tgname='p6one_hr_delegated_time_guard' AND t.tgenabled IN ('O','A')
    AND t.tgfoid=to_regprocedure('p6one_hr_time_delegation.guard()')
 )
 THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_PROTECTION_MISSING'; END IF;
END
$receipt_guard$;

NOTIFY pgrst,'reload schema';

COMMIT;
