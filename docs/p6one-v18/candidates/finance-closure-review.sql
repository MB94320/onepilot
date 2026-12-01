BEGIN;

-- Local candidate for management review tracking. Financial periods and totals
-- stay in project_financial_periods. The revisions here carry no accounting entry.
CREATE SCHEMA p6one_finance_closure;
REVOKE ALL ON SCHEMA p6one_finance_closure FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA p6one_finance_closure TO authenticated;

CREATE TABLE p6one_finance_closure.revisions (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  period_kind text NOT NULL CHECK (period_kind IN ('month','year')),
  period_start date NOT NULL CHECK (period_start >= DATE '1900-01-01' AND period_start < DATE '2200-01-01'
    AND extract(day FROM period_start)=1 AND (period_kind='month' OR extract(month FROM period_start)=1)),
  revision integer NOT NULL CHECK (revision>0),
  status text NOT NULL CHECK (status IN ('planned','in_review','reviewed')),
  responsible_id uuid,
  due_date date,
  memo text NOT NULL CHECK (char_length(memo)<=2000),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (organization_id,period_kind,period_start,revision),
  CHECK (status='planned' OR (responsible_id IS NOT NULL AND due_date IS NOT NULL)),
  CHECK (status<>'reviewed' OR btrim(memo)<>'')
);
ALTER TABLE p6one_finance_closure.revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_closure.revisions FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_finance_closure.review(
  p_tenant uuid, p_kind text, p_period date, p_action text, p_expected_revision integer,
  p_status text, p_assignment text, p_due_date date, p_memo text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
  v_actor uuid := auth.uid();
  v_current p6one_finance_closure.revisions%ROWTYPE;
  v_responsible uuid;
  v_writable boolean;
  v_history jsonb;
BEGIN
  PERFORM p6one_session_read.require_active(true);
  IF v_actor IS NULL OR p_tenant IS NULL OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','view') IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_REVIEW_DENIED' USING ERRCODE='42501';
  END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('month','year') OR p_period IS NULL
    OR p_period < DATE '1900-01-01' OR p_period >= DATE '2200-01-01'
    OR extract(day FROM p_period)<>1 OR (p_kind='year' AND extract(month FROM p_period)<>1)
    OR p_action IS NULL OR p_action NOT IN ('get','save') THEN
    RAISE EXCEPTION 'FINANCE_CLOSURE_REVIEW_INVALID' USING ERRCODE='22023';
  END IF;

  IF p_action='save' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(
      concat('finance-closure-review:',p_tenant,':',p_kind,':',p_period),0));
  END IF;
  SELECT r.* INTO v_current FROM p6one_finance_closure.revisions AS r
    WHERE r.organization_id=p_tenant AND r.period_kind=p_kind AND r.period_start=p_period
    ORDER BY r.revision DESC LIMIT 1;
  v_writable := public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE AND
    p6one_finance_period.scope_allowed(p_tenant,'finance.margins',
      CASE WHEN v_current.revision IS NULL THEN 'create' ELSE 'edit' END) IS TRUE;

  IF p_action='save' THEN
    IF NOT v_writable THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_REVIEW_DENIED' USING ERRCODE='42501';
    END IF;
    IF p_expected_revision IS NULL OR p_expected_revision<0
      OR p_status IS NULL OR p_status NOT IN ('planned','in_review','reviewed')
      OR p_assignment IS NULL OR p_assignment NOT IN ('keep','self','release')
      OR p_memo IS NULL OR char_length(p_memo)>2000
      OR (p_due_date IS NOT NULL AND (p_due_date < DATE '1900-01-01' OR p_due_date >= DATE '2200-01-01')) THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_REVIEW_INVALID' USING ERRCODE='22023';
    END IF;

    IF p_assignment='self' AND v_current.responsible_id IS NOT NULL
      AND v_current.responsible_id<>v_actor THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_ALREADY_ASSIGNED' USING ERRCODE='PT409';
    END IF;
    IF p_assignment='release' AND v_current.responsible_id IS DISTINCT FROM v_actor THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_REVIEW_DENIED' USING ERRCODE='42501';
    END IF;
    v_responsible := CASE p_assignment WHEN 'self' THEN v_actor WHEN 'keep' THEN v_current.responsible_id ELSE NULL END;
    IF p_expected_revision<>coalesce(v_current.revision,0) THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_REVIEW_CONFLICT' USING ERRCODE='PT409';
    END IF;
    IF p_status<>'planned' AND (v_responsible IS NULL OR p_due_date IS NULL)
      OR p_status='reviewed' AND (btrim(p_memo)='' OR v_current.status IS NULL OR v_current.status='planned')
      OR v_current.status='reviewed' AND
         (p_status='planned'
           OR (p_status='in_review' AND btrim(p_memo) IN ('',v_current.memo))
           OR (p_status='reviewed' AND
               (v_current.responsible_id,v_current.due_date,v_current.memo)
                 IS DISTINCT FROM (v_responsible,p_due_date,btrim(p_memo)))) THEN
      RAISE EXCEPTION 'FINANCE_CLOSURE_REVIEW_INVALID' USING ERRCODE='22023';
    END IF;

    IF (v_current.status,v_current.responsible_id,v_current.due_date,v_current.memo)
      IS DISTINCT FROM (p_status,v_responsible,p_due_date,btrim(p_memo)) THEN
      INSERT INTO p6one_finance_closure.revisions (organization_id,period_kind,period_start,revision,
          status,responsible_id,due_date,memo,created_by)
        VALUES (p_tenant,p_kind,p_period,coalesce(v_current.revision,0)+1,
          p_status,v_responsible,p_due_date,btrim(p_memo),v_actor)
        RETURNING * INTO v_current;
    END IF;
    v_writable := p6one_finance_period.scope_allowed(p_tenant,'finance.margins','edit') IS TRUE;
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object('revision',r.revision,'status',r.status,
    'updatedAt',r.created_at,'updatedBySelf',r.created_by=v_actor) ORDER BY r.revision DESC),'[]'::jsonb)
    INTO v_history FROM (
      SELECT h.revision,h.status,h.created_at,h.created_by FROM p6one_finance_closure.revisions AS h
      WHERE h.organization_id=p_tenant AND h.period_kind=p_kind AND h.period_start=p_period
      ORDER BY h.revision DESC LIMIT 12
    ) AS r;
  RETURN jsonb_build_object('canWrite',v_writable,'history',v_history,'review',
    CASE WHEN v_current.revision IS NOT NULL THEN jsonb_build_object(
      'revision',v_current.revision,'status',v_current.status,
      'assignment',CASE WHEN v_current.responsible_id IS NULL THEN 'none'
        WHEN v_current.responsible_id=v_actor THEN 'self' ELSE 'other' END,
      'dueDate',v_current.due_date,'memo',v_current.memo)
    ELSE NULL END);
END
$body$;

REVOKE ALL ON FUNCTION p6one_finance_closure.review(uuid,text,date,text,integer,text,text,date,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_closure.review(uuid,text,date,text,integer,text,text,date,text)
  TO authenticated;

CREATE FUNCTION public.p6one_finance_closure_review(
  p_tenant uuid, p_kind text, p_period date, p_action text, p_expected_revision integer DEFAULT NULL,
  p_status text DEFAULT NULL, p_assignment text DEFAULT NULL, p_due_date date DEFAULT NULL, p_memo text DEFAULT NULL
) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
  SELECT p6one_finance_closure.review(p_tenant,p_kind,p_period,p_action,p_expected_revision,
    p_status,p_assignment,p_due_date,p_memo);
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_closure_review(uuid,text,date,text,integer,text,text,date,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_closure_review(uuid,text,date,text,integer,text,text,date,text)
  TO authenticated;
COMMIT;
