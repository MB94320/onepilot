-- P6ONE V11 — lecture bornée des offres privées Solo / Enterprise pour l’affectation DEMO.
-- Les plans, versions, tarifs, abonnements, ACL et politiques préexistantes restent inchangés.
BEGIN;
SET LOCAL search_path TO pg_catalog, public;
SELECT pg_advisory_xact_lock(hashtextextended('P6ONE_DEMO360_CANONICAL_PLAN_CATALOGUE_V18', 0));

DO $preflight$
BEGIN
 IF md5(pg_get_functiondef(to_regprocedure('public.is_platform_superadmin()')))
    IS DISTINCT FROM '090b4d7935705b9df587d567ea2d6beb'
 OR md5(pg_get_functiondef(to_regprocedure('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)')))
    IS DISTINCT FROM '78b7e60b750638552b8baaab7294a9b7'
 OR md5(pg_get_functiondef(to_regprocedure('p6one_verified_tenant_admin.manual_licence_allowed(uuid)')))
    IS DISTINCT FROM 'e614845bd97266308c5b03e5bf80ad01'
 OR NOT has_function_privilege('authenticated','public.is_platform_superadmin()','EXECUTE')
 OR has_function_privilege('anon','public.is_platform_superadmin()','EXECUTE')
 OR EXISTS (
   SELECT FROM (VALUES
     ('public.platform_plans'::regclass,'platform_plans_demo_subscription_select','cf3b40cac73320df6f8e5f2d0be9a802'),
     ('public.platform_plan_versions'::regclass,'platform_plan_versions_demo_subscription_select','0a07089649f4e053edf7b0cf01e358ef')
   ) AS expected(relation,policy,fingerprint)
   WHERE NOT has_table_privilege('authenticated',expected.relation,'SELECT')
   OR NOT EXISTS (SELECT FROM pg_class c JOIN pg_policy p ON p.polrelid=c.oid
     WHERE c.oid=expected.relation AND c.relrowsecurity AND NOT c.relforcerowsecurity
       AND p.polname=expected.policy AND p.polcmd='r' AND p.polpermissive
       AND p.polroles=ARRAY['authenticated'::regrole::oid] AND p.polwithcheck IS NULL
       AND md5(pg_get_expr(p.polqual,p.polrelid,true))=expected.fingerprint)
   OR (SELECT count(*) FROM pg_policy p WHERE p.polrelid=expected.relation)<>1
 )
 THEN RAISE EXCEPTION 'SIRH_QA_PLAN_READ_AUTHORITY_DRIFT'; END IF;

 IF EXISTS (
  SELECT FROM (VALUES
   ('solo','d3600000-0000-4000-8000-000000000103'::uuid,'d3600000-0000-4000-8000-000000001103'::uuid,1),
   ('enterprise','d3600000-0000-4000-8000-000000000104'::uuid,'d3600000-0000-4000-8000-000000001104'::uuid,250)
  ) AS expected(code,plan_id,version_id,seats)
  WHERE NOT EXISTS (SELECT FROM public.platform_plans p JOIN public.platform_plan_versions v ON v.plan_id=p.id
   WHERE p.id=expected.plan_id AND p.code=expected.code AND p.is_qa_only
     AND NOT p.is_public AND NOT p.self_service_enabled AND p.status='active' AND p.archived_at IS NULL
     AND v.id=expected.version_id AND v.version=3 AND v.currency='EUR'
     AND v.price_monthly IS NULL AND v.price_annual IS NULL AND v.trial_days=0 AND v.included_seats=expected.seats
     AND v.effective_from<=statement_timestamp() AND v.effective_to IS NULL)
 ) THEN RAISE EXCEPTION 'SIRH_QA_PLAN_READ_OFFER_DRIFT'; END IF;
END
$preflight$;

CREATE POLICY platform_plans_demo_qa_v11_superadmin_select ON public.platform_plans
 FOR SELECT TO authenticated
 USING (
  (id,code) IN (('d3600000-0000-4000-8000-000000000103'::uuid,'solo'),
               ('d3600000-0000-4000-8000-000000000104'::uuid,'enterprise'))
  AND is_qa_only AND NOT is_public AND NOT self_service_enabled
  AND status='active' AND archived_at IS NULL
  AND (SELECT auth.jwt()->>'iss')='https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
  AND (SELECT auth.jwt()->>'role')='authenticated'
  AND (SELECT public.is_platform_superadmin())
 );

-- Aucun lien RLS vers platform_plans : la politique historique de cette table
-- regarde déjà platform_plan_versions. La paire d’UUID identifie chaque offre.
CREATE POLICY platform_plan_versions_demo_qa_v11_superadmin_select ON public.platform_plan_versions
 FOR SELECT TO authenticated
 USING (
  (plan_id,id) IN (('d3600000-0000-4000-8000-000000000103'::uuid,'d3600000-0000-4000-8000-000000001103'::uuid),
                   ('d3600000-0000-4000-8000-000000000104'::uuid,'d3600000-0000-4000-8000-000000001104'::uuid))
  AND version=3 AND currency='EUR' AND price_monthly IS NULL AND price_annual IS NULL AND trial_days=0
  AND effective_from<=statement_timestamp() AND effective_to IS NULL
  AND (SELECT auth.jwt()->>'iss')='https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
  AND (SELECT auth.jwt()->>'role')='authenticated'
  AND (SELECT public.is_platform_superadmin())
 );

COMMIT;
