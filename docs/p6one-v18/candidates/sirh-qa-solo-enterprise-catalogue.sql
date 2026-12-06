-- P6ONE V11 — Catalogue de recette Solo / Enterprise. Candidat DEMO uniquement.
-- Profil de droits issu des versions v2 de 20260930000200_p6one_v18_lot1_canonical_core.sql.
-- Les versions QA v3 excluent le pont de compatibilité historique v1/v2.
-- Cette transaction ne crée ni abonnement, ni tarif, ni utilisateur.
BEGIN;
SELECT pg_advisory_xact_lock(hashtextextended('P6ONE_DEMO360_CANONICAL_PLAN_CATALOGUE_V18', 0));

DO $catalogue$
DECLARE
 v_operator uuid;
 v_plan record;
 v_entitlements jsonb;
BEGIN
 IF NOT EXISTS (SELECT FROM public.organizations WHERE id='d3600000-0000-4000-8001-000000000000' AND slug='asteria-industries')
 OR NOT EXISTS (SELECT FROM public.organizations WHERE id='d3600000-0000-4000-8002-000000000000' AND slug='nexa-conseil')
 OR NOT EXISTS (SELECT FROM public.organizations WHERE id='d3600000-0000-4000-8003-000000000000' AND slug='orion-freelance')
 OR md5(pg_get_functiondef(to_regprocedure('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)')))
    IS DISTINCT FROM '78b7e60b750638552b8baaab7294a9b7'
 OR md5(pg_get_functiondef(to_regprocedure('p6one_verified_tenant_admin.assign_manual_licence(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid)')))
    IS DISTINCT FROM '2d787af791de5f450f6779c58311eadc'
 THEN RAISE EXCEPTION 'SIRH_QA_CATALOGUE_DEMO_BASELINE'; END IF;

 SELECT p.created_by INTO v_operator FROM public.platform_plans p
 JOIN auth.users u ON u.id=p.created_by AND u.role='authenticated'
 JOIN public.platform_plan_versions v ON v.plan_id=p.id
 WHERE p.code='pro' AND p.id='d3600000-0000-4000-8000-000000000101'
 AND p.status='active' AND p.is_public AND NOT p.is_qa_only AND p.archived_at IS NULL
 AND v.id='b1810000-0000-4000-8000-000000000002' AND v.version=2
 AND v.included_seats=10 AND v.effective_to IS NULL
 AND NOT EXISTS (SELECT FROM public.organization_members m WHERE m.user_id=p.created_by);
 IF v_operator IS NULL OR NOT EXISTS (
   SELECT FROM public.platform_plans p JOIN public.platform_plan_versions v ON v.plan_id=p.id
   WHERE p.code='business-360' AND p.id='d3600000-0000-4000-8000-000000000102'
   AND p.status='active' AND p.is_public AND NOT p.is_qa_only AND p.archived_at IS NULL
   AND p.created_by=v_operator AND v.id='b1810000-0000-4000-8000-000000000003'
   AND v.version=2 AND v.included_seats=50 AND v.effective_to IS NULL
 ) THEN RAISE EXCEPTION 'SIRH_QA_CATALOGUE_EXISTING_PLANS_DRIFT'; END IF;

 FOR v_plan IN SELECT * FROM (VALUES
  ('solo','Solo — Recette DEMO',10,1,false,
   'd3600000-0000-4000-8000-000000000103'::uuid,'d3600000-0000-4000-8000-000000001103'::uuid,
   ARRAY['module.admin','module.profile','module.projects','module.resources','module.documents','module.pilotage','module.subscriptions','module.security','module.audit','module.privacy']),
  ('enterprise','Enterprise — Recette DEMO',40,250,true,
   'd3600000-0000-4000-8000-000000000104'::uuid,'d3600000-0000-4000-8000-000000001104'::uuid,
   ARRAY['module.admin','module.profile','module.commerce','module.projects','module.resources','module.quality','module.finance','module.documents','module.pilotage','module.subscriptions','module.security','module.audit','module.privacy','feature.collaboration','feature.multi_project','feature.advanced_reporting','feature.team_management','feature.advanced_permissions','feature.cross_workflows','feature.governance','feature.executive_pilotage','feature.integrations'])
 ) AS spec(code,label,sort_order,seats,quote_only,plan_id,version_id,entitlement_keys)
 LOOP
  v_entitlements:=to_jsonb(v_plan.entitlement_keys);
  IF EXISTS (
    SELECT FROM unnest(v_plan.entitlement_keys) AS wanted(key)
    WHERE NOT EXISTS (SELECT FROM public.canonical_entitlement_registry e WHERE e.entitlement_key=wanted.key)
  ) THEN RAISE EXCEPTION 'SIRH_QA_CATALOGUE_UNKNOWN_ENTITLEMENT'; END IF;

  IF NOT EXISTS (SELECT FROM public.platform_plans p WHERE p.code=v_plan.code OR p.id=v_plan.plan_id) THEN
   IF EXISTS (SELECT FROM public.platform_plan_versions v WHERE v.id=v_plan.version_id
     OR v.id=CASE v_plan.code WHEN 'solo' THEN 'b1810000-0000-4000-8000-000000000001'::uuid
          ELSE 'b1810000-0000-4000-8000-000000000004'::uuid END)
   THEN RAISE EXCEPTION 'SIRH_QA_CATALOGUE_VERSION_CONFLICT'; END IF;

   INSERT INTO public.platform_plans (id,code,name,status,featured,display_order,is_public,is_qa_only,self_service_enabled,quote_only,created_by)
   VALUES (v_plan.plan_id,v_plan.code,v_plan.label,'active',false,v_plan.sort_order,false,true,false,v_plan.quote_only,v_operator);
   INSERT INTO public.platform_plan_versions (id,plan_id,version,currency,price_monthly,price_annual,included_seats,trial_days,entitlements,quotas,benefits,created_by)
   VALUES (v_plan.version_id,v_plan.plan_id,3,'EUR',NULL,NULL,v_plan.seats,0,v_entitlements,'{}','[]',v_operator);
   INSERT INTO public.canonical_plan_entitlements (plan_version_id,entitlement_key,enabled,quota)
   SELECT v_plan.version_id,key,true,'{}'::jsonb FROM unnest(v_plan.entitlement_keys) AS wanted(key);
  END IF;

  IF NOT EXISTS (SELECT FROM public.platform_plans p WHERE p.id=v_plan.plan_id AND p.code=v_plan.code
    AND p.name=v_plan.label AND p.status='active' AND p.archived_at IS NULL AND NOT p.featured
    AND p.display_order=v_plan.sort_order AND NOT p.is_public AND p.is_qa_only AND NOT p.self_service_enabled
    AND p.quote_only=v_plan.quote_only AND p.created_by=v_operator)
  OR (SELECT count(*) FROM public.platform_plan_versions v WHERE v.plan_id=v_plan.plan_id)<>1
  OR NOT EXISTS (SELECT FROM public.platform_plan_versions v WHERE v.id=v_plan.version_id AND v.plan_id=v_plan.plan_id
    AND v.version=3 AND v.currency='EUR' AND v.price_monthly IS NULL AND v.price_annual IS NULL
    AND v.included_seats=v_plan.seats AND v.trial_days=0 AND v.entitlements=v_entitlements
    AND v.quotas='{}'::jsonb AND v.benefits='[]'::jsonb
    AND v.effective_from<=statement_timestamp() AND v.effective_to IS NULL AND v.created_by=v_operator)
  OR (SELECT count(*) FROM public.canonical_plan_entitlements e WHERE e.plan_version_id=v_plan.version_id)<>cardinality(v_plan.entitlement_keys)
  OR EXISTS (SELECT FROM unnest(v_plan.entitlement_keys) AS wanted(key) WHERE NOT EXISTS (
   SELECT FROM public.canonical_plan_entitlements e WHERE e.plan_version_id=v_plan.version_id
    AND e.entitlement_key=wanted.key AND e.enabled AND e.quota='{}'::jsonb))
  THEN RAISE EXCEPTION 'SIRH_QA_CATALOGUE_DEFINITION_DRIFT'; END IF;
 END LOOP;
END
$catalogue$;

COMMIT;
