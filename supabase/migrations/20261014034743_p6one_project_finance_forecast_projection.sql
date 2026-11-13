BEGIN;
-- Append canonical forecast values only; preserve existing column order, invoker RLS and ACL.
-- Same journal and date key, no new master, no forecast copied into realized amounts.
CREATE OR REPLACE VIEW public.project_financial_metrics WITH(security_invoker=true) AS
SELECT f.organization_id,f.project_id,f.project_code,f.project_name,f.period_start,f.period_end,
 f.bac,f.pv,f.ev,f.ac,f.cost_variance,f.schedule_variance,f.cpi,f.spi,
 f.estimate_at_completion,f.estimate_to_complete,f.production_amount,f.invoiced_amount,
 f.collected_amount,f.fae,f.pca,f.project_margin,f.margin_rate,f.purchase_amount,
 f.expense_amount,f.comment,f.delivery_note_amount,f.billing_authorization_amount,
 f.outstanding_amount,f.target_margin_rate,f.reporting_reliability_percent,
 f.variance_at_completion,f.tcpi,
 p.forecast_production_amount,p.forecast_cost_amount,p.forecast_invoice_amount
FROM public.project_financial_performance f
LEFT JOIN public.project_financial_periods p ON p.organization_id=f.organization_id
 AND p.project_id=f.project_id AND p.period_start=f.period_start;
COMMIT;
