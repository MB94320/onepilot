\set ON_ERROR_STOP on
DO $$
BEGIN
 IF current_database()<>'p6one_pilotage_r16_synthetic' OR current_setting('server_version_num')::int NOT BETWEEN 170000 AND 179999
  OR inet_server_addr() IS NOT NULL OR to_regnamespace('auth') IS NOT NULL THEN
  RAISE EXCEPTION 'FRESH_ISOLATED_SYNTHETIC_DATABASE_REQUIRED';
 END IF;
END $$;
BEGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE anon NOLOGIN;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('test.actor',true),'')::uuid
$$;

-- Canonical authority is a fixture seam. It records independent decisions and
-- explicit project scope. The candidate's RLS, function and locks are real PG17.
CREATE TABLE public.test_permissions(actor uuid, tenant uuid, module text, permission text, scope text, entity uuid);
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT 'tenant',uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.test_permissions
  WHERE actor=auth.uid() AND tenant=$1 AND module=$2 AND permission=$3 AND scope=$4 AND entity IS NOT DISTINCT FROM $5
 )
$$;
CREATE TABLE public.pilotage_objectives (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, code text NOT NULL, target_value numeric(18,4),
 unit text, source_module text, source_entity_id uuid, archived_at timestamptz, UNIQUE(organization_id,id)
);
CREATE TABLE public.project_projects (id uuid PRIMARY KEY, organization_id uuid NOT NULL, archived_at timestamptz);
CREATE TABLE public.pilotage_objective_measurements (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, objective_id uuid NOT NULL, measured_on date NOT NULL,
 measured_value numeric(18,4) NOT NULL, target_value numeric(18,4), confidence_percent numeric(7,2) NOT NULL CHECK(confidence_percent BETWEEN 0 AND 100),
 source_module text, source_snapshot jsonb NOT NULL DEFAULT '{}', management_comment text,
 UNIQUE(organization_id,objective_id,measured_on), FOREIGN KEY(organization_id,objective_id) REFERENCES public.pilotage_objectives(organization_id,id)
);
CREATE TABLE public.canonical_audit_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_user_id uuid, organization_id uuid,
 action_key text NOT NULL, target_type text NOT NULL, target_id uuid, result text NOT NULL, metadata jsonb NOT NULL DEFAULT '{}',
 CONSTRAINT test_audit_available CHECK ((metadata->>'measured_on') IS DISTINCT FROM '2026-02-04')
);
ALTER TABLE public.pilotage_objectives ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pilotage_objective_measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_audit_events ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pilotage_objective_measurements TO authenticated;
GRANT INSERT ON public.canonical_audit_events TO authenticated;
GRANT USAGE ON SEQUENCE public.canonical_audit_events_id_seq TO authenticated;
CREATE POLICY test_existing_measurement_read ON public.pilotage_objective_measurements FOR SELECT TO authenticated USING (true);
CREATE POLICY test_existing_audit_insert ON public.canonical_audit_events FOR INSERT TO authenticated WITH CHECK (actor_user_id=auth.uid());

-- Invoke psql with -f so relative includes resolve from this fixture.
\ir ../../docs/p6one-v18/candidates/pilotage-objective-measurements-r16-candidate.sql

DO $$
DECLARE
 tenant constant uuid:='11111111-1111-4111-8111-111111111111';
 other_tenant constant uuid:='22222222-2222-4222-8222-222222222222';
 actor constant uuid:='33333333-3333-4333-8333-333333333333';
 reader constant uuid:='44444444-4444-4444-8444-444444444444';
 objective constant uuid:='55555555-5555-4555-8555-555555555555';
 foreign_objective constant uuid:='66666666-6666-4666-8666-666666666666';
 project constant uuid:='77777777-7777-4777-8777-777777777777';
 request constant uuid:='88888888-8888-4888-8888-888888888888';
 receipt jsonb;
