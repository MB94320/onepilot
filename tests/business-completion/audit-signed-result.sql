-- Synthetic structural proof ONLY, all rows roll back. NOVA's audit is untouched.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"5aa2ba65-467d-42c3-a1bf-bf36331d6afb","role":"authenticated","aal":"aal2"}',true);
DO $test$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';project uuid:='7414c12d-a00e-4450-821f-7f09455b868e';
 a uuid:=gen_random_uuid();t uuid:=gen_random_uuid();q uuid:=gen_random_uuid();act uuid:=gen_random_uuid();item jsonb;reference jsonb;capture jsonb;expected_assessment jsonb;stamp timestamptz;
BEGIN
 INSERT INTO public.project_audit_themes(id,organization_id,code,name,display_order,audit_scope) VALUES(t,tenant,'QA-ROLLBACK-'||t,'Fixture de gel de résultat',1001,'delivery');
 INSERT INTO public.project_audit_questions(id,organization_id,theme_id,code,question_order,question_text,weight) VALUES(q,tenant,t,'QA-ROLLBACK-'||q,1,'Fixture de validation structurelle, pas de preuve industrielle',1);
 INSERT INTO public.project_audits(id,organization_id,project_id,audit_number,audit_type,audit_date,auditor_name,status) VALUES(a,tenant,project,'QA-ROLLBACK-'||a,'internal',current_date,'Fixture SQL rollback','planned');
 UPDATE public.project_audits SET template_id='P6ONE_LEGACY_AUDIT_CAPTURE',template_version=1 WHERE id=a;
 SELECT template_snapshot INTO reference FROM public.project_audits WHERE id=a;
 FOR item IN SELECT value FROM jsonb_array_elements(reference->'questions') LOOP
  INSERT INTO public.project_audit_responses(organization_id,project_id,audit_id,theme_id,question_id,answer,workflow_status,evidence_reference) VALUES(tenant,project,a,(item->>'theme_id')::uuid,(item->>'id')::uuid,'yes','validated','Fixture technique dans transaction annulée');
 END LOOP;
 UPDATE public.project_audits SET theme_reviews=(SELECT jsonb_object_agg(value->>'id',jsonb_build_object('status','validated')) FROM jsonb_array_elements(reference->'themes')) WHERE id=a;
 UPDATE public.project_audits SET workflow_stage='validated' WHERE id=a;
 SELECT result_snapshot,project_audits.assessment,updated_at INTO capture,expected_assessment,stamp FROM public.project_audits WHERE id=a;
 IF capture->>'engine'<>'P6ONE_AUDIT_ASSESSMENT_V1' OR capture->>'capturedBy'<>auth.uid()::text OR (expected_assessment->>'score')::numeric<>100 THEN RAISE EXCEPTION 'SIGNED_CAPTURE_MISSING';END IF;
 IF capture::text LIKE '%Fixture technique%' THEN RAISE EXCEPTION 'CAPTURE_CONTAINS_NARRATIVE';END IF;
 BEGIN
  INSERT INTO public.project_actions(id,organization_id,project_id,code,title,status,priority,action_category,origin_type,origin_id,source_entity_type,source_entity_id,source_reference)
  VALUES(act,tenant,project,'QA-ROLLBACK-'||act,'Action audit après signature interdite, fixture annulée','open','critical','other','audit',a,'audit_response',q,'Fixture rollback');
  RAISE EXCEPTION 'EXPECTED_SIGNED_ACTION_DENIAL';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'AUDIT_VALIDATED_IMMUTABLE' THEN RAISE;END IF;END;
 INSERT INTO public.project_actions(id,organization_id,project_id,code,title,status,priority,action_category,origin_type,origin_id,source_entity_type,source_entity_id,source_reference)
 VALUES(act,tenant,project,'QA-ROLLBACK-'||act,'Nouvelle action projet après signature, fixture annulée','open','critical','other','project',project,'project',project,'Fixture rollback');
 PERFORM public.refresh_project_audit_score(a);
 IF NOT EXISTS(SELECT 1 FROM public.project_audits WHERE id=a AND result_snapshot=capture AND project_audits.assessment=expected_assessment AND updated_at=stamp) THEN RAISE EXCEPTION 'SIGNED_RESULT_DRIFT';END IF;
 UPDATE public.project_audits SET overall_score=0,assessment='{}' WHERE id=a;
 IF NOT EXISTS(SELECT 1 FROM public.project_audits WHERE id=a AND result_snapshot=capture AND project_audits.assessment=expected_assessment AND overall_score=100) THEN RAISE EXCEPTION 'MANUAL_SCORE_TAMPERING';END IF;
 BEGIN UPDATE public.project_audits SET result_snapshot='{}' WHERE id=a;RAISE EXCEPTION 'EXPECTED_CAPTURE_DENIAL';EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'AUDIT_RESULT_IMMUTABLE' THEN RAISE;END IF;END;
 BEGIN UPDATE public.project_audit_responses SET answer='no',revision=revision+1 WHERE audit_id=a AND question_id=q;RAISE EXCEPTION 'EXPECTED_SIGNED_RESPONSE_DENIAL';EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'AUDIT_VALIDATED_IMMUTABLE' THEN RAISE;END IF;END;
 UPDATE public.project_audits SET workflow_stage='closed' WHERE id=a;
 IF NOT EXISTS(SELECT 1 FROM public.project_audits WHERE id=a AND workflow_stage='closed' AND result_snapshot=capture) THEN RAISE EXCEPTION 'CLOSURE_REWRITES_SIGNATURE';END IF;
 BEGIN UPDATE public.project_audits SET workflow_stage='auditing' WHERE id=a;RAISE EXCEPTION 'EXPECTED_SIGNED_REOPEN_DENIAL';EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT IN ('AUDIT_CLOSED_IMMUTABLE','AUDIT_VALIDATED_IMMUTABLE') THEN RAISE;END IF;END;
 RAISE NOTICE 'PASS signed result capture, frozen inputs, no narrative duplication, post-validation action, tamper deny and closure';
END $test$;
ROLLBACK;
