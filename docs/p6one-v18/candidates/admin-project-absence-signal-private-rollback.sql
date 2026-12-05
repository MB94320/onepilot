BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION p6one_project_capacity_private.project_absence_signal(uuid,uuid,date);
DROP FUNCTION p6one_project_capacity_private.project_absence_observation(uuid,uuid,date);
DO $patch$
DECLARE v_definition text:=pg_get_functiondef('p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date)'::regprocedure);
 v_before text:=$before$ ), net_days AS (
  SELECT d.gross,d.absence
  FROM p6one_project_capacity_private.project_capacity_days(
    p_organization_id,ARRAY(SELECT p.id FROM population p),p_from,p_to
  ) d
$before$;
 v_after text:=$after$ ), days AS (
  SELECT e.*,p_from + seq AS day,
   (ARRAY['sunday','monday','tuesday','wednesday','thursday','friday','saturday'])[1+extract(dow FROM p_from+seq)::int] AS weekday
  FROM population e CROSS JOIN generate_series(0,p_to-p_from) seq
 ), nominal AS (
  SELECT d.*,
   CASE WHEN d.day<d.arrival_date OR d.day>d.departure_date THEN 0
        WHEN d.eligible IS NOT TRUE OR cal.ties IS DISTINCT FROM 1 OR x.count>1 THEN NULL
        WHEN split.hours IS NULL THEN NULL
        WHEN x.count=0 THEN split.hours
        WHEN x.nonworking THEN 0
        WHEN coalesce(x.hours,split.hours) BETWEEN 0 AND 24 THEN coalesce(x.hours,split.hours) END AS gross,
   split.hours AS standard_hours, split.morning,split.afternoon
  FROM days d
  LEFT JOIN LATERAL (
   SELECT c.work_schedule_id, c.weekly_pattern,c.weekly_work_pattern,c.preference_count
   FROM (
    SELECT source.*,count(*) OVER(PARTITION BY source.is_primary IS TRUE) AS preference_count
    FROM public.hr_employee_contracts source
    WHERE source.organization_id=p_organization_id AND source.employee_id=d.id
      AND source.status IN ('active','signed','current','confirmed')
      AND source.start_date<=d.day AND (source.end_date IS NULL OR source.end_date>=d.day)
   ) c
   ORDER BY c.is_primary IS TRUE DESC LIMIT 1
  ) chosen ON true
  LEFT JOIN LATERAL (
   SELECT x.id,x.ties FROM (
    SELECT c.id,count(*) OVER(PARTITION BY priority,c.is_default,c.created_at) AS ties,
      priority,c.is_default,c.created_at
    FROM public.hr_holiday_calendars c
    CROSS JOIN LATERAL (SELECT CASE WHEN c.site_id=d.site_id THEN 1
     WHEN c.site_id IS NULL AND upper(c.country_code)=upper(d.country_code) THEN 2
     WHEN c.is_default THEN 3 ELSE 4 END AS priority) p
    WHERE c.organization_id=p_organization_id AND c.is_active AND p.priority<4
   ) x ORDER BY x.priority,x.is_default DESC,x.created_at ASC NULLS LAST LIMIT 1
  ) cal ON true
  LEFT JOIN LATERAL (
   SELECT count(*) AS count,bool_or(NOT h.is_working_day) AS nonworking,max(h.hours_override) AS hours
   FROM public.hr_holidays h WHERE h.organization_id=p_organization_id AND h.calendar_id=cal.id AND h.holiday_date=d.day
  ) x ON true
  LEFT JOIN public.hr_work_schedules schedule ON schedule.organization_id=p_organization_id AND schedule.id=chosen.work_schedule_id
  CROSS JOIN LATERAL (SELECT CASE WHEN jsonb_typeof(chosen.weekly_work_pattern->'days')='object' THEN chosen.weekly_work_pattern->'days'
    WHEN jsonb_typeof(chosen.weekly_pattern->'days')='object' THEN chosen.weekly_pattern->'days' END AS pattern) pat
  CROSS JOIN LATERAL (
   SELECT CASE WHEN pat.pattern->d.weekday->>'morningHours' ~ '^[0-9]{1,2}([.][0-9]{1,6})?$'
     THEN (pat.pattern->d.weekday->>'morningHours')::numeric END AS morning,
    CASE WHEN pat.pattern->d.weekday->>'afternoonHours' ~ '^[0-9]{1,2}([.][0-9]{1,6})?$'
     THEN (pat.pattern->d.weekday->>'afternoonHours')::numeric END AS afternoon
  ) halves
  CROSS JOIN LATERAL (SELECT (to_jsonb(schedule)->>(d.weekday||'_hours'))::numeric AS hours) daily
  CROSS JOIN LATERAL (
   SELECT CASE WHEN chosen.preference_count<>1 OR chosen.preference_count IS NULL THEN NULL
     WHEN pat.pattern IS NULL AND daily.hours BETWEEN 0 AND 24 THEN daily.hours
     WHEN pat.pattern ?& ARRAY['monday','tuesday','wednesday','thursday','friday','saturday','sunday']
       AND halves.morning+halves.afternoon BETWEEN 0 AND 24 THEN halves.morning+halves.afternoon END AS hours,
    halves.morning,halves.afternoon
  ) split
 ), net_days AS (
  SELECT n.gross,
   CASE WHEN n.gross IS NULL OR n.gross NOT BETWEEN 0 AND 24 OR a.unknown THEN NULL
        WHEN n.gross=0 THEN 0
        WHEN a.am AND a.pm THEN n.gross
        WHEN a.am OR a.pm THEN CASE WHEN n.gross=n.standard_hours THEN CASE WHEN a.am THEN n.morning ELSE n.afternoon END END
        ELSE 0 END AS absence
  FROM nominal n CROSS JOIN LATERAL (
   SELECT coalesce(bool_or(n.day<>r.start_date OR r.start_period NOT IN ('afternoon','pm')),false) AS am,
     coalesce(bool_or(n.day<>r.end_date OR r.end_period NOT IN ('morning','am')),false) AS pm,
     coalesce(bool_or(t.reduces_capacity IS NULL OR (r.status='manager_approved' AND t.hr_review_is_blocking IS NULL)),false) AS unknown
   FROM public.hr_absence_requests r
   JOIN public.hr_absence_types t ON t.id=r.absence_type_id AND t.organization_id=r.organization_id
   WHERE r.organization_id=p_organization_id AND r.employee_id=n.id AND n.day BETWEEN r.start_date AND r.end_date
     AND t.reduces_capacity IS DISTINCT FROM false
     AND (r.status IN ('approved','validated','hr_approved') OR (r.status='manager_approved' AND t.hr_review_is_blocking IS DISTINCT FROM true))
  ) a
$after$;
BEGIN
 IF cardinality(string_to_array(v_definition,v_before)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'PROJECT_ABSENCE_CAPACITY_BASELINE_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_before,v_after);
END $patch$;
DROP FUNCTION p6one_project_capacity_private.project_capacity_days(uuid,uuid[],date,date);
COMMIT;
