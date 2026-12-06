-- Authorized, read-only reconciliation of three distinct project-cost sources against a recorded Finance period.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $check$
BEGIN
 IF to_regprocedure('public.p6one_project_time_cost_projection(uuid,uuid,date,text)') IS NULL
 OR to_regprocedure('p6one_finance_expense.allowed(uuid,text)') IS NULL
 OR to_regprocedure('p6one_finance_expense.workflow_finance_proof(uuid,uuid)') IS NULL
 OR to_regprocedure('p6one_finance_closure.purchase_line_visible(p6one_finance_closure.purchase_lines,text)') IS NULL
 OR to_regprocedure('p6one_finance_closure.checklist_evidence_visible(uuid,uuid,uuid)') IS NULL
 THEN RAISE EXCEPTION 'FINANCE_COST_SOURCE_PREREQUISITES'; END IF;
END
$check$;

CREATE FUNCTION public.p6one_finance_project_cost_sources(p_tenant uuid,p_project uuid,p_month date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE v_currency text; v_periods integer; v_end date:=(p_month+interval '1 month')::date;
 v_actual numeric; v_recorded_purchases numeric; v_recorded_expenses numeric;
 v_time numeric; v_purchases numeric; v_expenses numeric; v_variance numeric; v_buckets jsonb;
BEGIN
 IF auth.uid() IS NULL OR p_tenant IS NULL OR p_project IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 OR public.is_organization_member(p_tenant) IS NOT TRUE OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
 OR public.p6one_authorize(p_tenant,'finance','READ','project',p_project) IS NOT TRUE
 OR public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS NOT TRUE
 OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','view') IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_COST_SOURCE_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_session_read.require_active(true);
 IF p_month IS NULL OR extract(day FROM p_month)<>1 OR p_month<DATE '1900-01-01'
 OR p_month>=DATE '2199-12-01' OR v_end-1>=current_date
 THEN RAISE EXCEPTION 'FINANCE_COST_SOURCE_INVALID' USING ERRCODE='22023'; END IF;
 SELECT currency INTO v_currency FROM public.project_projects
  WHERE id=p_project AND organization_id=p_tenant AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_COST_SOURCE_DENIED' USING ERRCODE='42501'; END IF;
 IF coalesce(v_currency,'') !~ '^[A-Z]{3}$' THEN
  RETURN jsonb_build_object('organizationId',p_tenant,'projectId',p_project,'month',p_month,'currency',NULL,
    'recorded',NULL,'timeMinor',NULL,'receiptMinor',NULL,'expenseMinor',NULL,'varianceMinor',NULL);
 END IF;

 SELECT count(*),min(actual_cost)*100,min(purchase_amount)*100,min(expense_amount)*100
 INTO v_periods,v_actual,v_recorded_purchases,v_recorded_expenses
 FROM public.project_financial_periods WHERE organization_id=p_tenant AND project_id=p_project
  AND period_start=p_month AND period_end=v_end-1 AND archived_at IS NULL;

 BEGIN
  v_buckets:=public.p6one_project_time_cost_projection(p_tenant,p_project,p_month,'finance')->'buckets';
  SELECT CASE WHEN count(*)=1 AND bool_and(bucket->>'currency'=v_currency AND jsonb_typeof(bucket->'amount')='number')
   THEN round(sum((bucket->>'amount')::numeric)*100) END
  INTO v_time FROM jsonb_array_elements(v_buckets) bucket WHERE bucket->>'state'='approved';
 EXCEPTION WHEN insufficient_privilege THEN v_time:=NULL;
 END;

 -- An attested FNP source values the service received before subtracting invoiced amounts.
 -- Do not add FNP/CCA journal entries to these source values.
 WITH rows AS MATERIALIZED (
  SELECT x.* FROM p6one_finance_closure.purchase_lines x WHERE x.organization_id=p_tenant
   AND x.project_id=p_project AND x.closing_month=p_month AND x.kind='FNP'
 ), receipts AS (
  SELECT e->>'versionId' AS version_id,e->>'reference' AS reference,(e->>'minorUnits')::numeric AS amount
  FROM rows l CROSS JOIN LATERAL jsonb_array_elements(l.source_payload->'evidence') e
  WHERE e->>'kind'='receipt'
 )
 SELECT CASE WHEN count(*)>0 AND count(*)=count(DISTINCT (version_id,reference))
  AND NOT EXISTS(SELECT FROM rows l WHERE l.attested_at IS NULL OR l.currency IS DISTINCT FROM v_currency
   OR p6one_finance_closure.purchase_line_visible(l,'READ') IS NOT TRUE)
  THEN sum(amount) END
 INTO v_purchases FROM receipts;

 IF p6one_finance_expense.allowed(p_tenant,'READ') IS TRUE THEN
  WITH rows AS MATERIALIZED (
   SELECT i.id,i.project_id,i.currency,i.amount_excluding_tax,i.report_id,
    r.finance_approved_at,r.finance_approved_by,r.manager_approved_by
   FROM public.finance_expense_items i JOIN public.finance_expense_reports r
    ON (r.organization_id,r.id)=(i.organization_id,i.report_id)
   WHERE i.organization_id=p_tenant AND i.archived_at IS NULL AND r.archived_at IS NULL
    AND r.status IN ('finance_approved','paid') AND i.expense_date>=p_month AND i.expense_date<v_end
    AND (i.project_id=p_project OR (i.project_id IS NULL AND r.project_id=p_project))
  ), reports AS MATERIALIZED (
   SELECT DISTINCT report_id FROM rows
  )
  SELECT CASE WHEN count(*)>0 AND bool_and(
   x.project_id IS NOT DISTINCT FROM p_project AND x.currency IS NOT DISTINCT FROM v_currency
   AND x.amount_excluding_tax IS NOT NULL AND x.amount_excluding_tax>=0
   AND x.finance_approved_at IS NOT NULL AND x.finance_approved_by IS NOT NULL
   AND x.manager_approved_by IS NOT NULL AND x.finance_approved_by<>x.manager_approved_by
   AND EXISTS(SELECT FROM p6one_finance_expense.line_evidence l
    WHERE l.organization_id=p_tenant AND l.report_id=x.report_id AND l.line_id=x.id AND l.abandoned_at IS NULL
     AND p6one_finance_closure.checklist_evidence_visible(p_tenant,l.document_id,l.version_id)))
   AND NOT EXISTS(SELECT FROM reports r WHERE p6one_finance_expense.workflow_finance_proof(p_tenant,r.report_id) IS NOT TRUE)
   THEN sum(x.amount_excluding_tax)*100 END
  INTO v_expenses FROM rows x;
 END IF;

 IF v_actual<0 OR v_actual>9007199254740991 OR v_actual<>trunc(v_actual) THEN v_actual:=NULL; END IF;
 IF v_recorded_purchases<0 OR v_recorded_purchases>9007199254740991 OR v_recorded_purchases<>trunc(v_recorded_purchases)
 THEN v_recorded_purchases:=NULL; END IF;
 IF v_recorded_expenses<0 OR v_recorded_expenses>9007199254740991 OR v_recorded_expenses<>trunc(v_recorded_expenses)
 THEN v_recorded_expenses:=NULL; END IF;
 IF v_time<0 OR v_time>9007199254740991 THEN v_time:=NULL; END IF;
 IF v_purchases<0 OR v_purchases>9007199254740991 THEN v_purchases:=NULL; END IF;
 IF v_expenses<0 OR v_expenses>9007199254740991 OR v_expenses<>trunc(v_expenses) THEN v_expenses:=NULL; END IF;
 IF v_periods=1 AND v_actual IS NOT NULL AND v_time IS NOT NULL AND v_purchases IS NOT NULL AND v_expenses IS NOT NULL
 AND v_purchases=v_recorded_purchases AND v_expenses=v_recorded_expenses
 AND abs(v_actual-v_time-v_purchases-v_expenses)<=9007199254740991
 THEN v_variance:=v_actual-v_time-v_purchases-v_expenses; END IF;
 RETURN jsonb_build_object('organizationId',p_tenant,'projectId',p_project,'month',p_month,'currency',v_currency,
  'recorded',CASE WHEN v_periods=1 THEN jsonb_build_object('totalMinor',v_actual,
   'purchaseMinor',v_recorded_purchases,'expenseMinor',v_recorded_expenses) ELSE NULL END,
  'timeMinor',v_time,'receiptMinor',v_purchases,'expenseMinor',v_expenses,'varianceMinor',v_variance);
END
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_project_cost_sources(uuid,uuid,date) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_project_cost_sources(uuid,uuid,date) TO authenticated;
COMMIT;
