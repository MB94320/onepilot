-- Withdraw the recipe permissions and keep every reference and historical calculation.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $hr_demo_architecture$
DECLARE v_table text;
BEGIN
 FOREACH v_table IN ARRAY ARRAY['hr_sites','hr_holiday_calendars','hr_absence_types'] LOOP
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename=v_table
      AND roles=ARRAY['authenticated']::name[]
      AND ((policyname='rh_demo_architecture_read' AND cmd='SELECT')
       OR (policyname='rh_demo_architecture_insert' AND cmd='INSERT')))<>2
  THEN RAISE EXCEPTION 'RH_DEMO_ARCHITECTURE_REFERENCE_ROLLBACK_DRIFT: %',v_table; END IF;
  EXECUTE format('DROP POLICY rh_demo_architecture_insert ON public.%I',v_table);
  EXECUTE format('DROP POLICY rh_demo_architecture_read ON public.%I',v_table);
 END LOOP;
END
$hr_demo_architecture$;
COMMIT;
