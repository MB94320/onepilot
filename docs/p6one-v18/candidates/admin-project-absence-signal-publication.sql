-- Local candidate for one immutable, closed-month publication per tenant.
-- The publisher is private and is not callable by any Data API role.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

CREATE TABLE IF NOT EXISTS p6one_project_capacity_private.project_absence_publications (
 organization_id uuid NOT NULL,
 period_month date NOT NULL CHECK (isfinite(period_month) AND extract(day FROM period_month)=1),
 outcomes jsonb NOT NULL CHECK (jsonb_typeof(outcomes)='object'),
 PRIMARY KEY (organization_id,period_month)
);
ALTER TABLE p6one_project_capacity_private.project_absence_publications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE p6one_project_capacity_private.project_absence_publications FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION p6one_project_capacity_private.prevent_absence_publication_rewrite()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $immutable$
BEGIN
 RAISE EXCEPTION 'PROJECT_ABSENCE_PUBLICATION_FROZEN' USING ERRCODE='55000';
END $immutable$;
REVOKE ALL ON FUNCTION p6one_project_capacity_private.prevent_absence_publication_rewrite()
 FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE TRIGGER project_absence_publications_frozen
 BEFORE UPDATE OR DELETE OR TRUNCATE ON p6one_project_capacity_private.project_absence_publications
 FOR EACH STATEMENT EXECUTE FUNCTION p6one_project_capacity_private.prevent_absence_publication_rewrite();

CREATE FUNCTION p6one_project_capacity_private.publish_project_absences(p_tenant uuid,p_month date)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $publish$
DECLARE
 v_current_month date:=date_trunc('month',statement_timestamp() AT TIME ZONE 'UTC')::date;
 v_row_count integer;
BEGIN
 IF p_tenant IS NULL OR p_month IS DISTINCT FROM (v_current_month-interval '1 month')::date
 THEN RAISE EXCEPTION 'RESOURCE_HORIZON_UNAVAILABLE' USING ERRCODE='22023'; END IF;

 -- Serialize the private batch for this tenant and month before reading mutable sources.
 PERFORM pg_advisory_xact_lock(hashtextextended('p6one-project-absences:'||p_tenant::text||':'||p_month::text,0));
 IF EXISTS(SELECT FROM p6one_project_capacity_private.project_absence_publications h
   WHERE h.organization_id=p_tenant AND h.period_month=p_month) THEN RETURN false; END IF;

 INSERT INTO p6one_project_capacity_private.project_absence_publications(organization_id,period_month,outcomes)
 WITH booked AS MATERIALIZED (
  SELECT DISTINCT a.project_id,a.employee_id
  FROM public.project_staffing_assignments a
  JOIN public.project_projects p ON p.organization_id=a.organization_id AND p.id=a.project_id
  WHERE a.organization_id=p_tenant
    AND a.assignment_status IN ('confirmed','active') AND a.planned_hours>0
    AND a.start_date<v_current_month AND a.end_date>=p_month
 ), shared AS (
  SELECT b.employee_id FROM booked b GROUP BY b.employee_id HAVING count(*)>1
 ), overlapping_projects AS (
  SELECT DISTINCT b.project_id FROM booked b JOIN shared s USING(employee_id)
 ), projects AS (
  SELECT DISTINCT b.project_id FROM booked b
 )
 SELECT p_tenant,p_month,coalesce(jsonb_object_agg(p.project_id,CASE WHEN o.project_id IS NOT NULL THEN 'unavailable'
   ELSE p6one_project_capacity_private.project_absence_observation(p_tenant,p.project_id,p_month)->>'status' END),'{}'::jsonb)
 FROM projects p LEFT JOIN overlapping_projects o USING(project_id)
 ON CONFLICT(organization_id,period_month) DO NOTHING;
 GET DIAGNOSTICS v_row_count=ROW_COUNT;
 RETURN v_row_count=1;
END $publish$;
REVOKE ALL ON FUNCTION p6one_project_capacity_private.publish_project_absences(uuid,date)
 FROM PUBLIC,anon,authenticated,service_role;

