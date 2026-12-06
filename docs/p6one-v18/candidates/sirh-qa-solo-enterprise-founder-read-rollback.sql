-- Supprime uniquement les deux politiques de visibilité QA V11, après contrôle de leurs empreintes.
BEGIN;
SET LOCAL search_path TO pg_catalog, public;
SELECT pg_advisory_xact_lock(hashtextextended('P6ONE_DEMO360_CANONICAL_PLAN_CATALOGUE_V18', 0));

DO $preflight$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('public.platform_plans'::regclass,'platform_plans_demo_qa_v11_superadmin_select','9962f035d18f15f29b444e6ccb6350ed'),
   ('public.platform_plan_versions'::regclass,'platform_plan_versions_demo_qa_v11_superadmin_select','7c0c7ef9231f21b8c6a1f527b9567d23'),
   ('public.platform_plans'::regclass,'platform_plans_demo_subscription_select','cf3b40cac73320df6f8e5f2d0be9a802'),
   ('public.platform_plan_versions'::regclass,'platform_plan_versions_demo_subscription_select','0a07089649f4e053edf7b0cf01e358ef')
  ) AS expected(relation,policy,fingerprint)
  WHERE NOT EXISTS (SELECT FROM pg_class c JOIN pg_policy p ON p.polrelid=c.oid
   WHERE c.oid=expected.relation AND c.relrowsecurity
     AND p.polname=expected.policy AND p.polcmd='r' AND p.polpermissive
     AND p.polroles=ARRAY['authenticated'::regrole::oid] AND p.polwithcheck IS NULL
     AND md5(pg_get_expr(p.polqual,p.polrelid,true))=expected.fingerprint)
 ) THEN RAISE EXCEPTION 'SIRH_QA_PLAN_READ_ROLLBACK_DRIFT'; END IF;
END
$preflight$;

DROP POLICY platform_plans_demo_qa_v11_superadmin_select ON public.platform_plans;
DROP POLICY platform_plan_versions_demo_qa_v11_superadmin_select ON public.platform_plan_versions;
COMMIT;
