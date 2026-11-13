-- Delta-only read proof for the additive canonical Finance projection; no fixture writes.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"5aa2ba65-467d-42c3-a1bf-bf36331d6afb","role":"authenticated","aal":"aal2"}',true);
DO $test$
DECLARE sale numeric;cost numeric;invoice numeric;real_cost numeric;real_invoice numeric;real_collected numeric;n integer;
BEGIN
 SELECT sum(forecast_production_amount),sum(forecast_cost_amount),sum(forecast_invoice_amount),sum(ac),sum(invoiced_amount),sum(collected_amount),count(*) INTO sale,cost,invoice,real_cost,real_invoice,real_collected,n FROM public.project_financial_metrics WHERE project_id='7414c12d-a00e-4450-821f-7f09455b868e';
 IF sale IS DISTINCT FROM 120000 OR cost IS DISTINCT FROM 84000 OR invoice IS DISTINCT FROM 120000 OR n<>4 THEN RAISE EXCEPTION 'FORECAST_CANONICAL_MISMATCH_OR_DUPLICATE';END IF;
 IF real_cost IS DISTINCT FROM 0 OR real_invoice IS DISTINCT FROM 0 OR real_collected IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'FORECAST_MIXED_WITH_REAL';END IF;
 IF sale-cost<>36000 OR (sale-cost)/sale*100<>30 THEN RAISE EXCEPTION 'FORECAST_MARGIN_MISMATCH';END IF;
 IF EXISTS(SELECT 1 FROM public.project_financial_metrics WHERE organization_id<>'a5700000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'CROSS_TENANT_EXPOSURE';END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='public.project_financial_metrics'::regclass AND 'security_invoker=true'=ANY(reloptions)) THEN RAISE EXCEPTION 'INVOKER_OPTION_LOST';END IF;
 RAISE NOTICE 'FINANCE DELTA PASS: one canonical journal, 120k/84k/36k/30%% forecast, actual/invoiced/collected 0, no duplicate periods, scoped invoker read';
END;$test$;
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims','{"role":"anon"}',true);
DO $test$
BEGIN
 BEGIN
  IF EXISTS(SELECT 1 FROM public.project_financial_metrics WHERE project_id='7414c12d-a00e-4450-821f-7f09455b868e') THEN RAISE EXCEPTION 'ANONYMOUS_FINANCE_EXPOSURE';END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 RAISE NOTICE 'FINANCE DELTA PASS: anonymous read denied';
END;$test$;
ROLLBACK;
