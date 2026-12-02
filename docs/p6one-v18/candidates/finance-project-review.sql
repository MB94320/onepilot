-- V4.1 local candidate. Apply only after review together with demo_recipe_grant_state.
-- This records the management review of one canonical project month.
BEGIN;
SET LOCAL search_path=pg_catalog;

DO $contract$
BEGIN
 IF to_regprocedure('p6one_finance_period.demo_recipe_grant_state(uuid)') IS NULL
 OR to_regprocedure('p6one_finance_closure.review(uuid,text,date,text,integer,text,text,date,text)') IS NULL
 OR to_regprocedure('public.p6one_finance_closure_review(uuid,text,date,text,integer,text,text,date,text)') IS NULL
 OR NOT has_function_privilege('authenticated',
   'p6one_finance_closure.review(uuid,text,date,text,integer,text,text,date,text)','EXECUTE') THEN
   RAISE EXCEPTION 'FINANCE_PROJECT_REVIEW_PREREQUISITE_MISSING' USING ERRCODE='55000';
 END IF;
END
$contract$;

CREATE TABLE p6one_finance_closure.project_revisions (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  project_id uuid NOT NULL REFERENCES public.project_projects(id),
  period_start date NOT NULL CHECK (period_start >= DATE '1900-01-01' AND period_start < DATE '2200-01-01'
    AND extract(day FROM period_start)=1),
  revision integer NOT NULL CHECK (revision>0),
  status text NOT NULL CHECK (status IN ('planned','in_review','reviewed')),
  responsible_id uuid,
  due_date date,
  memo text NOT NULL CHECK (char_length(memo)<=2000),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (organization_id,project_id,period_start,revision),
  CHECK (status='planned' OR (responsible_id IS NOT NULL AND due_date IS NOT NULL)),
  CHECK (status<>'reviewed' OR btrim(memo)<>'')
);
ALTER TABLE p6one_finance_closure.project_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_closure.project_revisions FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_finance_closure.project_review(
  p_tenant uuid, p_project uuid, p_period date, p_action text, p_expected_revision integer,
  p_status text, p_assignment text, p_due_date date, p_memo text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_actor uuid := auth.uid();
 v_recipe_state text;
 v_current p6one_finance_closure.project_revisions%ROWTYPE;
 v_source uuid;
 v_responsible uuid;
 v_writable boolean;
 v_history jsonb;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 v_recipe_state:=p6one_finance_period.demo_recipe_grant_state(p_tenant);
 IF v_actor IS NULL OR p_tenant IS NULL OR p_project IS NULL
   OR public.is_organization_member(p_tenant) IS NOT TRUE
   OR public.is_platform_superadmin() IS NOT FALSE
   OR v_recipe_state IS NULL OR v_recipe_state NOT IN ('none','active')
   OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'finance','READ','project',p_project) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'projects','READ') IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS NOT TRUE
   OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','view') IS NOT TRUE THEN
   RAISE EXCEPTION 'FINANCE_PROJECT_REVIEW_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_period IS NULL OR p_period < DATE '1900-01-01' OR p_period >= DATE '2200-01-01'
   OR extract(day FROM p_period)<>1 OR p_action IS NULL OR p_action NOT IN ('get','save') THEN
   RAISE EXCEPTION 'FINANCE_PROJECT_REVIEW_INVALID' USING ERRCODE='22023';
 END IF;

 IF p_action='save' THEN
   PERFORM pg_advisory_xact_lock(hashtextextended(
     concat('finance-project-review:',p_tenant,':',p_project,':',p_period),0));
   PERFORM FROM public.project_projects p
    WHERE p.id=p_project AND p.organization_id=p_tenant AND p.archived_at IS NULL FOR SHARE;
 ELSE
   PERFORM FROM public.project_projects p
    WHERE p.id=p_project AND p.organization_id=p_tenant AND p.archived_at IS NULL;
 END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_PROJECT_REVIEW_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='save' THEN
   SELECT s.id INTO v_source FROM public.project_financial_periods s
    WHERE s.organization_id=p_tenant AND s.project_id=p_project AND s.period_start=p_period
    AND s.period_end=(p_period+interval '1 month'-interval '1 day')::date AND s.archived_at IS NULL FOR SHARE;
 ELSE
   SELECT s.id INTO v_source FROM public.project_financial_periods s
    WHERE s.organization_id=p_tenant AND s.project_id=p_project AND s.period_start=p_period
    AND s.period_end=(p_period+interval '1 month'-interval '1 day')::date AND s.archived_at IS NULL;
 END IF;
 SELECT r.* INTO v_current FROM p6one_finance_closure.project_revisions r
  WHERE r.organization_id=p_tenant AND r.project_id=p_project AND r.period_start=p_period
  ORDER BY r.revision DESC LIMIT 1;
 v_writable := v_source IS NOT NULL AND public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE
   AND public.p6one_authorize(p_tenant,'finance','WRITE','project',p_project) IS TRUE
   AND p6one_finance_period.scope_allowed(p_tenant,'finance.margins',
     CASE WHEN v_current.revision IS NULL THEN 'create' ELSE 'edit' END) IS TRUE;

 IF p_action='save' THEN
   IF NOT v_writable THEN
     RAISE EXCEPTION 'FINANCE_PROJECT_REVIEW_DENIED' USING ERRCODE='42501';
   END IF;
   IF p_expected_revision IS NULL OR p_expected_revision<0
      OR p_status IS NULL OR p_status NOT IN ('planned','in_review','reviewed')
      OR p_assignment IS NULL OR p_assignment NOT IN ('keep','self','release')
      OR p_memo IS NULL OR char_length(p_memo)>2000
      OR (p_due_date IS NOT NULL AND (p_due_date < DATE '1900-01-01' OR p_due_date >= DATE '2200-01-01')) THEN
     RAISE EXCEPTION 'FINANCE_PROJECT_REVIEW_INVALID' USING ERRCODE='22023';
   END IF;
   IF p_expected_revision<>coalesce(v_current.revision,0) THEN
     RAISE EXCEPTION 'FINANCE_PROJECT_REVIEW_CONFLICT' USING ERRCODE='PT409';
   END IF;
   IF p_assignment='self' AND v_current.responsible_id IS NOT NULL AND v_current.responsible_id<>v_actor THEN
     RAISE EXCEPTION 'FINANCE_PROJECT_REVIEW_ALREADY_ASSIGNED' USING ERRCODE='PT409';
   END IF;
   IF p_assignment='release' AND v_current.responsible_id IS DISTINCT FROM v_actor THEN
     RAISE EXCEPTION 'FINANCE_PROJECT_REVIEW_DENIED' USING ERRCODE='42501';
   END IF;
   v_responsible:=CASE p_assignment WHEN 'self' THEN v_actor WHEN 'keep' THEN v_current.responsible_id ELSE NULL END;
   IF p_status<>'planned' AND (v_responsible IS NULL OR p_due_date IS NULL)
      OR p_status='reviewed' AND (btrim(p_memo)='' OR v_current.status IS NULL OR v_current.status='planned')
      OR v_current.status='reviewed' AND (p_status='planned'
        OR (p_status='in_review' AND btrim(p_memo) IN ('',v_current.memo))
        OR (p_status='reviewed' AND (v_current.responsible_id,v_current.due_date,v_current.memo)
                              IS DISTINCT FROM (v_responsible,p_due_date,btrim(p_memo)))) THEN
     RAISE EXCEPTION 'FINANCE_PROJECT_REVIEW_INVALID' USING ERRCODE='22023';
   END IF;

   IF (v_current.status,v_current.responsible_id,v_current.due_date,v_current.memo)
      IS DISTINCT FROM (p_status,v_responsible,p_due_date,btrim(p_memo)) THEN
     INSERT INTO p6one_finance_closure.project_revisions
       (organization_id,project_id,period_start,revision,status,responsible_id,due_date,memo,created_by)
     VALUES (p_tenant,p_project,p_period,coalesce(v_current.revision,0)+1,
       p_status,v_responsible,p_due_date,btrim(p_memo),v_actor)
     RETURNING * INTO v_current;
     INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
       VALUES (v_actor,p_tenant,'finance.project_review.save','project',p_project,'success',
         jsonb_build_object('period',p_period,'revision',v_current.revision,'status',v_current.status,'sourcePeriodId',v_source));
   END IF;
   v_writable:=p6one_finance_period.scope_allowed(p_tenant,'finance.margins','edit') IS TRUE;
 END IF;

 SELECT coalesce(jsonb_agg(jsonb_build_object('revision',h.revision,'status',h.status,
   'updatedAt',h.created_at,'updatedBySelf',h.created_by=v_actor) ORDER BY h.revision DESC),'[]'::jsonb)
 INTO v_history FROM (
   SELECT r.revision,r.status,r.created_at,r.created_by FROM p6one_finance_closure.project_revisions r
   WHERE r.organization_id=p_tenant AND r.project_id=p_project AND r.period_start=p_period
   ORDER BY r.revision DESC LIMIT 12
 ) h;
 RETURN jsonb_build_object('sourceReady',v_source IS NOT NULL,'canWrite',v_writable,'history',v_history,'review',
    CASE WHEN v_current.revision IS NOT NULL THEN jsonb_build_object(
      'revision',v_current.revision,'status',v_current.status,
      'assignment',CASE WHEN v_current.responsible_id IS NULL THEN 'none'
        WHEN v_current.responsible_id=v_actor THEN 'self' ELSE 'other' END,
      'dueDate',v_current.due_date,'memo',v_current.memo)
    ELSE NULL END);
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.project_review(uuid,uuid,date,text,integer,text,text,date,text)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_closure.project_review(uuid,uuid,date,text,integer,text,text,date,text) TO authenticated;

