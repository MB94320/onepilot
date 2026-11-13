-- Full structural recipe; every fixture, policy and allocation rolls back.
SAVEPOINT numbering_recipe;
SELECT set_config('request.jwt.claims','{"sub":"bbd4e1cb-208d-430e-ab55-d4f278da415c","role":"authenticated","aal":"aal2"}',true);
DO $test$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';
 other uuid:='a5700000-0000-4000-8000-000000000002'; project uuid:='4120c2a8-dd88-4800-8c9e-ca65771f61e3';
 entity text; alias text; first_code text; second_code text; canonical text; item uuid;
 before_other jsonb; before_commerce jsonb; n bigint; next_n bigint; y integer:=extract(year FROM current_date);
BEGIN
 SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY entity_type,year),'[]') INTO before_other FROM p6one_delivery.counters c WHERE organization_id=other;
 SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY entity_type,year),'[]') INTO before_commerce FROM p6one_delivery.counters c WHERE organization_id=tenant AND entity_type NOT IN ('audit','risk','ncr','deliverable');
 FOR entity,alias IN SELECT * FROM (VALUES ('audit','AUD'),('risk','RISK'),('ncr','NC'),('deliverable','DEL')) v(entity,alias) LOOP
  first_code:=public.next_project_code(tenant,y,alias);
  canonical:=upper(entity)||'-'||y||'-';
  IF left(first_code,length(canonical))<>canonical OR substring(first_code from length(canonical)+1)!~'^[0-9]{6,}$' THEN RAISE EXCEPTION 'FORMAT_MISMATCH % %',entity,first_code;END IF;
  n:=substring(first_code from length(canonical)+1)::bigint;
  IF EXISTS(SELECT 1 FROM public.project_number_sequences WHERE organization_id=tenant AND sequence_year=y AND sequence_kind=lower(alias) AND last_value>=n) THEN RAISE EXCEPTION 'CONSUMED_NUMBER_REUSED';END IF;
  second_code:=public.next_project_code(tenant,y,alias);
  next_n:=substring(second_code from length(canonical)+1)::bigint;
  IF next_n<>n+1 THEN RAISE EXCEPTION 'NON_SUCCESSIVE_COUNTER';END IF;
  item:=gen_random_uuid();
  CASE entity
  WHEN 'audit' THEN INSERT INTO public.project_audits(id,organization_id,project_id,audit_number,audit_date,auditor_name,status,audit_title,comments)
   VALUES(item,tenant,project,first_code,current_date,'Fixture QA numérotation','planned','QA numérotation — ROLLBACK','Synthétique, aucune évaluation métier');
  WHEN 'risk' THEN INSERT INTO public.project_risks(id,organization_id,project_id,code,title,description)
   VALUES(item,tenant,project,first_code,'QA numérotation — ROLLBACK','Fixture synthétique annulée');
  WHEN 'ncr' THEN INSERT INTO public.project_nonconformities(id,organization_id,project_id,code,title,description)
   VALUES(item,tenant,project,first_code,'QA numérotation — ROLLBACK','Fixture synthétique annulée');
  WHEN 'deliverable' THEN INSERT INTO public.project_deliverables(id,organization_id,project_id,task_id,code,name,planned_date,acceptance_criteria)
   VALUES(item,tenant,project,'a6b60000-0000-4000-8000-000000000010',first_code,'QA numérotation — ROLLBACK',current_date,'Contrôle de numérotation synthétique uniquement');
  END CASE;
  IF NOT EXISTS(SELECT 1 FROM public.project_audit_events WHERE entity_id=item AND actor_user_id=auth.uid()) THEN RAISE EXCEPTION 'AUDIT_EVENT_MISSING';END IF;
  -- A reserved but not inserted second reference must also remain consumed.
  IF public.next_project_code(tenant,y,alias)=second_code THEN RAISE EXCEPTION 'RESERVATION_REUSED';END IF;
  RAISE NOTICE 'PASS: % first %, next %, insert/audit/consumed reservation',entity,first_code,second_code;
 END LOOP;
 IF before_other IS DISTINCT FROM (SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY entity_type,year),'[]') FROM p6one_delivery.counters c WHERE organization_id=other) THEN RAISE EXCEPTION 'CROSS_TENANT_COUNTER_CHANGED';END IF;
 IF before_commerce IS DISTINCT FROM (SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY entity_type,year),'[]') FROM p6one_delivery.counters c WHERE organization_id=tenant AND entity_type NOT IN ('audit','risk','ncr','deliverable')) THEN RAISE EXCEPTION 'COMMERCE_PROJECT_COUNTER_CHANGED';END IF;
 -- Explicit custom policy, padding and NEVER reset exercise in isolated tenant.
 INSERT INTO p6one_delivery.number_policies(organization_id,entity_type,prefix,padding,reset_policy)
 VALUES(other,'audit','QA_AUD',8,'NEVER') ON CONFLICT(organization_id,entity_type) DO UPDATE SET prefix=EXCLUDED.prefix,padding=EXCLUDED.padding,reset_policy=EXCLUDED.reset_policy;
 first_code:=p6one_delivery.next_number(other,'audit');second_code:=p6one_delivery.next_number(other,'audit');
 IF first_code!~('^QA_AUD-'||y||'-[0-9]{8}$') OR first_code=second_code OR NOT EXISTS(SELECT 1 FROM p6one_delivery.counters WHERE organization_id=other AND entity_type='audit' AND year=0) THEN RAISE EXCEPTION 'POLICY_NOT_RESPECTED';END IF;
 -- Historical exact canonical identifier with no corresponding reservation.
 INSERT INTO public.project_audits(organization_id,project_id,audit_number,audit_date,auditor_name,status)
 VALUES(tenant,project,'AUDIT-'||y||'-900000',current_date,'Collision synthétique QA','planned');
 first_code:=public.next_project_code(tenant,y,'AUD');
 IF first_code<>'AUDIT-'||y||'-900001' THEN RAISE EXCEPTION 'HISTORICAL_COLLISION_NOT_SKIPPED %',first_code;END IF;
 RAISE NOTICE 'PASS: custom policy, NEVER, padding, tenant counters and historical collision';