-- A reviewed SQL operator can publish the synthetic cohort without a new API,
-- login role or scheduler. The explicit roster and publication share a snapshot.
CREATE FUNCTION p6one_project_capacity_private.publish_demo_project_absences(
 p_tenant uuid,p_month date,p_synthetic_employees uuid[]
)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $demo$
DECLARE
 v_current_month date:=date_trunc('month',statement_timestamp() AT TIME ZONE 'UTC')::date;
 v_actual uuid[];
 v_expected uuid[];
BEGIN
 IF current_setting('transaction_isolation') IS DISTINCT FROM 'repeatable read'
 THEN RAISE EXCEPTION 'PROJECT_ABSENCE_PUBLICATION_SNAPSHOT_REQUIRED' USING ERRCODE='25001'; END IF;
 IF p_month IS DISTINCT FROM (v_current_month-interval '1 month')::date
 THEN RAISE EXCEPTION 'RESOURCE_HORIZON_UNAVAILABLE' USING ERRCODE='22023'; END IF;

 IF NOT EXISTS (
   SELECT FROM (VALUES
    ('d3600000-0000-4000-8001-000000000000'::uuid,'asteria-industries'),
    ('d3600000-0000-4000-8002-000000000000'::uuid,'nexa-conseil'),
    ('d3600000-0000-4000-8003-000000000000'::uuid,'orion-freelance')
   ) f(id,slug)
   JOIN public.organizations o ON o.id=f.id AND o.slug=f.slug
   JOIN auth.users u ON u.id=o.owner_user_id
   JOIN public.organization_members m ON m.organization_id=o.id AND m.user_id=u.id
   WHERE o.id=p_tenant AND o.type::text='company'
     AND m.role='owner' AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
     AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
     AND lower(u.email)=f.slug||'.owner@demo360.example.test' AND u.role='authenticated'
     AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
     AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
     AND u.raw_app_meta_data->>'p6one_demo360_bootstrap'='rstazhtzkfftspusooqc/'||o.id::text||'/owner'
 ) THEN RAISE EXCEPTION 'PROJECT_ABSENCE_DEMO_PROVENANCE_REQUIRED' USING ERRCODE='42501'; END IF;

 SELECT array_agg(DISTINCT employee_id ORDER BY employee_id) INTO v_expected FROM unnest(p_synthetic_employees) x(employee_id);
 SELECT array_agg(DISTINCT a.employee_id ORDER BY a.employee_id) INTO v_actual
 FROM public.project_staffing_assignments a
 JOIN public.project_projects p ON p.organization_id=a.organization_id AND p.id=a.project_id
 WHERE a.organization_id=p_tenant AND a.assignment_status IN ('confirmed','active') AND a.planned_hours>0
   AND a.start_date<v_current_month AND a.end_date>=p_month;
 IF v_expected IS NULL OR cardinality(v_expected)<>cardinality(p_synthetic_employees)
    OR array_position(v_expected,NULL) IS NOT NULL OR v_expected IS DISTINCT FROM v_actual
 THEN RAISE EXCEPTION 'PROJECT_ABSENCE_DEMO_ROSTER_MISMATCH' USING ERRCODE='42501'; END IF;

 RETURN p6one_project_capacity_private.publish_project_absences(p_tenant,p_month);
END $demo$;
REVOKE ALL ON FUNCTION p6one_project_capacity_private.publish_demo_project_absences(uuid,date,uuid[])
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_project_capacity_private.project_absence_published(p_tenant uuid,p_project uuid,p_month date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $read$
DECLARE
 v_current_month date:=date_trunc('month',statement_timestamp() AT TIME ZONE 'UTC')::date;
 v_status text;
BEGIN
 IF p_month IS NULL OR NOT isfinite(p_month) OR extract(day FROM p_month)<>1
    OR p_month>=v_current_month OR p_month<(v_current_month-interval '12 months')::date
 THEN RAISE EXCEPTION 'RESOURCE_HORIZON_UNAVAILABLE' USING ERRCODE='22023'; END IF;

 SELECT h.outcomes->>p_project::text INTO v_status
 FROM p6one_project_capacity_private.project_absence_publications h
 WHERE h.organization_id=p_tenant AND h.period_month=p_month;

 RETURN jsonb_build_object('projectId',p_project,'periodMonth',p_month,'status',coalesce(v_status,'unavailable'));
END $read$;
REVOKE ALL ON FUNCTION p6one_project_capacity_private.project_absence_published(uuid,uuid,date)
 FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