BEGIN
 INSERT INTO public.project_projects(id,organization_id) VALUES(project,tenant);
 INSERT INTO public.pilotage_objectives(id,organization_id,code,target_value,unit,source_module,source_entity_id)
 VALUES(objective,tenant,'SYNTH-1',12.25,'h','projects',project),(foreign_objective,other_tenant,'SYNTH-2',42,'h',NULL,NULL);
 INSERT INTO public.test_permissions VALUES(actor,tenant,'pilotage','READ','tenant',NULL),
  (actor,tenant,'pilotage','WRITE','tenant',NULL),(reader,tenant,'pilotage','READ','tenant',NULL);

 PERFORM set_config('test.actor',reader::text,true);
 SET LOCAL ROLE authenticated;
 BEGIN
  PERFORM public.p6_record_pilotage_objective_measurement(tenant,objective,request,'2026-02-01',0,0,'SYNTH');
  RAISE EXCEPTION 'READER_WAS_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'PILOTAGE_MEASUREMENT_DENIED' THEN RAISE; END IF;
 END;
 IF has_table_privilege(current_user,'public.pilotage_objective_measurements','INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'DIRECT_WRITE_ACL'; END IF;
 PERFORM set_config('test.actor',actor::text,true);
 BEGIN
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,result)
  VALUES(actor,tenant,'PILOTAGE_OBJECTIVE_MEASUREMENT_RECORD','pilotage_objective_measurement','success');
  RAISE EXCEPTION 'RESERVED_AUDIT_ACTION_WAS_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM NOT LIKE '%row-level security%' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.p6_record_pilotage_objective_measurement(tenant,objective,request,'2026-02-01',0,0,'SYNTH');
  RAISE EXCEPTION 'PROJECT_SCOPE_WAS_IGNORED';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'PILOTAGE_MEASUREMENT_OBJECTIVE_NOT_VISIBLE' THEN RAISE; END IF;
 END;
 RESET ROLE;
 INSERT INTO public.test_permissions VALUES(actor,tenant,'projects','READ','project',project);

 SET LOCAL ROLE authenticated;
 BEGIN
  PERFORM public.p6_record_pilotage_objective_measurement(tenant,foreign_objective,request,'2026-02-01',0,0,'SYNTH');
  RAISE EXCEPTION 'FOREIGN_OBJECTIVE_WAS_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'PILOTAGE_MEASUREMENT_OBJECTIVE_NOT_VISIBLE' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.p6_record_pilotage_objective_measurement(tenant,objective,request,'2026-02-01',0.00001,0,'SYNTH');
  RAISE EXCEPTION 'INVALID_VALUE_WAS_ALLOWED';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'PILOTAGE_MEASUREMENT_INVALID' THEN RAISE; END IF;
 END;
 receipt:=public.p6_record_pilotage_objective_measurement(tenant,objective,request,'2026-02-01',0,0,' SYNTH ',' Note ');
 IF receipt IS DISTINCT FROM jsonb_build_object('id',request,'objectiveId',objective,'date','2026-02-01') THEN RAISE EXCEPTION 'INVALID_RECEIPT'; END IF;
 IF public.p6_record_pilotage_objective_measurement(tenant,objective,request,'2026-02-01',0,0,'SYNTH','Note') IS DISTINCT FROM receipt THEN RAISE EXCEPTION 'RETRY_CHANGED_RECEIPT'; END IF;
 BEGIN
  PERFORM public.p6_record_pilotage_objective_measurement(tenant,objective,request,'2026-02-01',1,0,'SYNTH','Note');
  RAISE EXCEPTION 'PAYLOAD_CHANGED_UNDER_SAME_REQUEST';
 EXCEPTION WHEN unique_violation THEN IF SQLERRM<>'PILOTAGE_MEASUREMENT_CONFLICT' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.p6_record_pilotage_objective_measurement(tenant,objective,gen_random_uuid(),'2026-02-01',1,0,'SYNTH');
  RAISE EXCEPTION 'DUPLICATE_DAY_WAS_ALLOWED';
 EXCEPTION WHEN unique_violation THEN IF SQLERRM<>'PILOTAGE_MEASUREMENT_CONFLICT' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.p6_record_pilotage_objective_measurement(tenant,objective,gen_random_uuid(),'2026-02-04',1,0,'SYNTH');
  RAISE EXCEPTION 'EXPECTED_AUDIT_FAILURE_MISSING';
 EXCEPTION WHEN check_violation THEN IF SQLERRM NOT LIKE '%test_audit_available%' THEN RAISE; END IF;
 END;
 RESET ROLE;

 IF (SELECT count(*) FROM public.pilotage_objective_measurements)<>1 OR NOT EXISTS (
  SELECT 1 FROM public.pilotage_objective_measurements
  WHERE id=request AND measured_value=0 AND confidence_percent=0 AND target_value=12.25 AND management_comment='Note'
   AND source_snapshot->>'reference'='SYNTH' AND source_snapshot->>'unit'='h' AND source_snapshot->>'actor_user_id'=actor::text
 ) THEN RAISE EXCEPTION 'MEASUREMENT_SOURCE_OR_ATOMICITY'; END IF;
 IF (SELECT count(*) FROM public.canonical_audit_events)<>1 OR NOT EXISTS (
  SELECT 1 FROM public.canonical_audit_events
  WHERE target_id=request AND actor_user_id=actor AND organization_id=tenant AND metadata->>'request_id'=request::text
 ) THEN RAISE EXCEPTION 'AUDIT_SOURCE_OR_ATOMICITY'; END IF;
 UPDATE public.pilotage_objectives SET archived_at=statement_timestamp() WHERE id=objective;
 SET LOCAL ROLE authenticated;
 BEGIN
  PERFORM public.p6_record_pilotage_objective_measurement(tenant,objective,gen_random_uuid(),'2026-02-05',1,0,'SYNTH');
  RAISE EXCEPTION 'ARCHIVED_OBJECTIVE_WAS_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'PILOTAGE_MEASUREMENT_OBJECTIVE_NOT_VISIBLE' THEN RAISE; END IF;
 END;
 RESET ROLE;
 DELETE FROM public.test_permissions p WHERE p.actor=auth.uid() AND p.permission='WRITE';
 SET LOCAL ROLE authenticated;
 BEGIN
  PERFORM public.p6_record_pilotage_objective_measurement(tenant,objective,request,'2026-02-01',0,0,'SYNTH','Note');
  RAISE EXCEPTION 'REVOKED_WRITE_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'PILOTAGE_MEASUREMENT_DENIED' THEN RAISE; END IF;
 END;
 RESET ROLE;
END $$;

\ir ../../docs/p6one-v18/candidates/pilotage-objective-measurements-r16-rollback.sql
DO $$
BEGIN
 IF to_regrole('p6_pilotage_measurement_writer') IS NOT NULL OR has_table_privilege('authenticated','public.pilotage_objective_measurements','INSERT,UPDATE,DELETE')
 OR (SELECT count(*) FROM public.pilotage_objective_measurements)<>1 OR (SELECT count(*) FROM public.canonical_audit_events)<>1 THEN
  RAISE EXCEPTION 'ROLLBACK_MUST_PRESERVE_HISTORY_WITHOUT_REOPENING_DIRECT_WRITE';
 END IF;
END $$;
ROLLBACK;
DO $$
BEGIN
 IF to_regclass('public.pilotage_objective_measurements') IS NOT NULL OR to_regclass('public.canonical_audit_events') IS NOT NULL
 OR to_regrole('p6_pilotage_measurement_writer') IS NOT NULL THEN RAISE EXCEPTION 'SYNTHETIC_ROLLBACK_INCOMPLETE'; END IF;
END $$;
\echo pilotage-objective-measurements: PG17 assertions and rollback passed
