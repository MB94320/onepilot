-- Isolated qualification baseline. Definitions from DEMO migrations 20261129173708 and 20261129135641.
CREATE OR REPLACE FUNCTION p6one_project_capacity_private.staffing_capacity(p_organization_id uuid, p_project_id uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
        founder_demo boolean := coalesce(public.is_platform_superadmin(),false)
          AND (auth.jwt()->>'aal') IS NOT DISTINCT FROM 'aal2'
          AND p_organization_id IS NOT DISTINCT FROM 'd3600000-0000-4000-8002-000000000000'::uuid
          AND p_project_id IS NOT DISTINCT FROM '0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid
          AND p_from IS NOT DISTINCT FROM date '2027-03-01'
          AND p_to IS NOT DISTINCT FROM date '2027-03-05';
BEGIN
 IF p_from IS NULL OR p_to IS NULL OR NOT isfinite(p_from) OR NOT isfinite(p_to)
    OR p_from<DATE '1900-01-01' OR p_to>DATE '9999-12-31' OR p_to<p_from OR p_to-p_from>92 THEN
  RAISE EXCEPTION 'RESOURCE_HORIZON_UNAVAILABLE' USING ERRCODE='22023';
 END IF;
 -- The current hosted rollout is restricted to the authorized synthetic project.
 IF p_organization_id IS DISTINCT FROM 'd3600000-0000-4000-8002-000000000000'::uuid
    OR p_project_id IS DISTINCT FROM '0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid
    OR auth.uid() IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
    OR (public.is_platform_superadmin() IS NOT FALSE AND NOT founder_demo)
    OR (NOT founder_demo AND NOT EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id=p_organization_id AND m.user_id=auth.uid()
        AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
        AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
    ))
    OR NOT EXISTS (
      SELECT 1 FROM public.project_projects p WHERE p.id=p_project_id AND p.organization_id=p_organization_id AND p.archived_at IS NULL
    )
    OR public.p6one_authorize(p_organization_id,'projects','READ','project',p_project_id) IS NOT TRUE
    OR public.p6one_authorize(p_organization_id,'resources','READ') IS NOT TRUE
 THEN RAISE EXCEPTION 'RESOURCE_READ_DENIED' USING ERRCODE='42501'; END IF;

 WITH project_bookings AS MATERIALIZED (
  SELECT a.employee_id,a.staffing_need_id,a.planned_hours,a.start_date,a.end_date
  FROM public.project_staffing_assignments a
  WHERE a.organization_id=p_organization_id AND a.project_id=p_project_id
   AND (NOT founder_demo OR a.employee_id='0196edd0-6c0e-47e2-9cb9-8ff494f9b806'::uuid)
   AND a.assignment_status IN ('planned','confirmed','active')
   AND a.start_date<=p_to AND a.end_date>=p_from
  LIMIT 1001
 ), population AS MATERIALIZED (
  SELECT DISTINCT e.id,e.site_id,coalesce(site.country_code,e.country_code) AS country_code,e.arrival_date,e.departure_date,
    e.is_active AND e.employment_status NOT IN ('inactive','departed','terminated','archived','sorti','inactif') AS eligible
  FROM project_bookings a JOIN public.hr_employees e ON e.organization_id=p_organization_id AND e.id=a.employee_id
  LEFT JOIN public.hr_sites site ON site.id=e.site_id AND site.organization_id=e.organization_id
 ), days AS (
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
 ), availability AS (
  SELECT CASE WHEN count(*)=count(gross) THEN sum(gross) END AS gross,
         CASE WHEN count(*)=count(absence) THEN sum(absence) END AS absence
  FROM net_days
 ), total_booked AS (
  SELECT CASE WHEN count(*) FILTER (WHERE a.planned_hours IS NULL OR a.planned_hours<0
    OR (a.planned_hours>0 AND (a.start_date<p_from OR a.end_date>p_to)))=0 THEN coalesce(sum(a.planned_hours),0) END AS hours
  FROM public.project_staffing_assignments a JOIN population e ON e.id=a.employee_id
  WHERE a.organization_id=p_organization_id AND a.assignment_status IN ('planned','confirmed','active')
   AND a.start_date<=p_to AND a.end_date>=p_from
 ), undercoverage AS (
  SELECT CASE WHEN count(*) FILTER (WHERE n.requested_hours IS NULL OR n.requested_hours<0 OR n.start_date<p_from OR n.end_date>p_to OR linked.partial)>0
   THEN NULL ELSE coalesce(sum(greatest(n.requested_hours-linked.hours,0)),0) END AS hours
  FROM public.project_staffing_needs n
  CROSS JOIN LATERAL (SELECT coalesce(sum(a.planned_hours),0) AS hours,
    coalesce(bool_or(a.planned_hours IS NULL OR a.planned_hours<0 OR a.start_date<p_from OR a.end_date>p_to),false) AS partial
    FROM project_bookings a WHERE a.staffing_need_id=n.id) linked
  WHERE n.organization_id=p_organization_id AND n.project_id=p_project_id
   AND n.staffing_status IN ('draft','open','requested','approved','partially_staffed','staffed','in_progress','planned','active')
   AND n.start_date<=p_to AND n.end_date>=p_from
 )
 SELECT jsonb_build_object(
  'periodStart',p_from,'periodEnd',p_to,
  'contractualHours',v.gross,'absenceHours',v.absence,'netHours',v.gross-v.absence,
  'assignedHours',b.hours,'availableHours',v.gross-v.absence-b.hours,'undercoverageHours',u.hours,
  'status',CASE WHEN (SELECT count(*) FROM project_bookings)>1000 THEN 'unavailable'
     WHEN NOT EXISTS(SELECT FROM population) THEN 'empty'
     WHEN v.gross IS NULL OR v.absence IS NULL OR b.hours IS NULL OR u.hours IS NULL THEN 'partial' ELSE 'complete' END
 ) INTO result FROM availability v,total_booked b,undercoverage u;

 IF result->>'status'='unavailable' THEN
  RAISE EXCEPTION 'RESOURCE_PROJECTION_INCOMPLETE' USING ERRCODE='54000';
 END IF;
 RETURN result;
END $function$;
CREATE FUNCTION public.p6one_project_staffing_capacity(
 p_organization_id uuid,p_project_id uuid,p_from date,p_to date
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT p6one_project_capacity_private.staffing_capacity(p_organization_id,p_project_id,p_from,p_to);
$fn$;
GRANT USAGE ON SCHEMA p6one_project_capacity_private TO authenticated;
REVOKE ALL ON FUNCTION p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date),public.p6one_project_staffing_capacity(uuid,uuid,date,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date),public.p6one_project_staffing_capacity(uuid,uuid,date,date) TO authenticated;
