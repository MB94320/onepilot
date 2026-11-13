-- Only the new branch: minimal transaction fixtures, no second E2E affair and no persisted NOVA edits.
BEGIN;
DO $$ BEGIN IF current_database()<>'p6one_business_completion_20261012a' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY';END IF;END $$;
DO $test$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';owner_user uuid:='c49de496-b953-454e-bb4c-77bef464f2a2';member_user uuid:='adec97e4-64d0-4de1-83bc-d53a00c3747f';fixture uuid;client uuid;employee uuid;payload jsonb;request uuid;result jsonb;action_id uuid;branch text;before_nova jsonb;before_acl jsonb;
BEGIN
 SELECT to_jsonb(o),third_party_id INTO before_nova,client FROM public.commercial_opportunities o WHERE id='bb6ac86e-87de-4c5f-82b4-a3042992d92f';
 SELECT employee_id INTO employee FROM public.project_staffing_employee_overview WHERE organization_id=tenant AND full_name='Sophie Delmas' LIMIT 1;
 SELECT jsonb_agg(jsonb_build_object('id',oid,'acl',proacl,'owner',proowner)) INTO before_acl FROM pg_proc WHERE oid IN ('p6one_delivery.opportunity_update(uuid,uuid,uuid,jsonb,text)'::regprocedure,'public.p6_business_read(uuid,text,integer)'::regprocedure,'public.p6_business_command(uuid,text,uuid,uuid,jsonb,text)'::regprocedure);
 IF client IS NULL OR employee IS NULL THEN RAISE EXCEPTION 'ACQUIRED_FIXTURE_MISSING';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 FOREACH branch IN ARRAY ARRAY['lost','abandoned'] LOOP
  fixture:=(public.p6_business_command(tenant,'CREATE_OPPORTUNITY',gen_random_uuid(),NULL,jsonb_build_object('title','QA rollback post-mortem '||branch,'clientId',client,'probability',30,'amount',1200,'estimatedCost',600,'currency','EUR'),'Fixture transactionnelle post-mortem')->>'id')::uuid;
  PERFORM public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',gen_random_uuid(),fixture,jsonb_build_object('outcome',branch,'outcomeDetails',jsonb_build_object('lossReason',CASE WHEN branch='lost' THEN 'price' ELSE 'internal_abandonment' END)),'Issue structurelle QA');
  payload:=jsonb_build_object('postMortemRevision',0,'closePostMortem',false,'postMortem',jsonb_build_object('analysis','Analyse explicitement QA'),'postMortemActions',jsonb_build_array(jsonb_build_object('title','Capitalisation QA du post-mortem','ownerId',employee,'dueDate','2027-02-26','priority','critical','status','open','progress',0,'proof','')));
  request:=gen_random_uuid();result:=public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',request,fixture,payload,'Brouillon post-mortem QA');
  IF public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',request,fixture,payload,'Brouillon post-mortem QA')<>result THEN RAISE EXCEPTION 'IDEMPOTENCY_FAILED';END IF;
  SELECT (business_postmortem->'actionIds'->>0)::uuid INTO action_id FROM public.commercial_opportunities WHERE id=fixture;
  IF action_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.project_actions WHERE id=action_id AND project_id IS NULL AND source_entity_id=fixture AND source_entity_type='avv') THEN RAISE EXCEPTION 'CANONICAL_ACTION_MISSING';END IF;
  BEGIN PERFORM public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',gen_random_uuid(),fixture,payload,'Révision obsolète');RAISE EXCEPTION 'DENIAL_MISSING';EXCEPTION WHEN OTHERS THEN IF position('POSTMORTEM_STALE_REVISION' IN SQLERRM)=0 THEN RAISE;END IF;END;
  payload:=jsonb_build_object('postMortemRevision',1,'closePostMortem',true,'postMortem',jsonb_build_object('analysis','Cause QA','lessons','Enseignement QA','capitalization','Standard QA'),'postMortemActions','[]'::jsonb);
  BEGIN PERFORM public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',gen_random_uuid(),fixture,payload,'Clôture refusée action critique');RAISE EXCEPTION 'DENIAL_MISSING';EXCEPTION WHEN OTHERS THEN IF position('POSTMORTEM_CRITICAL_ACTION_OPEN' IN SQLERRM)=0 THEN RAISE;END IF;END;
  payload:=jsonb_set(payload,'{postMortemActions}',jsonb_build_array(jsonb_build_object('id',action_id,'updatedAt',(SELECT updated_at FROM public.project_actions WHERE id=action_id),'title','Capitalisation QA du post-mortem','ownerId',employee,'dueDate','2027-02-26','priority','critical','status','closed','progress',100,'proof','Fixture QA transactionnelle — standard vérifié')));
  result:=public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',gen_random_uuid(),fixture,payload,'Clôture commerciale QA gouvernée');
  IF result->'postMortem'->>'state'<>'CLOSED' OR NOT EXISTS(SELECT 1 FROM public.project_actions WHERE id=action_id AND status='closed' AND closure_validated AND closure_validated_by=owner_user) THEN RAISE EXCEPTION 'CLOSE_GOVERNANCE_MISSING';END IF;
  IF EXISTS(SELECT 1 FROM public.project_projects WHERE opportunity_id=fixture) OR EXISTS(SELECT 1 FROM public.commercial_documents WHERE opportunity_id=fixture AND document_type='order') THEN RAISE EXCEPTION 'UNSUCCESSFUL_PROJECT_OR_ORDER';END IF;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.p6_business_read(tenant,'commerce',0)->'rows') r WHERE r->>'id'=fixture::text AND r->'postMortem'->>'state'='CLOSED') THEN RAISE EXCEPTION 'READ_PROJECTION_MISSING';END IF;
  BEGIN UPDATE public.commercial_opportunities SET business_postmortem='{}' WHERE id=fixture;RAISE EXCEPTION 'DENIAL_MISSING';EXCEPTION WHEN OTHERS THEN IF position('USE_GOVERNED_OPPORTUNITY_OUTCOME' IN SQLERRM)=0 THEN RAISE;END IF;END;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',member_user,'role','authenticated','aal','aal1')::text,true);
  BEGIN PERFORM public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',gen_random_uuid(),fixture,payload,'Sans approbation');RAISE EXCEPTION 'DENIAL_MISSING';EXCEPTION WHEN OTHERS THEN IF position('ROLE_DENIED' IN SQLERRM)=0 THEN RAISE;END IF;END;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated','aal','aal1')::text,true);
  BEGIN PERFORM public.p6_business_command('a5700000-0000-4000-8000-000000000002','UPDATE_OPPORTUNITY',gen_random_uuid(),fixture,payload,'Cross tenant');RAISE EXCEPTION 'DENIAL_MISSING';EXCEPTION WHEN OTHERS THEN IF position('TENANT_DENIED' IN SQLERRM)=0 THEN RAISE;END IF;END;
 END LOOP;
 RESET ROLE;
 IF before_nova IS DISTINCT FROM (SELECT to_jsonb(o) FROM public.commercial_opportunities o WHERE id='bb6ac86e-87de-4c5f-82b4-a3042992d92f') THEN RAISE EXCEPTION 'NOVA_CHANGED';END IF;
 IF before_acl IS DISTINCT FROM (SELECT jsonb_agg(jsonb_build_object('id',oid,'acl',proacl,'owner',proowner)) FROM pg_proc WHERE oid IN ('p6one_delivery.opportunity_update(uuid,uuid,uuid,jsonb,text)'::regprocedure,'public.p6_business_read(uuid,text,integer)'::regprocedure,'public.p6_business_command(uuid,text,uuid,uuid,jsonb,text)'::regprocedure)) THEN RAISE EXCEPTION 'ACL_CHANGED';END IF;
 IF has_function_privilege('anon','public.p6_business_command(uuid,text,uuid,uuid,jsonb,text)','EXECUTE') THEN RAISE EXCEPTION 'ANONYMOUS_EXECUTE_LEAK';END IF;
 RAISE NOTICE 'OPPORTUNITY_POSTMORTEM_PG17_6_PASS';
END $test$;
ROLLBACK;
