-- New PTF contract only. Synthetic local fixtures; every data write is rolled back.
BEGIN;
DO $$ BEGIN IF current_database() NOT LIKE 'p6one_business_completion_%' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY';END IF;END $$;
CREATE FUNCTION pg_temp.expect_deny(q text,code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING';END $$;
DO $$
DECLARE founder uuid;external_actor uuid;tenant uuid:='a5700000-0000-4000-8000-000000000001';other_tenant uuid:='a5700000-0000-4000-8000-000000000002';
 client uuid;quote uuid;costing uuid;new_costing uuid;ptf uuid;v2 uuid;request uuid:=gen_random_uuid();content_data jsonb;model jsonb;result jsonb;
BEGIN
 SELECT user_id INTO founder FROM public.platform_superadmins WHERE status='active' LIMIT 1;
 SELECT user_id INTO external_actor FROM public.organization_members WHERE organization_id=tenant AND role='external' AND status='active' LIMIT 1;
 SELECT id INTO client FROM public.external_organizations WHERE organization_id=tenant AND 'client'=ANY(roles) LIMIT 1;
 IF founder IS NULL OR external_actor IS NULL OR client IS NULL THEN RAISE EXCEPTION 'LOCAL_FIXTURE_REQUIRED';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated','aal','aal2')::text,true);
 SET LOCAL ROLE authenticated;
 quote:=(public.p6_business_command(tenant,'CREATE_COMMERCIAL_DOCUMENT',gen_random_uuid(),NULL,
 jsonb_build_object('type','quote','title','Fixture PTF locale','clientId',client,'amount',1200,'issuedOn','2026-10-12','validUntil','2026-12-31'),'Fixture transactionnelle')->>'id')::uuid;
 costing:=(public.p6_business_command(tenant,'CREATE_COSTING_VERSION',gen_random_uuid(),quote,
 jsonb_build_object('currency','EUR','scope','Périmètre fixture','planning','Planning fixture','assumptions','[]'::jsonb,'risks','["risque interne privé"]'::jsonb,
 'lines',jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'lot','A','designation','Poste de vente fixture','description','Description','unit','unité','quantity','1','unitCost','700.00','unitSalePrice','1200.00','costType','PRESTATION','comment','commentaire interne privé')),
 'commercialTerms',jsonb_build_object('paymentTerms','Conditions fixture')),'Fixture économique')->>'id')::uuid;
 PERFORM public.p6_business_command(tenant,'PUBLISH_COSTING_VERSION',gen_random_uuid(),costing,'{}','Publication fixture');
 result:=public.p6_ptf_command(tenant,'CREATE_PTF',request,quote,'{}','Création fixture');ptf:=(result->>'id')::uuid;
 IF public.p6_ptf_command(tenant,'CREATE_PTF',request,quote,'{}','Création fixture')<>result THEN RAISE EXCEPTION 'PTF_RETRY_FAILED';END IF;
 model:=public.p6_ptf_detail(tenant,quote);
 IF model->'versions'->0->'content'->>'scope'<>'Périmètre fixture' OR model->'versions'->0->'identity_snapshot'->>'validity'<>'2026-12-31' THEN RAISE EXCEPTION 'PTF_REAL_PREFILL_FAILED';END IF;
 IF model::text LIKE '%unitCost%' OR model::text LIKE '%commentaire interne privé%' OR model::text LIKE '%risque interne privé%' OR model::text LIKE '%margin%' THEN RAISE EXCEPTION 'PTF_PRIVATE_ECONOMIC_LEAK';END IF;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''SUBMIT_PTF'',gen_random_uuid(),%L,''{"revision":1}'',''Incomplète'')',tenant,ptf),'PTF_INCOMPLETE');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''SAVE_PTF'',gen_random_uuid(),%L,''{"revision":1,"content":{"author":"faux"}}'',''Signature inventée'')',tenant,ptf),'INVALID_PTF_CONTENT');
 SELECT jsonb_object_agg(k,'Fixture locale saisie') INTO content_data FROM unnest(ARRAY['object','customer_need','scope','solution','deliverables','acceptance_criteria','payment_terms'])k;
 PERFORM public.p6_ptf_command(tenant,'SAVE_PTF',gen_random_uuid(),ptf,jsonb_build_object('content',content_data,'revision',1),'Saisie fixture');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''SAVE_PTF'',gen_random_uuid(),%L,%L,''Écriture concurrente'')',tenant,ptf,jsonb_build_object('content',content_data,'revision',1)::text),'PTF_STALE_REVISION');
 PERFORM public.p6_ptf_command(tenant,'SUBMIT_PTF',gen_random_uuid(),ptf,'{"revision":2}','Soumission fixture');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''SAVE_PTF'',gen_random_uuid(),%L,%L,''Réécriture'')',tenant,ptf,jsonb_build_object('content',content_data,'revision',3)::text),'PTF_IMMUTABLE_CREATE_VERSION');
 PERFORM public.p6_ptf_command(tenant,'VALIDATE_PTF',gen_random_uuid(),ptf,'{"revision":3}','Validation fixture');
 PERFORM public.p6_ptf_command(tenant,'APPROVE_PTF',gen_random_uuid(),ptf,'{"revision":4}','Approbation fixture');
 model:=public.p6_ptf_detail(tenant,quote);
 IF model->'versions'->0->>'status'<>'APPROVED' OR model->'versions'->0->>'approved_by'<>founder::text OR model->'versions'->0->>'approved_at' IS NULL THEN RAISE EXCEPTION 'PTF_APPROVAL_PROOF_MISSING';END IF;
 v2:=(public.p6_ptf_command(tenant,'CREATE_PTF_VERSION',gen_random_uuid(),ptf,'{}','Nouvelle version fixture')->>'id')::uuid;
 model:=public.p6_ptf_detail(tenant,quote);
 IF (model->'versions'->0->>'version')::integer<>2 OR model->'versions'->0->>'status'<>'DRAFT' OR model->'versions'->0->>'approved_by' IS NOT NULL
 OR model->'versions'->0->'content'<>content_data THEN RAISE EXCEPTION 'PTF_REVISION_OR_SIGNATURE_COPIED';END IF;
 PERFORM public.p6_ptf_command(tenant,'SUBMIT_PTF',gen_random_uuid(),v2,'{"revision":1}','Soumission V2 fixture');
 -- A new economic source must invalidate validation, not silently replace the submitted snapshot.
 RESET ROLE;
 SELECT jsonb_build_object('currency',currency,'lines',lines,'scope',scope,'planning',planning,'assumptions',assumptions,'risks',risks,'commercialTerms',commercial_terms)
 INTO model FROM p6one_delivery.costing_versions WHERE id=costing;
 SET LOCAL ROLE authenticated;
 new_costing:=(public.p6_business_command(tenant,'CREATE_COSTING_VERSION',gen_random_uuid(),quote,model,'Nouvelle source fixture')->>'id')::uuid;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''VALIDATE_PTF'',gen_random_uuid(),%L,''{"revision":2}'',''Source périmée'')',tenant,v2),'PTF_STALE_SOURCE');
 model:=public.p6_ptf_detail(tenant,quote);
 IF NOT (model->'versions'->0->>'source_stale')::boolean OR model->'versions'->1->'identity_snapshot'->>'costingVersionId'<>costing::text THEN RAISE EXCEPTION 'PTF_SOURCE_SNAPSHOT_OVERWRITTEN';END IF;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_detail(%L,%L)',other_tenant,quote),'TENANT_DENIED');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''SAVE_PTF'',gen_random_uuid(),%L,%L,''Cross tenant'')',other_tenant,v2,jsonb_build_object('content',content_data,'revision',1)::text),'TENANT_DENIED');
 PERFORM pg_temp.expect_deny('SELECT * FROM p6one_delivery.ptf_versions','permission denied');
 RESET ROLE;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE organization_id=tenant AND target_id=ptf AND action_key='APPROVE_PTF'
 AND actor_user_id=founder AND occurred_at IS NOT NULL AND metadata->>'reason'='Approbation fixture' AND metadata->'after'->>'status'='APPROVED') THEN RAISE EXCEPTION 'PTF_AUDIT_MISSING';END IF;
 IF (SELECT count(*) FROM p6one_delivery.ptf_versions WHERE organization_id=tenant AND quote_id=quote)<>2 THEN RAISE EXCEPTION 'PTF_DUPLICATE_VERSION';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',external_actor,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''SAVE_PTF'',gen_random_uuid(),%L,%L,''Sans droit'')',tenant,v2,jsonb_build_object('content',content_data,'revision',1)::text),'ROLE_DENIED');
 -- This acquired External fixture lacks READ too: assert its actual deny, do not grant access to make a test pass.
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_detail(%L,%L)',tenant,quote),'ROLE_DENIED');
 RESET ROLE;
 RAISE NOTICE 'PTF_LOCAL_ASSERTIONS_PASS';
END $$;
ROLLBACK;
