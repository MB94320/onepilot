-- Existing normal QA principals, SQL test claims only; no token is signed and no rights change.
-- All writes are rolled back. Existing NOVA data is never committed by this test.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"bbd4e1cb-208d-430e-ab55-d4f278da415c","role":"authenticated","aal":"aal2"}',true);
DO $$ DECLARE a uuid:='1140cded-ad3c-4ecc-b6bb-af79360a5723';q uuid:='bb904040-46bd-408c-81d9-9c887798c782'; BEGIN
 IF public.p6one_authorize('a5700000-0000-4000-8000-000000000001','quality','APPROVE') THEN RAISE EXCEPTION 'FIXTURE_EXPECTED_NON_APPROVER';END IF;
 UPDATE public.project_audit_responses SET answer='no',workflow_status='reserved',revision=revision+1 WHERE audit_id=a AND question_id=q;
 BEGIN UPDATE public.project_audit_responses SET answer='partial',evidence_reference='QA forbidden reassessment',revision=revision+1 WHERE audit_id=a AND question_id=q;RAISE EXCEPTION 'EXPECTED_DENIAL';EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'AUDIT_REEVALUATION_APPROVE_DENIED' THEN RAISE;END IF;END;
 BEGIN UPDATE public.project_audit_responses SET workflow_status='validated',revision=revision+1 WHERE audit_id=a AND question_id=q;RAISE EXCEPTION 'EXPECTED_DENIAL';EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'AUDIT_APPROVE_DENIED' THEN RAISE;END IF;END;
 BEGIN UPDATE public.project_audits SET template_snapshot='{}' WHERE id=a;RAISE EXCEPTION 'EXPECTED_DENIAL';EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'AUDIT_TEMPLATE_IMMUTABLE' THEN RAISE;END IF;END;
 BEGIN UPDATE public.project_audit_questions SET question_text='Forbidden historical change' WHERE id=q;RAISE EXCEPTION 'EXPECTED_DENIAL';EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'AUDIT_TEMPLATE_VERSION_IMMUTABLE' THEN RAISE;END IF;END;
 IF EXISTS(SELECT 1 FROM public.project_audits WHERE organization_id<>'a5700000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'CROSS_TENANT_READ_LEAK';END IF;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"5aa2ba65-467d-42c3-a1bf-bf36331d6afb","role":"authenticated","aal":"aal2"}',true);
DO $$ DECLARE a uuid:='1140cded-ad3c-4ecc-b6bb-af79360a5723';q uuid:='a99b5619-10e6-4368-9aa6-d5b1107d95fc';t uuid;BEGIN
 UPDATE public.project_audit_responses SET workflow_status='validated',revision=revision+1 WHERE audit_id=a AND question_id=q RETURNING theme_id INTO t;
 IF t IS NULL OR NOT EXISTS(SELECT 1 FROM public.project_audit_responses WHERE audit_id=a AND question_id=q AND validated_by=auth.uid() AND validated_at IS NOT NULL) THEN RAISE EXCEPTION 'QUESTION_SIGNATURE_MISSING';END IF;
 BEGIN UPDATE public.project_audits SET theme_reviews=jsonb_build_object(t,jsonb_build_object('status','validated')) WHERE id=a;RAISE EXCEPTION 'EXPECTED_DENIAL';EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'AUDIT_THEME_QUESTIONS_NOT_VALIDATED' THEN RAISE;END IF;END;
 BEGIN UPDATE public.project_audits SET workflow_stage='validated' WHERE id=a;RAISE EXCEPTION 'EXPECTED_DENIAL';EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'AUDIT_THEMES_NOT_VALIDATED' THEN RAISE;END IF;END;
 UPDATE public.project_audit_responses SET workflow_status='treated',comment=comment||' [SQL rollback only]',revision=revision+1 WHERE audit_id=a AND question_id=q;
 IF EXISTS(SELECT 1 FROM public.project_audit_responses WHERE audit_id=a AND question_id=q AND validated_by IS NOT NULL) THEN RAISE EXCEPTION 'STALE_QUESTION_SIGNATURE';END IF;
 -- A single complete theme is simulated only inside this rollback transaction.
 INSERT INTO public.project_audit_responses(organization_id,project_id,audit_id,theme_id,question_id,answer,evidence_reference,comment,workflow_status)
 SELECT 'a5700000-0000-4000-8000-000000000001','7414c12d-a00e-4450-821f-7f09455b868e',a,t,(item->>'id')::uuid,'yes','Fixture SQL rollback : validation de thème, aucune conformité industrielle','Test structurel uniquement','validated'
 FROM public.project_audits audit CROSS JOIN LATERAL jsonb_array_elements(audit.template_snapshot->'questions') item
 WHERE audit.id=a AND item->>'theme_id'=t::text AND item->>'id'<>q::text;
 UPDATE public.project_audit_responses SET workflow_status='validated',revision=revision+1 WHERE audit_id=a AND question_id=q;
 UPDATE public.project_audits SET theme_reviews=jsonb_build_object(t,jsonb_build_object('status','validated')) WHERE id=a;
 IF NOT EXISTS(SELECT 1 FROM public.project_audits WHERE id=a AND theme_reviews->t::text->>'actor'=auth.uid()::text) THEN RAISE EXCEPTION 'THEME_SIGNATURE_MISSING';END IF;
 UPDATE public.project_audit_responses SET workflow_status='treated',comment='SQL rollback : nouvelle évaluation invalide le thème',revision=revision+1 WHERE audit_id=a AND question_id=q;
 IF EXISTS(SELECT 1 FROM public.project_audits WHERE id=a AND theme_reviews ? t::text) THEN RAISE EXCEPTION 'STALE_THEME_SIGNATURE';END IF;
 RAISE NOTICE 'QUALITY_TARGET_GOVERNANCE: non-APPROVE reassessment/validation deny, tenant isolation, snapshot/template immutability, question signature and incomplete theme validation PASS';
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims','{"role":"anon"}',true);
DO $$ BEGIN
 BEGIN PERFORM public.refresh_project_audit_score('1140cded-ad3c-4ecc-b6bb-af79360a5723');RAISE EXCEPTION 'ANON_EXPECTED_DENIAL';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
ROLLBACK;
