-- Désactive les versions de recette par archivage, sans effacer les preuves.
-- Révoquer les attributions restantes par la commande canonique avant exécution.
BEGIN;
SELECT pg_advisory_xact_lock(hashtextextended('P6ONE_DEMO360_CANONICAL_PLAN_CATALOGUE_V18', 0));

DO $rollback$
DECLARE
 v_plan record;
BEGIN
 FOR v_plan IN SELECT * FROM (VALUES
  ('solo','Solo — Recette DEMO','d3600000-0000-4000-8000-000000000103'::uuid,'d3600000-0000-4000-8000-000000001103'::uuid),
  ('enterprise','Enterprise — Recette DEMO','d3600000-0000-4000-8000-000000000104'::uuid,'d3600000-0000-4000-8000-000000001104'::uuid)
 ) AS spec(code,label,plan_id,version_id)
 LOOP
  PERFORM FROM public.platform_plans p JOIN public.platform_plan_versions v ON v.plan_id=p.id
   WHERE p.id=v_plan.plan_id AND p.code=v_plan.code AND p.name=v_plan.label
    AND p.status IN ('active','archived') AND p.is_qa_only AND NOT p.is_public AND NOT p.self_service_enabled
    AND v.id=v_plan.version_id AND v.version=3 AND v.price_monthly IS NULL AND v.price_annual IS NULL
   FOR UPDATE OF p, v;
  IF NOT FOUND THEN RAISE EXCEPTION 'SIRH_QA_CATALOGUE_ROLLBACK_DRIFT'; END IF;
  IF EXISTS (SELECT FROM public.platform_subscriptions s
      WHERE s.plan_version_id=v_plan.version_id AND s.is_current
        AND s.status NOT IN ('revoked','canceled','cancelled','expired'))
  THEN RAISE EXCEPTION 'SIRH_QA_CATALOGUE_REVOKE_FIRST'; END IF;
  UPDATE public.platform_plans SET status='archived',archived_at=statement_timestamp(),updated_at=statement_timestamp()
   WHERE id=v_plan.plan_id AND status='active';
 END LOOP;
END
$rollback$;

COMMIT;
