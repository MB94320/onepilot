-- Synthetic command fixtures on a clone of the acquired local checkpoint only.
BEGIN;
DO $$ BEGIN
 IF current_database() NOT LIKE 'p6one_business_completion_%' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY';END IF;
END $$;
CREATE FUNCTION pg_temp.expect_deny(q text,code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;
 RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING';END $$;
DO $$
DECLARE founder uuid;member uuid;owner_a uuid;tenant uuid:='a5700000-0000-4000-8000-000000000001';other_tenant uuid:='a5700000-0000-4000-8000-000000000002';
 client uuid;opportunity uuid;request uuid:=gen_random_uuid();payload jsonb;result jsonb;row_after public.commercial_opportunities%ROWTYPE;
 history jsonb;template uuid;quote uuid;
BEGIN
 SELECT user_id INTO founder FROM public.platform_superadmins WHERE status='active' LIMIT 1;
 -- Member has WRITE in the acquired canonical registry; use its actual read-only External fixture.
 SELECT user_id INTO member FROM public.organization_members WHERE organization_id=tenant AND role='external' AND status='active' LIMIT 1;
 SELECT user_id INTO owner_a FROM public.organization_members WHERE organization_id=tenant AND role='owner' AND status='active' LIMIT 1;
 SELECT id INTO client FROM public.external_organizations WHERE organization_id=tenant AND 'client'=ANY(roles) LIMIT 1;
 IF founder IS NULL OR member IS NULL OR owner_a IS NULL OR client IS NULL THEN RAISE EXCEPTION 'LOCAL_FIXTURE_REQUIRED';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated','aal','aal2')::text,true);
 SET LOCAL ROLE authenticated;
 opportunity:=(public.p6_business_command(tenant,'CREATE_OPPORTUNITY',gen_random_uuid(),NULL,
 jsonb_build_object('title','Fixture locale édition','probability',40,'amount',1200,'estimatedCost',700,'currency','EUR','clientId',client),'Fixture transactionnelle')->>'id')::uuid;
 payload:='{"title":"Fixture locale corrigée","stage":"negotiation","status":"PENDING","currency":"USD","probability":65,"amount":1500,"estimatedCost":800,"closeDate":"2026-12-18"}';
 result:=public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',request,opportunity,payload,'Correction locale motivée');
 IF public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',request,opportunity,payload,'Correction locale motivée')<>result THEN RAISE EXCEPTION 'IDEMPOTENCY_FAILED';END IF;
 RESET ROLE;
 SELECT * INTO row_after FROM public.commercial_opportunities WHERE id=opportunity;
 IF row_after.stage<>'negotiation' OR row_after.status<>'PENDING' OR row_after.currency<>'USD' OR row_after.probability_percent<>65
 OR row_after.estimated_revenue<>1500 OR row_after.estimated_cost<>800 OR row_after.target_date<>'2026-12-18'::date THEN RAISE EXCEPTION 'UPDATE_FIELDS_LOST';END IF;
 IF (SELECT count(*) FROM public.canonical_audit_events WHERE target_id=opportunity AND action_key='UPDATE_OPPORTUNITY_V2')<>1 THEN RAISE EXCEPTION 'DUPLICATE_UPDATE_AUDIT';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE target_id=opportunity AND action_key='UPDATE_OPPORTUNITY_V2'
 AND actor_user_id=founder AND occurred_at IS NOT NULL AND metadata->>'reason'='Correction locale motivée'
 AND metadata->'before'->>'currency'='EUR' AND metadata->'after'->>'currency'='USD') THEN RAISE EXCEPTION 'AUDIT_INCOMPLETE';END IF;
 SET LOCAL ROLE authenticated;
 history:=p6one_delivery.opportunity_page_history(tenant,ARRAY[opportunity]);
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(history)e WHERE e->>'before_stage'='qualification' AND e->>'after_stage'='negotiation') THEN RAISE EXCEPTION 'HISTORY_MISSING';END IF;
 IF history::text LIKE '%estimated_cost%' OR history::text LIKE '%email%' THEN RAISE EXCEPTION 'HISTORY_PROJECTION_LEAK';END IF;
 IF NOT (public.p6_business_read(tenant,'commerce',0)->>'opportunityUpdateV2')::boolean THEN RAISE EXCEPTION 'CAPABILITY_MISSING';END IF;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',%L,%L,%L,''Autre motif'')',tenant,request,opportunity,payload::text),'IDEMPOTENCY_CONFLICT');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,%L,''Cross tenant'')',other_tenant,opportunity,payload::text),'TENANT_DENIED');
 PERFORM pg_temp.expect_deny(format('SELECT p6one_delivery.opportunity_page_history(%L,ARRAY[%L::uuid])',other_tenant,opportunity),'TENANT_DENIED');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,''{"title":"Fixture","stage":"invented"}'',''Invalide'')',tenant,opportunity),'VALIDATION_ERROR');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,''{"title":"Fixture","status":"ARCHIVED"}'',''Invalide'')',tenant,opportunity),'VALIDATION_ERROR');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,''{"title":"Fixture","stage":"won"}'',''Sans accord'')',tenant,opportunity),'CLIENT_EVIDENCE_REQUIRED');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,''{"title":"Fixture","currency":"euros"}'',''Invalide'')',tenant,opportunity),'VALIDATION_ERROR');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,''{"title":"Fixture","organization_id":"autre"}'',''Substitution'')',tenant,opportunity),'VALIDATION_ERROR');
 RESET ROLE;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',member,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,%L,''Sans droit'')',tenant,opportunity,payload::text),'ROLE_DENIED');
 RESET ROLE;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_a,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',gen_random_uuid(),opportunity,'{"title":"Fixture propriétaire"}','Modification propriétaire tenant A');
 RESET ROLE;
 IF NOT EXISTS(SELECT 1 FROM public.commercial_opportunities WHERE id=opportunity AND title='Fixture propriétaire' AND currency='USD' AND estimated_revenue=1500)
 THEN RAISE EXCEPTION 'OWNER_UPDATE_OR_PARTIAL_DATA_LOSS';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated','aal','aal2')::text,true);
 SET LOCAL ROLE authenticated;
 quote:=(public.p6_business_command(tenant,'CREATE_COMMERCIAL_DOCUMENT',gen_random_uuid(),NULL,
 jsonb_build_object('type','quote','title','Fixture liée','clientId',client,'opportunityId',opportunity,'amount',1500,'issuedOn','2026-10-12','validUntil','2026-12-31'),'Fixture liée')->>'id')::uuid;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,''{"title":"Fixture","currency":"EUR"}'',''Devise incohérente'')',tenant,opportunity),'OPPORTUNITY_CURRENCY_LOCKED');
 RESET ROLE;
 -- Setup-only synthetic decided dossier; not a proof of the human approval workflow.
 SELECT id INTO template FROM p6one_delivery.gate_templates WHERE kind='AVV' ORDER BY version DESC LIMIT 1;
 INSERT INTO p6one_delivery.gate_reviews(organization_id,template_id,target_type,target_id,owner_id,criteria,decision,reviewer_id,decided_at,reason)
 SELECT tenant,template,'opportunity',opportunity,founder,criteria,'GO',founder,statement_timestamp(),'Fixture immutabilité' FROM p6one_delivery.gate_templates WHERE id=template;
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,''{"title":"Fixture","stage":"lost"}'',''Réécriture après revue'')',tenant,opportunity),'REVIEWED_OPPORTUNITY_IMMUTABLE');
 RESET ROLE;
 RAISE NOTICE 'OPPORTUNITY_UPDATE_LOCAL_ASSERTIONS_PASS';
END $$;
ROLLBACK;
