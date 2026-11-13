-- Structural branch assertion only: synthetic gate setup is not a UI approval proof.
BEGIN;
DO $$ BEGIN IF current_database()<>'p6one_business_completion_20261012a' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY';END IF;END $$;
DO $$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';actor uuid:='c49de496-b953-454e-bb4c-77bef464f2a2';
 fixture uuid;gate uuid;template uuid;client uuid:='f529c803-c8aa-4191-a3a1-79d990891055';stage_before text;
BEGIN
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 fixture:=(public.p6_business_command(tenant,'CREATE_OPPORTUNITY',gen_random_uuid(),NULL,jsonb_build_object('title','QA structure NOGO construction offre','clientId',client,'probability',30,'amount',1000,'estimatedCost',500,'currency','EUR'),'Fixture structurelle rollback')->>'id')::uuid;
 RESET ROLE;
 SELECT stage INTO stage_before FROM public.commercial_opportunities WHERE id=fixture;
 SELECT id INTO template FROM p6one_delivery.gate_templates WHERE kind='AVV' ORDER BY version DESC LIMIT 1;
 INSERT INTO p6one_delivery.gate_reviews(organization_id,template_id,target_type,target_id,owner_id,criteria)
 SELECT tenant,template,'opportunity',fixture,actor,criteria FROM p6one_delivery.gate_templates WHERE id=template RETURNING id INTO gate;
 UPDATE p6one_delivery.gate_reviews SET decision='NO_GO',reviewer_id=actor,decided_at=clock_timestamp(),reason='QA NOGO interne, solution non retenue avant remise client' WHERE id=gate;
 IF NOT EXISTS(SELECT 1 FROM public.commercial_opportunities WHERE id=fixture AND commercial_outcome='abandoned' AND stage=stage_before AND outcome_details->>'lossReason'='internal_abandonment' AND outcome_details->>'comment' LIKE '%'||gate::text||'%') THEN RAISE EXCEPTION 'NOGO_DID_NOT_ABANDON';END IF;
 IF EXISTS(SELECT 1 FROM public.commercial_documents WHERE opportunity_id=fixture AND document_type='order') OR EXISTS(SELECT 1 FROM public.project_projects WHERE opportunity_id=fixture) THEN RAISE EXCEPTION 'ABANDONMENT_CREATED_ENGAGEMENT';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE target_id=fixture AND actor_user_id=actor AND metadata->'after'->>'commercial_outcome'='abandoned' AND metadata->>'reason' LIKE '%'||gate::text||'%') THEN RAISE EXCEPTION 'OUTCOME_AUDIT_MISSING';END IF;
 IF has_function_privilege('authenticated','p6one_delivery.gate2_internal_abandonment()','EXECUTE') OR has_function_privilege('anon','p6one_delivery.gate2_internal_abandonment()','EXECUTE') THEN RAISE EXCEPTION 'ACL_LEAK';END IF;
 RAISE NOTICE 'GATE2_NOGO_INTERNAL_ABANDONMENT_STRUCTURE_PASS';
END $$;
ROLLBACK;