END $test$;

-- Real authenticated-role guard tests; no identity, grant or RLS changes.
SET LOCAL ROLE authenticated;
DO $test$
DECLARE other uuid:='a5700000-0000-4000-8000-000000000002';result text;
BEGIN
 IF public.is_organization_member(other) THEN RAISE EXCEPTION 'CROSS_TENANT_FIXTURE_NOT_ISOLATED';END IF;
 BEGIN PERFORM public.next_project_code(other,extract(year FROM current_date)::integer,'AUD');RAISE EXCEPTION 'CROSS_TENANT_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 result:=public.next_project_code('a5700000-0000-4000-8000-000000000001',extract(year FROM current_date)::integer,'RISK');
 IF result NOT LIKE 'RISK-%' THEN RAISE EXCEPTION 'AUTHENTICATED_CANONICAL_BRIDGE_FAILED';END IF;
 BEGIN
  PERFORM public.p6_business_command('a5700000-0000-4000-8000-000000000001','CONFIGURE_NUMBERING',gen_random_uuid(),NULL,'{"entity":"audit","prefix":"NOCHANGE","padding":6,"reset":"ANNUAL"}'::jsonb,'QA rollback policy lock');
  RAISE EXCEPTION 'STARTED_NUMBERING_RECONFIGURED';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'NUMBERING_ALREADY_STARTED' THEN RAISE;END IF;END;
 RAISE NOTICE 'PASS: normal authenticated allocator, cross-tenant deny, frozen policy';
END $test$;
RESET ROLE;
DO $test$
DECLARE entity text;reference text;tenant uuid:='a5700000-0000-4000-8000-000000000001';
BEGIN
 FOREACH entity IN ARRAY ARRAY['opportunity','project','quote','order','contract','document'] LOOP
  reference:=p6one_delivery.next_number(tenant,entity);
  IF reference!~'^[A-Z]+-[0-9]{4}-[0-9]{6,}$' THEN RAISE EXCEPTION 'COMMERCE_PROJECT_FORMAT_REGRESSION %',reference;END IF;
 END LOOP;
 FOREACH entity IN ARRAY ARRAY['P','T','J','ACT'] LOOP
  reference:=public.next_project_code(tenant,extract(year FROM current_date)::integer,entity);
  IF reference!~('^'||entity||'-[0-9]{4}-[0-9]{4}$') THEN RAISE EXCEPTION 'LEGACY_UNRELATED_FORMAT_REGRESSION %',reference;END IF;
 END LOOP;
 RAISE NOTICE 'PASS: Commerce/Project canonical and P/T/J/ACT allocation regression';
END $test$;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims','{}',true);
DO $$ BEGIN
 BEGIN PERFORM public.next_project_code('a5700000-0000-4000-8000-000000000001',extract(year FROM current_date)::integer,'AUD');RAISE EXCEPTION 'ANONYMOUS_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 RAISE NOTICE 'PASS: anonymous denied by unchanged authority';
END $$;
RESET ROLE;
ROLLBACK TO SAVEPOINT numbering_recipe;
-- Functional schema rollback is possible without rewinding consumed counters.
SAVEPOINT functional_rollback;
DO $$ DECLARE r record;BEGIN
 FOR r IN SELECT * FROM qa_numbering_definitions WHERE signature IN ('next_project_code(uuid,integer,text)','p6one_delivery.next_number(uuid,text)','p6one_delivery.command(uuid,text,uuid,uuid,jsonb,text)') LOOP EXECUTE r.definition;END LOOP;
 IF EXISTS(SELECT 1 FROM qa_numbering_definitions WHERE definition IS DISTINCT FROM pg_get_functiondef(oid)) THEN RAISE EXCEPTION 'FUNCTIONAL_ROLLBACK_FAILED';END IF;
 RAISE NOTICE 'PASS: exact prior definitions restorable, no counter/reference rewind';
END $$;
ROLLBACK TO SAVEPOINT functional_rollback;
DO $$ BEGIN
 IF (SELECT state FROM qa_numbering_before) IS DISTINCT FROM pg_temp.quality_numbering_state() THEN RAISE EXCEPTION 'RECIPE_LEFT_DATA_OR_SECURITY_CHANGES';END IF;
 RAISE NOTICE 'PASS: recipe rolled back; all data, references, NOVA and security identical';
END $$;
