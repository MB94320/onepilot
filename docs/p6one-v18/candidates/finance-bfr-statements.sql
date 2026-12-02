BEGIN;

-- Local candidate for imported management BFR statements. Records carry declared
-- balances and provenance; posting, approval and consolidation remain separate.
CREATE SCHEMA p6one_finance_bfr;
REVOKE ALL ON SCHEMA p6one_finance_bfr FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA p6one_finance_bfr TO authenticated;

CREATE TABLE p6one_finance_bfr.revisions (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  reporting_date date NOT NULL CHECK (reporting_date >= DATE '1900-01-01' AND reporting_date < DATE '2200-01-01'),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  revision integer NOT NULL CHECK (revision > 0),
  snapshot jsonb NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (organization_id,reporting_date,currency,revision)
);
ALTER TABLE p6one_finance_bfr.revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_bfr.revisions FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_finance_bfr.valid_text(p_value jsonb,p_max integer)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $body$
  SELECT jsonb_typeof(p_value)='string'
    AND char_length(p_value #>> '{}') BETWEEN 1 AND p_max
    AND btrim(p_value #>> '{}')=p_value #>> '{}'
    AND (p_value #>> '{}') !~ '[[:cntrl:]]';
$body$;
REVOKE ALL ON FUNCTION p6one_finance_bfr.valid_text(jsonb,integer) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_finance_bfr.valid_amount(p_value jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $body$
  SELECT CASE WHEN jsonb_typeof(p_value)='number' THEN
    (p_value #>> '{}')::numeric BETWEEN 0 AND 9007199254740991
      AND trunc((p_value #>> '{}')::numeric)=(p_value #>> '{}')::numeric ELSE false END;
$body$;
REVOKE ALL ON FUNCTION p6one_finance_bfr.valid_amount(jsonb) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_finance_bfr.validate_snapshot(p_snapshot jsonb,p_tenant uuid,p_date date,p_currency text)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
DECLARE
  v_scope jsonb;
  v_balances jsonb;
  v_turnover jsonb;
  v_line jsonb;
  v_category text;
  v_source text;
  v_categories text[] := ARRAY[]::text[];
  v_sources text[] := ARRAY[]::text[];
  v_from date;
  v_date text := to_char(p_date,'YYYY-MM-DD');
BEGIN
  IF jsonb_typeof(p_snapshot) IS DISTINCT FROM 'object' OR octet_length(p_snapshot::text)>32768
    OR p_snapshot->'version' IS DISTINCT FROM '1'::jsonb
    OR (p_snapshot - ARRAY['version','scope','sourceDocument','balances','turnover']) <> '{}'::jsonb
    OR p6one_finance_bfr.valid_text(p_snapshot->'sourceDocument',128) IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_BFR_INVALID_SNAPSHOT' USING ERRCODE='22023';
  END IF;
  v_scope := p_snapshot->'scope';
  IF v_scope IS DISTINCT FROM jsonb_build_object('organizationId',p_tenant,'legalEntityId',NULL,
    'asOf',v_date,'currency',p_currency) THEN
    RAISE EXCEPTION 'FINANCE_BFR_SCOPE_MISMATCH' USING ERRCODE='22023';
  END IF;
  v_balances := p_snapshot->'balances';
  IF jsonb_typeof(v_balances) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'FINANCE_BFR_INVALID_BALANCES' USING ERRCODE='22023';
  END IF;
  IF jsonb_array_length(v_balances) NOT BETWEEN 1 AND 9 THEN
    RAISE EXCEPTION 'FINANCE_BFR_INVALID_BALANCES' USING ERRCODE='22023';
  END IF;
  FOR v_line IN SELECT value FROM jsonb_array_elements(v_balances) LOOP
    v_category := v_line->>'category';
    v_source := lower(v_line->>'sourceLine');
    IF jsonb_typeof(v_line) IS DISTINCT FROM 'object'
      OR (v_line - ARRAY['category','sourceLine','amountMinor','treatment','explanation']) <> '{}'::jsonb
      OR v_category IS NULL OR v_category NOT IN ('inventoryAndWorkInProgress','tradeReceivables',
        'supplierAdvances','otherOperatingReceivables','tradePayables','customerAdvances','otherOperatingPayables',
        'nonOperatingReceivables','nonOperatingPayables')
      OR v_category=ANY(v_categories) OR v_source=ANY(v_sources)
      OR p6one_finance_bfr.valid_text(v_line->'sourceLine',128) IS NOT TRUE
      OR p6one_finance_bfr.valid_amount(v_line->'amountMinor') IS NOT TRUE
      OR v_line->>'treatment' IS NULL OR v_line->>'treatment' NOT IN ('reconciled','not_applicable')
      OR (v_line ? 'explanation' AND p6one_finance_bfr.valid_text(v_line->'explanation',500) IS NOT TRUE)
      OR (v_line->>'treatment'='not_applicable' AND
        (v_line->'amountMinor'<>'0'::jsonb OR NOT (v_line ? 'explanation'))) THEN
      RAISE EXCEPTION 'FINANCE_BFR_INVALID_BALANCE' USING ERRCODE='22023';
    END IF;
    v_categories := array_append(v_categories,v_category);
    v_sources := array_append(v_sources,v_source);
  END LOOP;
  v_turnover := coalesce(p_snapshot->'turnover','null'::jsonb);
  IF v_turnover<>'null'::jsonb THEN
    IF jsonb_typeof(v_turnover) IS DISTINCT FROM 'object'
      OR (v_turnover - ARRAY['amountMinor','from','to','sourceLine']) <> '{}'::jsonb
      OR p6one_finance_bfr.valid_text(v_turnover->'sourceLine',128) IS NOT TRUE
      OR lower(v_turnover->>'sourceLine')=ANY(v_sources)
      OR p6one_finance_bfr.valid_amount(v_turnover->'amountMinor') IS NOT TRUE
      OR (v_turnover->>'to') IS DISTINCT FROM v_date OR coalesce(v_turnover->>'from','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
      RAISE EXCEPTION 'FINANCE_BFR_INVALID_TURNOVER' USING ERRCODE='22023';
    END IF;
    v_from := (v_turnover->>'from')::date;
    IF p_date-v_from NOT BETWEEN 0 AND 365 THEN
      RAISE EXCEPTION 'FINANCE_BFR_INVALID_TURNOVER' USING ERRCODE='22023';
    END IF;
  END IF;
  SELECT jsonb_agg(value ORDER BY value->>'category') INTO v_balances FROM jsonb_array_elements(v_balances);
  RETURN jsonb_build_object('version',1,'scope',v_scope,'balances',v_balances,
    'sourceDocument',p_snapshot->'sourceDocument','turnover',v_turnover);
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_bfr.validate_snapshot(jsonb,uuid,date,text)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_finance_bfr.statement(
  p_tenant uuid,p_date date,p_currency text,p_action text,p_revision integer,p_snapshot jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
  v_actor uuid := auth.uid();
  v_current p6one_finance_bfr.revisions%ROWTYPE;
  v_selected jsonb;
  v_normalized jsonb;
  v_history jsonb;
  v_permission text;
  v_writable boolean;
  v_currency text;
BEGIN
  PERFORM p6one_session_read.require_active(true);
  IF v_actor IS NULL OR p_tenant IS NULL OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR coalesce(public.current_organization_role(p_tenant),'') NOT IN ('tenant_owner','tenant_admin','manager','member')
    OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.cash','view') IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_BFR_DENIED' USING ERRCODE='42501';
  END IF;
  IF p_date IS NULL OR p_date < DATE '1900-01-01' OR p_date >= DATE '2200-01-01'
    OR coalesce(p_currency,'') !~ '^[A-Z]{3}$' OR coalesce(p_action,'') NOT IN ('get','save')
    OR (p_action='get' AND (p_revision<=0 OR p_snapshot IS NOT NULL))
    OR (p_action='save' AND (p_revision IS NULL OR p_revision<0)) THEN
    RAISE EXCEPTION 'FINANCE_BFR_INVALID_REQUEST' USING ERRCODE='22023';
  END IF;
  IF p_action='save' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(concat('finance-bfr:',p_tenant,':',p_date,':',p_currency),0));
  END IF;
  SELECT * INTO v_current FROM p6one_finance_bfr.revisions
    WHERE organization_id=p_tenant AND reporting_date=p_date AND currency=p_currency
    ORDER BY revision DESC LIMIT 1;
  v_permission := CASE WHEN v_current.revision IS NULL THEN 'create' ELSE 'edit' END;
  v_writable := public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE AND
    p6one_finance_period.scope_allowed(p_tenant,'finance.cash',v_permission) IS TRUE;
  IF v_writable THEN
    v_currency := public.p6_money_reporting_context(p_tenant,'finance','tenant',NULL,p_date)->>'reporting_currency';
    v_writable := v_currency IS NOT DISTINCT FROM p_currency;
  END IF;
  IF p_action='save' THEN
    IF NOT v_writable THEN RAISE EXCEPTION 'FINANCE_BFR_WRITE_DENIED' USING ERRCODE='42501'; END IF;
    v_normalized := p6one_finance_bfr.validate_snapshot(p_snapshot,p_tenant,p_date,p_currency);
    IF v_current.snapshot IS DISTINCT FROM v_normalized THEN
      IF p_revision<>coalesce(v_current.revision,0) THEN
        RAISE EXCEPTION 'FINANCE_BFR_REVISION_CONFLICT' USING ERRCODE='PT409';
      END IF;
      INSERT INTO p6one_finance_bfr.revisions(organization_id,reporting_date,currency,revision,snapshot,created_by)
      VALUES (p_tenant,p_date,p_currency,coalesce(v_current.revision,0)+1,v_normalized,v_actor)
      RETURNING * INTO v_current;
    END IF;
    v_writable := p6one_finance_period.scope_allowed(p_tenant,'finance.cash','edit') IS TRUE;
  END IF;
  v_selected := v_current.snapshot;
  IF p_action='get' AND p_revision IS NOT NULL THEN
    SELECT r.snapshot INTO v_selected FROM p6one_finance_bfr.revisions AS r
    WHERE r.organization_id=p_tenant AND r.reporting_date=p_date AND r.currency=p_currency AND r.revision=p_revision;
    IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_BFR_NOT_FOUND' USING ERRCODE='P0002'; END IF;
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('revision',r.revision,'recordedAt',r.created_at,
      'recordedBySelf',r.created_by=v_actor,'sourceDocument',r.snapshot->>'sourceDocument')
      ORDER BY r.revision DESC),'[]'::jsonb) INTO v_history FROM (
    SELECT * FROM p6one_finance_bfr.revisions WHERE organization_id=p_tenant AND reporting_date=p_date AND currency=p_currency
      ORDER BY revision DESC LIMIT 12
  ) AS r;
  RETURN jsonb_build_object('canWrite',v_writable,'currentRevision',coalesce(v_current.revision,0),
    'selectedRevision',CASE WHEN p_action='get' THEN coalesce(p_revision,v_current.revision) ELSE v_current.revision END,
    'snapshot',v_selected,'history',v_history,
    'currencyMismatch', v_currency IS NOT NULL AND v_currency<>p_currency);
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_bfr.statement(uuid,date,text,text,integer,jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_bfr.statement(uuid,date,text,text,integer,jsonb) TO authenticated;

CREATE FUNCTION public.p6one_finance_bfr_statement(
  p_tenant uuid,p_date date,p_currency text,p_action text,p_revision integer DEFAULT NULL,p_snapshot jsonb DEFAULT NULL
) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
  SELECT p6one_finance_bfr.statement(p_tenant,p_date,p_currency,p_action,p_revision,p_snapshot);
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_bfr_statement(uuid,date,text,text,integer,jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_bfr_statement(uuid,date,text,text,integer,jsonb) TO authenticated;
COMMIT;