CREATE FUNCTION public.p6one_finance_project_review(
  p_tenant uuid, p_project uuid, p_period date, p_action text, p_expected_revision integer DEFAULT NULL,
  p_status text DEFAULT NULL, p_assignment text DEFAULT NULL, p_due_date date DEFAULT NULL, p_memo text DEFAULT NULL
) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
  SELECT p6one_finance_closure.project_review(p_tenant,p_project,p_period,p_action,p_expected_revision,
    p_status,p_assignment,p_due_date,p_memo);
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_project_review(uuid,uuid,date,text,integer,text,text,date,text)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_project_review(uuid,uuid,date,text,integer,text,text,date,text) TO authenticated;

-- Keep the existing organisation review and API signature for ordinary actors.
-- Its original private body becomes reachable only through the guarded entry.
CREATE FUNCTION p6one_finance_closure.organization_review(
  p_tenant uuid, p_kind text, p_period date, p_action text, p_expected_revision integer,
  p_status text, p_assignment text, p_due_date date, p_memo text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $body$
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p6one_finance_period.demo_recipe_grant_state(p_tenant) IS DISTINCT FROM 'none' THEN
   RAISE EXCEPTION 'FINANCE_ORGANIZATION_REVIEW_RECIPE_DENIED' USING ERRCODE='42501';
 END IF;
 RETURN p6one_finance_closure.review(p_tenant,p_kind,p_period,p_action,p_expected_revision,
   p_status,p_assignment,p_due_date,p_memo);
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.organization_review(uuid,text,date,text,integer,text,text,date,text)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_closure.organization_review(uuid,text,date,text,integer,text,text,date,text) TO authenticated;
REVOKE EXECUTE ON FUNCTION p6one_finance_closure.review(uuid,text,date,text,integer,text,text,date,text) FROM authenticated;
DO $contract$
BEGIN
 IF EXISTS (SELECT FROM unnest(ARRAY['anon','authenticated','service_role']) role(name)
   WHERE has_function_privilege(role.name,
     'p6one_finance_closure.review(uuid,text,date,text,integer,text,text,date,text)','EXECUTE')) THEN
   RAISE EXCEPTION 'FINANCE_ORGANIZATION_REVIEW_DIRECT_EXECUTE_REMAINS' USING ERRCODE='55000';
 END IF;
END
$contract$;

CREATE OR REPLACE FUNCTION public.p6one_finance_closure_review(
  p_tenant uuid, p_kind text, p_period date, p_action text, p_expected_revision integer DEFAULT NULL,
  p_status text DEFAULT NULL, p_assignment text DEFAULT NULL, p_due_date date DEFAULT NULL, p_memo text DEFAULT NULL
) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
  SELECT p6one_finance_closure.organization_review(p_tenant,p_kind,p_period,p_action,p_expected_revision,
    p_status,p_assignment,p_due_date,p_memo);
$body$;
COMMIT;
