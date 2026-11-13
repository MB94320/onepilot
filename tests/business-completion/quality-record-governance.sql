-- PG17.6 isolated QA proof only. All fixtures and audit writes roll back.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"5aa2ba65-467d-42c3-a1bf-bf36331d6afb","role":"authenticated","aal":"aal2"}',true);
DO $test$
DECLARE
 tenant uuid := 'a5700000-0000-4000-8000-000000000001'; project uuid := '7414c12d-a00e-4450-821f-7f09455b868e';
 nc uuid := gen_random_uuid(); action uuid := gen_random_uuid(); risk uuid := gen_random_uuid(); branch uuid := gen_random_uuid(); child uuid := gen_random_uuid();
 d jsonb; t jsonb; step text; failures integer := 0;
BEGIN
 IF NOT public.p6one_authorize(tenant,'quality','WRITE') OR NOT public.p6one_authorize(tenant,'quality','APPROVE') THEN RAISE EXCEPTION 'QA_ACTOR_NOT_AUTHORIZED'; END IF;
 INSERT INTO public.project_nonconformities(id,organization_id,project_id,code,title,description,nonconformity_type,severity,status,detected_at)
 VALUES(nc,tenant,project,'NC-QA-ROLLBACK-'||nc::text,'Fixture QA garde 8D','Synthétique, rollback intégral','project','minor','open',current_date);
 BEGIN UPDATE public.project_nonconformities SET status='closed' WHERE id=nc; RAISE EXCEPTION 'TEST_EXPECTED_DENIAL';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'QUALITY_NC_CLOSURE_INCOMPLETE' THEN RAISE; END IF; END;
 t:=jsonb_build_object('version',1,'nodes',jsonb_build_array(
  jsonb_build_object('id',branch,'parentId',child,'cause','Cause QA A','nature','occurrence','category','method','validated',false,'evidence',''),
  jsonb_build_object('id',child,'parentId',branch,'cause','Cause QA B','nature','escape','category','method','validated',false,'evidence','')));
 BEGIN UPDATE public.project_nonconformities SET five_whys=t WHERE id=nc; RAISE EXCEPTION 'TEST_EXPECTED_DENIAL';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'QUALITY_INVALID_CAUSE_TREE' THEN RAISE; END IF; END;
 INSERT INTO public.project_actions(id,organization_id,project_id,code,title,status,priority,action_category,source_entity_type,source_entity_id,source_reference,origin_type,origin_id,origin_reference)
 VALUES(action,tenant,project,'ACT-QA-ROLLBACK-'||action::text,'Correction synthétique QA','open','normal','corrective','nonconformity',nc,'QA','nonconformity',nc,'QA');
 BEGIN UPDATE public.project_actions SET status='done' WHERE id=action; RAISE EXCEPTION 'TEST_EXPECTED_DENIAL';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'QUALITY_ACTION_PROOF_REQUIRED' THEN RAISE; END IF; END;
 BEGIN UPDATE public.project_actions SET source_entity_id=gen_random_uuid() WHERE id=action; RAISE EXCEPTION 'TEST_EXPECTED_DENIAL';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM <> 'QUALITY_ACTION_SOURCE_IMMUTABLE' THEN RAISE; END IF; END;
 t:=jsonb_build_object('version',1,'nodes',jsonb_build_array(
  jsonb_build_object('id',branch,'parentId',null,'cause','Cause QA occurrence prouvée','nature','occurrence','category','method','validated',true,'evidence','Fixture QA reproductible'),
  jsonb_build_object('id',child,'parentId',branch,'cause','Cause QA non-détection prouvée','nature','escape','category','method','validated',true,'evidence','Fixture QA contrôle')));
 d:=jsonb_build_object('version',1,'steps','{}'::jsonb,'team',jsonb_build_array(jsonb_build_object('employeeId','a6d00000-0000-4000-8000-000000000001','role','leader')),
  'problem',jsonb_build_object('what','Écart documentaire QA','who','Fixture','where','Clone local','when','2026-10-13','quantity','1','detection','Contrôle QA'),
  'effectiveness',jsonb_build_object('expected','Deux contrôles QA sans récurrence','criterion','Deux cas QA conformes','reviewDate','2026-10-13','verifierId','a6d00000-0000-4000-8000-000000000001','result','Deux cas QA conformes','effective',true,'comment','Simulation, pas de preuve industrielle'),
  'capitalization','Capitalisation QA uniquement');
 FOREACH step IN ARRAY ARRAY['d1','d2','d3','d4','d5','d6','d7','d8'] LOOP
   d:=jsonb_set(d,ARRAY['steps',step],jsonb_build_object('status','completed','summary','Étape QA explicite','evidence','Fixture QA'));
 END LOOP;
 UPDATE public.project_nonconformities SET five_whys=t,eight_d=d WHERE id=nc;
 BEGIN UPDATE public.project_nonconformities SET status='closed' WHERE id=nc; RAISE EXCEPTION 'TEST_EXPECTED_DENIAL';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'QUALITY_NC_CLOSURE_INCOMPLETE' THEN RAISE; END IF; END;
 UPDATE public.project_actions SET status='done',proof_reference='Fixture QA uniquement',actual_result='Correction QA implémentée' WHERE id=action;
 BEGIN UPDATE public.project_nonconformities SET status='closed' WHERE id=nc; RAISE EXCEPTION 'TEST_EXPECTED_DENIAL';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'QUALITY_NC_CLOSURE_INCOMPLETE' THEN RAISE; END IF; END;
 UPDATE public.project_actions SET status='closed',effectiveness_status='effective',effectiveness_review_date=current_date WHERE id=action;
 IF NOT EXISTS (SELECT 1 FROM public.project_actions WHERE id=action AND closure_validated AND closure_validated_by=auth.uid() AND closed_at=current_date) THEN RAISE EXCEPTION 'TEST_ACTION_ACTOR_NOT_SERVER'; END IF;
 UPDATE public.project_nonconformities SET status='closed' WHERE id=nc;
 BEGIN UPDATE public.project_actions SET status='open' WHERE id=action; RAISE EXCEPTION 'TEST_EXPECTED_DENIAL';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'QUALITY_REOPEN_NC_FIRST' THEN RAISE; END IF; END;
 INSERT INTO public.project_risks(id,organization_id,project_id,code,title,status,category,risk_type,probability,impact)
 VALUES(risk,tenant,project,'RISK-QA-ROLLBACK-'||risk::text,'Risque synthétique QA','open','project','threat',4,4);
 BEGIN UPDATE public.project_risks SET status='accepted' WHERE id=risk; RAISE EXCEPTION 'TEST_EXPECTED_DENIAL';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'QUALITY_ACCEPTANCE_JUSTIFICATION_REQUIRED' THEN RAISE; END IF; END;
 BEGIN UPDATE public.project_risks SET residual_probability=1 WHERE id=risk; RAISE EXCEPTION 'TEST_EXPECTED_DENIAL';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'QUALITY_RESIDUAL_PAIR_REQUIRED' THEN RAISE; END IF; END;
 UPDATE public.project_risks SET status='accepted',response_strategy='accept',mitigation_plan='Acceptation explicitement QA, approbateur courant' WHERE id=risk;
 -- Same master audit: update event actor is the authenticated QA user.
 IF NOT EXISTS (SELECT 1 FROM public.project_audit_events WHERE entity_id=nc AND actor_user_id=auth.uid()) THEN RAISE EXCEPTION 'TEST_AUDIT_MISSING'; END IF;
 RAISE NOTICE 'QUALITY_PG17_6: closure, branches, source immutability, proof, effectiveness, actor, audit, risk acceptance PASS';
END;$test$;
ROLLBACK;
