-- DEMO NEXA: open only the three reference commands needed for the synthetic ADM-08/14 recipe.
-- Use a new QA-ADM08- site. Its calendar is always site-specific and can never be the default.
BEGIN;
SET LOCAL search_path=pg_catalog,public;
SET LOCAL lock_timeout='3s';
DO $hr_demo_architecture$
DECLARE
 v_refs constant text[]:=ARRAY['hr_sites','hr_holiday_calendars','hr_absence_types'];
 v_tenant constant text:='d3600000-0000-4000-8002-000000000000';
 v_receipt_scope constant text:=$scope$
 organization_id='d3600000-0000-4000-8002-000000000000'::uuid
 AND auth.uid() IS NOT NULL
 AND auth.jwt()->>'iss'='https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
 AND auth.jwt()->>'aal'='aal2'
 AND public.is_platform_superadmin()
 $scope$;
 v_catalogue_policy record;
 v_table text;
 v_insert_guard text;
BEGIN
 FOR v_catalogue_policy IN SELECT * FROM (VALUES
  ('rh_catalogue_read','SELECT','READ'),
  ('rh_catalogue_insert','INSERT','WRITE')
 ) AS expected(name,command,permission) LOOP
  IF NOT EXISTS(SELECT FROM pg_policies
    WHERE schemaname='public' AND tablename='hr_functions' AND policyname=v_catalogue_policy.name
     AND cmd=v_catalogue_policy.command AND roles=ARRAY['authenticated']::name[]
     AND coalesce(qual,with_check)=format('((organization_id = %L::uuid) AND p6one_authorize(organization_id, %L::text, %L::text))',
      v_tenant,'resources',v_catalogue_policy.permission))
  THEN RAISE EXCEPTION 'RH_DEMO_ARCHITECTURE_CATALOGUE_BASELINE_DRIFT'; END IF;
 END LOOP;
 FOREACH v_table IN ARRAY v_refs LOOP
  IF NOT EXISTS(SELECT FROM pg_class WHERE oid=to_regclass('public.'||v_table) AND relrowsecurity)
   OR EXISTS(SELECT FROM pg_policies WHERE schemaname='public' AND tablename=v_table)
   OR NOT has_table_privilege('authenticated','public.'||v_table,'SELECT')
   OR NOT has_table_privilege('authenticated','public.'||v_table,'INSERT')
  THEN RAISE EXCEPTION 'RH_DEMO_ARCHITECTURE_REFERENCE_BASELINE_DRIFT: %',v_table; END IF;
  v_insert_guard:=CASE v_table
   WHEN 'hr_sites' THEN $sites$is_head_office IS FALSE$sites$
   WHEN 'hr_holiday_calendars' THEN $calendars$is_default IS FALSE AND site_id IS NOT NULL
    AND EXISTS (SELECT FROM public.hr_sites site WHERE site.id=hr_holiday_calendars.site_id
      AND site.organization_id=hr_holiday_calendars.organization_id
      AND site.code=hr_holiday_calendars.code
      AND upper(site.country_code)=upper(hr_holiday_calendars.country_code)
      AND site.is_head_office IS FALSE AND site.is_active IS TRUE)$calendars$
   ELSE 'true'
  END;
  EXECUTE format('CREATE POLICY rh_demo_architecture_read ON public.%I FOR SELECT TO authenticated
    USING ((%s) AND public.p6one_authorize(organization_id,''resources'',''READ''))',
    v_table,v_receipt_scope);
  EXECUTE format('CREATE POLICY rh_demo_architecture_insert ON public.%I FOR INSERT TO authenticated
    WITH CHECK ((%s) AND public.p6one_authorize(organization_id,''resources'',''READ'')
    AND public.p6one_authorize(organization_id,''resources'',''WRITE'')
    AND code ~ ''^QA-ADM08-[A-Z0-9][A-Z0-9-]{0,40}$'' AND (%s))',
    v_table,v_receipt_scope,v_insert_guard);
 END LOOP;
END
$hr_demo_architecture$;
COMMIT;
