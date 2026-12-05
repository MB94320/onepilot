\set ON_ERROR_STOP on
\ir project-governance-people-scope.test.pg.sql

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('fixture.uid',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('iss',current_setting('fixture.iss',true),'aal',current_setting('fixture.aal',true))
$$;
CREATE TABLE public.organization_members(
 organization_id uuid,user_id uuid,role text,status text,suspended_at timestamptz,revoked_at timestamptz,
 starts_at timestamptz,ends_at timestamptz,PRIMARY KEY(organization_id,user_id)
);
CREATE TABLE public.platform_subscriptions(
 organization_id uuid,plan_version_id uuid,is_current boolean,status text,starts_at timestamptz,ends_at timestamptz
);
CREATE TABLE public.canonical_plan_entitlements(plan_version_id uuid,entitlement_key text,enabled boolean);
ALTER TABLE public.project_projects ADD COLUMN code text NOT NULL DEFAULT 'QA-SCOPE',ADD COLUMN archived_at timestamptz;
ALTER TABLE public.project_tasks ADD COLUMN name text NOT NULL DEFAULT 'Synthetic task',ADD COLUMN start_date date NOT NULL DEFAULT '2026-12-01',
 ADD COLUMN due_date date NOT NULL DEFAULT '2026-12-20',ADD COLUMN planned_hours numeric NOT NULL DEFAULT 12;
ALTER TABLE public.hr_employees ADD COLUMN employment_status text NOT NULL DEFAULT 'active';
UPDATE public.hr_employees SET employment_status='departed' WHERE id='30000000-0000-4000-8000-000000000007';
INSERT INTO public.organization_members VALUES
 (:'tenant','20000000-0000-4000-8000-000000000011','manager','active',NULL,NULL,now()-interval '1 day',NULL),
 (:'tenant','20000000-0000-4000-8000-000000000012','external','active',NULL,NULL,now()-interval '1 day',NULL);
INSERT INTO public.platform_subscriptions VALUES (:'tenant','90000000-0000-4000-8000-000000000001',true,'active',now()-interval '1 day',now()+interval '1 hour');
INSERT INTO public.canonical_plan_entitlements VALUES ('90000000-0000-4000-8000-000000000001','module.projects',true);

CREATE FUNCTION p6one_delivery.guard(p_tenant uuid,p_module text,p_action text,p_scope text,p_scope_id uuid) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
 IF p_module<>'projects' OR p_scope<>'project' OR p_tenant::text IS DISTINCT FROM current_setting('fixture.tenant',true)
  OR p_scope_id::text IS DISTINCT FROM current_setting('fixture.project',true)
  OR (p_action<>'READ' AND p_action IS DISTINCT FROM current_setting('fixture.action',true))
 THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
END
$$;
CREATE FUNCTION p6one_delivery.governance_action_guard(uuid,uuid,text) RETURNS void
LANGUAGE plpgsql AS $$ BEGIN PERFORM p6one_delivery.guard($1,'projects',$3,'project',$2); END $$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1::text=current_setting('fixture.tenant',true) AND $2='resources' AND
  CASE $3 WHEN 'READ' THEN current_setting('fixture.rh_read',true)='yes'
   WHEN 'WRITE' THEN current_setting('fixture.rh_write',true)='yes'
   WHEN 'VALIDATE' THEN current_setting('fixture.rh_validate',true)='yes' ELSE false END
$$;

-- The three exact DEMO definitions used by the migration precondition.
DROP FUNCTION p6one_delivery.target_guard(uuid,text,uuid,text);
CREATE OR REPLACE FUNCTION p6one_delivery.target_guard(p_tenant uuid, p_type text, p_id uuid, p_permission text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE v uuid; BEGIN
 CASE p_type
 WHEN 'opportunity' THEN SELECT id INTO v FROM public.commercial_opportunities WHERE id=p_id AND organization_id=p_tenant;
 WHEN 'quote' THEN SELECT id INTO v FROM public.commercial_documents WHERE id=p_id AND organization_id=p_tenant AND document_type='quote';
 WHEN 'order' THEN SELECT id INTO v FROM public.commercial_documents WHERE id=p_id AND organization_id=p_tenant AND document_type='order';
 WHEN 'project' THEN SELECT id INTO v FROM public.project_projects WHERE id=p_id AND organization_id=p_tenant;
 WHEN 'deliverable' THEN SELECT project_id INTO v FROM public.project_deliverables WHERE id=p_id AND organization_id=p_tenant;
 ELSE RAISE EXCEPTION 'VALIDATION_ERROR'; END CASE;
 IF v IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_delivery.guard(p_tenant,CASE WHEN p_type IN ('project','deliverable') THEN 'projects' ELSE 'commerce' END,p_permission,
 CASE WHEN p_type IN ('project','deliverable') THEN 'project' ELSE 'tenant' END,CASE WHEN p_type IN ('project','deliverable') THEN v ELSE NULL END);
 END $function$;

CREATE OR REPLACE FUNCTION public.p6_project_record_detail(p_tenant uuid, p_project uuid)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO 'pg_catalog'
AS $function$ SELECT p6one_delivery.governance_detail($1,$2);$function$;

CREATE OR REPLACE FUNCTION p6one_delivery.governance_detail(p_tenant uuid, p_project uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE versions jsonb;can_write boolean:=false;can_approve boolean:=false;closure jsonb;unresolved boolean;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'READ');
 BEGIN PERFORM p6one_delivery.governance_action_guard(p_tenant,p_project,'WRITE');can_write:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM p6one_delivery.governance_action_guard(p_tenant,p_project,'APPROVE');can_approve:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 SELECT coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.kind,v.version DESC),'[]') INTO versions FROM p6one_delivery.project_governance_versions v WHERE organization_id=p_tenant AND project_id=p_project;
 SELECT jsonb_build_object('id',r.id,'decision',r.decision,'score',r.score,'createdAt',r.created_at,'reviewerId',r.reviewer_id,'fresh',r.economic_snapshot=p6one_delivery.project_gate_snapshot(p_tenant,p_project,'CLOSURE')) INTO closure
 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='project' AND r.target_id=p_project AND t.kind='CLOSURE' ORDER BY r.created_at DESC,r.revision DESC,r.id DESC LIMIT 1;
 unresolved:=p6one_delivery.project_closeout_unresolved(p_tenant,p_project);
 RETURN jsonb_build_object('projectRecordsV1',true,'canWrite',can_write,'canApprove',can_approve,'versions',versions,'currentSnapshot',p6one_delivery.governance_snapshot(p_tenant,p_project),
 'closeout',jsonb_build_object('review',closure,'unresolved',unresolved,'canClose',coalesce(closure->>'decision'='GO' AND (closure->>'fresh')::boolean AND NOT unresolved,false)),
 'people',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',concat_ws(' ',e.first_name,e.last_name)) ORDER BY e.last_name,e.first_name) FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.is_active AND NOT EXISTS (
   SELECT FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=auth.uid()
    AND m.role='external' AND m.status='active' AND m.revoked_at IS NULL AND m.suspended_at IS NULL
    AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
 ) AND e.id IN (
   SELECT links.person_id FROM public.project_projects p
   CROSS JOIN LATERAL (VALUES(p.project_manager_employee_id),(p.sponsor_employee_id)) links(person_id)
   WHERE p.organization_id=p_tenant AND p.id=p_project
   UNION
   SELECT t.assignee_employee_id FROM public.project_tasks t
   WHERE t.organization_id=p_tenant AND t.project_id=p_project AND t.archived_at IS NULL
   UNION
   SELECT a.employee_id FROM public.project_staffing_assignments a
   WHERE a.organization_id=p_tenant AND a.project_id=p_project
     AND a.assignment_status IN ('planned','confirmed','active','completed')
 )),'[]'),
 'actions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'code',a.code,'title',a.title,'status',a.status) ORDER BY a.code) FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id=p_project AND a.archived_at IS NULL),'[]'));
END $function$;


CREATE SCHEMA p6one_staffing_private;
CREATE SCHEMA p6one_admin;
CREATE TABLE p6one_admin.demo360_hr_unlinked_commands(organization_id uuid,employee_id uuid,request_id uuid);
CREATE TABLE public.project_staffing_needs(id uuid PRIMARY KEY,organization_id uuid,project_id uuid);
CREATE TABLE public.hr_employee_contracts(organization_id uuid,employee_id uuid,start_date date,end_date date,status text);
ALTER TABLE public.hr_employees ADD COLUMN arrival_date date,ADD COLUMN departure_date date;
ALTER TABLE public.project_staffing_assignments ADD COLUMN task_id uuid,ADD COLUMN staffing_need_id uuid,
 ADD COLUMN start_date date NOT NULL DEFAULT '2026-12-01',ADD COLUMN end_date date NOT NULL DEFAULT '2026-12-06',
 ADD COLUMN planned_hours numeric NOT NULL DEFAULT 12,ADD COLUMN allocation_percent numeric NOT NULL DEFAULT 0.3,
 ADD COLUMN assignment_reason text,ADD COLUMN updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 ADD COLUMN proposed_by_employee_id uuid,ADD COLUMN approved_by_employee_id uuid,ADD COLUMN planned_hourly_cost numeric;
ALTER TABLE public.project_staffing_assignments ENABLE ROW LEVEL SECURITY;
UPDATE public.project_staffing_assignments SET planned_hourly_cost=313 WHERE id='50000000-0000-4000-8000-000000000001';
INSERT INTO public.project_staffing_assignments(id,organization_id,project_id,employee_id,assignment_status)
VALUES ('50000000-0000-4000-8000-000000000010',:'foreign_tenant',:'other_project','30000000-0000-4000-8000-000000000006','planned');
INSERT INTO public.hr_employee_contracts VALUES
 (:'tenant','30000000-0000-4000-8000-000000000005','2026-11-01','2027-01-01','active');

CREATE OR REPLACE FUNCTION p6one_staffing_private.assert_assignment_resource()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF TG_RELID<>'public.project_staffing_assignments'::regclass OR TG_OP NOT IN ('INSERT','UPDATE') OR
     (auth.uid() IS NOT NULL AND NOT COALESCE(public.p6one_authorize(NEW.organization_id,'resources','WRITE'),false)) THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_STAFFING_PROJECTION_DENIED';
  END IF;
  IF NEW.organization_id<>'d3600000-0000-4000-8002-000000000000'::uuid OR NEW.project_id<>'0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid OR NOT EXISTS(SELECT FROM p6one_admin.demo360_hr_unlinked_commands k WHERE k.organization_id=NEW.organization_id AND k.employee_id=NEW.employee_id AND k.request_id='e20a30fd-6d29-4ee1-9365-3fe9d02f6aac'::uuid) THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_STAFFING_UNLINKED_SUBJECT_SCOPE_DENIED';
  END IF;
  -- The canonical invoker trigger independently rejects missing auth except for trusted maintenance.
  IF NOT EXISTS (SELECT FROM public.hr_employees e WHERE e.id=NEW.employee_id AND e.organization_id=NEW.organization_id) THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RESOURCE_REFERENCE_DENIED';
  END IF;
  IF EXISTS (
    SELECT FROM (VALUES(NEW.proposed_by_employee_id),(NEW.approved_by_employee_id)) AS actor(id)
    WHERE actor.id IS NOT NULL AND NOT EXISTS (
      SELECT FROM public.hr_employees e WHERE e.id=actor.id AND e.organization_id=NEW.organization_id)
  ) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ACTOR_REFERENCE_DENIED'; END IF;
  IF NEW.assignment_status NOT IN ('proposed','planned','confirmed','active') THEN RETURN NEW; END IF;
  IF NOT EXISTS (
    SELECT FROM public.hr_employees e WHERE e.id=NEW.employee_id AND e.organization_id=NEW.organization_id
      AND e.is_active AND e.employment_status IN ('preboarding','probation','active','notice_period')
      AND (e.arrival_date IS NULL OR e.arrival_date<=NEW.start_date)
      AND (e.departure_date IS NULL OR e.departure_date>=NEW.end_date)
  ) THEN RAISE EXCEPTION 'RH_RESOURCE_INELIGIBLE_FOR_ASSIGNMENT'; END IF;
  IF NOT EXISTS (
    SELECT FROM public.hr_employee_contracts c WHERE c.employee_id=NEW.employee_id AND c.organization_id=NEW.organization_id
      AND c.start_date<=NEW.start_date AND (c.end_date IS NULL OR c.end_date>=NEW.end_date)
      AND c.status IN ('active','signed','current','confirmed')
  ) THEN RAISE EXCEPTION 'RH_ASSIGNMENT_OUTSIDE_CONTRACT'; END IF;
  RETURN NEW;
END
$function$;
CREATE TRIGGER rh_assignment_boundary_resource BEFORE INSERT OR UPDATE ON public.project_staffing_assignments
 FOR EACH ROW EXECUTE FUNCTION p6one_staffing_private.assert_assignment_resource();
CREATE TABLE public.fixture_assignment_audit(id uuid, actor uuid,operation text);
CREATE FUNCTION public.fixture_assignment_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN INSERT INTO public.fixture_assignment_audit VALUES(NEW.id,auth.uid(),TG_OP); RETURN NEW; END
$$;
CREATE TRIGGER fixture_assignment_audit AFTER INSERT OR UPDATE ON public.project_staffing_assignments
 FOR EACH ROW EXECUTE FUNCTION public.fixture_assignment_audit();
CREATE FUNCTION public.fixture_assignment_stamp() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at=clock_timestamp();RETURN NEW;END
$$;
CREATE TRIGGER set_updated_at_project_staffing_assignments BEFORE UPDATE ON public.project_staffing_assignments
 FOR EACH ROW EXECUTE FUNCTION public.fixture_assignment_stamp();

\ir project-staffing-resource-scope.sql
SELECT public.fixture_assert(
 has_function_privilege('authenticated','public.p6_project_resource_scope(uuid,uuid,boolean)','EXECUTE') AND
 NOT has_function_privilege('anon','public.p6_project_resource_scope(uuid,uuid,boolean)','EXECUTE') AND
 NOT has_function_privilege('service_role','public.p6_project_resource_scope(uuid,uuid,boolean)','EXECUTE') AND
 (SELECT relrowsecurity FROM pg_class WHERE oid='public.hr_employees'::regclass),'scope RPC ACL and HR RLS');
SET ROLE authenticated;
SET fixture.uid='20000000-0000-4000-8000-000000000011';
SET fixture.iss='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.aal='aal2';
SET fixture.rh_read='yes';
SET fixture.rh_write='yes';
SET fixture.action='WRITE';
SELECT public.p6_project_resource_scope(:'tenant',:'project') AS base \gset
SELECT public.p6_project_resource_scope(:'tenant',:'project',true) AS editor \gset
SELECT public.fixture_assert(NOT (:'base'::jsonb ? 'assignablePeople') AND jsonb_array_length(:'base'::jsonb->'people')=4,
 'ordinary linked read never loads assignment options');
SELECT public.fixture_assert(
 (:'editor'::jsonb-ARRAY['assignablePeople','assignmentRows','assignmentAuthority','canConfirmAssignment'])=:'base'::jsonb AND jsonb_array_length(:'editor'::jsonb->'assignablePeople')=5
 AND (:'editor'::jsonb->'assignablePeople') @> '[{"id":"30000000-0000-4000-8000-000000000005","name":"Person 5"}]'
 AND NOT EXISTS(SELECT FROM jsonb_array_elements(:'editor'::jsonb->'assignablePeople') q
   WHERE q-ARRAY['id','name']<>'{}'::jsonb),'editor can choose a legitimate unassigned resource with only id and name');
SET fixture.rh_read='no';
SELECT public.fixture_assert((public.p6_project_resource_scope(:'tenant',:'project',true)-'assignmentAuthority')=:'base'::jsonb,'RH READ is necessary');
SET fixture.rh_read='yes';
SET fixture.rh_write='no';
SELECT public.fixture_assert((public.p6_project_resource_scope(:'tenant',:'project',true)-'assignmentAuthority')=:'base'::jsonb,'existing RH assignment writer authority is necessary');
SET fixture.rh_write='yes';
SET fixture.action='APPROVE';
SELECT public.fixture_assert((public.p6_project_resource_scope(:'tenant',:'project',true)-'assignmentAuthority')=:'base'::jsonb,'project approval alone cannot allocate a resource');
SET fixture.action='WRITE';
SET fixture.aal='aal1';
SELECT public.fixture_assert((public.p6_project_resource_scope(:'tenant',:'project',true)-'assignmentAuthority')=:'base'::jsonb,'AAL1 linked read only');
SET fixture.aal='aal2';
SET fixture.uid='20000000-0000-4000-8000-000000000012';
SELECT public.fixture_assert(
 NOT(public.p6_project_resource_scope(:'tenant',:'project',true)?'assignablePeople') AND
 public.p6_project_resource_scope(:'tenant',:'project',true)->'people'='[]'::jsonb,'external confidentiality preserved');
SET fixture.uid='20000000-0000-4000-8000-000000000011';
DO $$
BEGIN
 BEGIN PERFORM public.p6_project_resource_scope('10000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000001',true); RAISE EXCEPTION 'cross-company scope';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.p6_project_resource_scope('10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002',true); RAISE EXCEPTION 'other project scope';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$$;

SELECT public.fixture_assert(
 NOT('[]'::jsonb=:'editor'::jsonb->'assignmentRows') AND NOT EXISTS(
  SELECT FROM jsonb_array_elements(:'editor'::jsonb->'assignmentRows') a WHERE a ? 'planned_hourly_cost'
 ),'editor reads safe assignment fields without cost columns');
DO $$
DECLARE
 nexa constant uuid:='10000000-0000-4000-8000-000000000001';
 project constant uuid:='20000000-0000-4000-8000-000000000001';
 task constant uuid:='40000000-0000-4000-8000-000000000001';
 actor constant uuid:='30000000-0000-4000-8000-000000000005';
 attempt constant uuid:='50000000-0000-4000-8000-000000000010';
 assignment uuid;
 wrong_id uuid;
 receipt jsonb;
 stamp timestamptz;
BEGIN
 receipt:=public.p6_project_staffing_assignment_write(nexa,project,attempt,NULL,task,actor,NULL,'2026-12-02','2026-12-05',8,0.3,'Synthetic assignment');
 assignment:=(receipt->>'id')::uuid;
 IF assignment=attempt OR receipt IS DISTINCT FROM jsonb_build_object('id',assignment,'organization_id',nexa,'project_id',project,'status','planned')
 THEN RAISE EXCEPTION 'exact tenant/project-scoped receipt missing'; END IF;
 IF public.p6_project_staffing_assignment_write(nexa,project,attempt,NULL,task,actor,NULL,'2026-12-02','2026-12-05',8,0.3,'Synthetic assignment') IS DISTINCT FROM receipt
 THEN RAISE EXCEPTION 'idempotent retry receipt drift'; END IF;
 SELECT (a->>'updated_at')::timestamptz INTO STRICT stamp FROM jsonb_array_elements(public.p6_project_resource_scope(nexa,project,true)->'assignmentRows') a
 WHERE a->>'id'=assignment::text;
 PERFORM public.p6_project_staffing_assignment_write(nexa,project,assignment,stamp,task,actor,NULL,'2026-12-02','2026-12-05',10,0.3,'Synthetic adjustment');
 BEGIN PERFORM public.p6_project_staffing_assignment_write(nexa,project,assignment,stamp,task,actor,NULL,'2026-12-02','2026-12-05',7,0.3,'Stale adjustment');
  RAISE EXCEPTION 'stale assignment overwritten'; EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'PROJECT_STAFFING_CONFLICT' THEN RAISE; END IF; END;
 BEGIN PERFORM public.p6_project_staffing_assignment_write(nexa,project,gen_random_uuid(),NULL,task,
  '30000000-0000-4000-8000-000000000006',NULL,'2026-12-02','2026-12-05',8,0.3,'Foreign person');
  RAISE EXCEPTION 'foreign resource accepted'; EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'PROJECT_STAFFING_REFERENCE_DENIED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.p6_project_staffing_assignment_write(nexa,project,gen_random_uuid(),NULL,task,
  '30000000-0000-4000-8000-000000000004',NULL,'2026-12-02','2026-12-05',8,0.3,'Missing contract');
  RAISE EXCEPTION 'missing contract accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'RH_ASSIGNMENT_OUTSIDE_CONTRACT' THEN RAISE; END IF; END;
 FOREACH wrong_id IN ARRAY ARRAY[attempt,gen_random_uuid()] LOOP
  BEGIN PERFORM public.p6_project_staffing_assignment_write(nexa,project,wrong_id,stamp,task,actor,NULL,'2026-12-02','2026-12-05',8,0.3,'Wrong reference');
   RAISE EXCEPTION 'unknown assignment overwritten';
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'PROJECT_STAFFING_CONFLICT' THEN RAISE; END IF; END;
 END LOOP;
 SELECT (a->>'updated_at')::timestamptz INTO STRICT stamp FROM jsonb_array_elements(public.p6_project_resource_scope(nexa,project,true)->'assignmentRows') a
 WHERE a->>'id'=assignment::text;
 BEGIN PERFORM public.p6_project_staffing_assignment_write(nexa,project,assignment,stamp,task,actor,NULL,'2026-12-02','2026-12-05',10,0.3,'Synthetic adjustment',true);
  RAISE EXCEPTION 'WRITE improperly confirmed assignment';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'PROJECT_STAFFING_VALIDATION_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.rh_validate','yes',false);
 IF public.p6_project_resource_scope(nexa,project,true)->>'canConfirmAssignment' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Validated actor not shown the confirmation'; END IF;
 IF public.p6_project_staffing_assignment_write(nexa,project,assignment,stamp,task,actor,NULL,'2026-12-02','2026-12-05',10,0.3,'Synthetic adjustment',true)->>'status'
  IS DISTINCT FROM 'confirmed' THEN RAISE EXCEPTION 'valid confirmation failed'; END IF;
 IF NOT ((public.p6_project_resource_scope(nexa,project,true)->'assignmentRows')
  @> jsonb_build_array(jsonb_build_object('id',assignment,'assignment_status','confirmed')))
 THEN RAISE EXCEPTION 'confirmed state not reread'; END IF;
 PERFORM set_config('fixture.rh_read','no',false);
 BEGIN PERFORM public.p6_project_staffing_assignment_write(nexa,project,gen_random_uuid(),NULL,task,actor,NULL,'2026-12-02','2026-12-05',8,0.3,'No RH read');
  RAISE EXCEPTION 'missing RH READ accepted'; EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'PROJECT_RESOURCE_SCOPE_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.rh_read','yes',false);
END
$$;

SELECT public.p6_project_record_detail(:'tenant',:'project')->'people' AS expected_rollback \gset
RESET ROLE;

\ir project-staffing-resource-scope-rollback.sql
SET ROLE authenticated;
SELECT public.fixture_assert(
 public.p6_project_record_detail(:'tenant',:'project')->'people'=:'expected_rollback'::jsonb,
 'rollback preserves exact legacy linked projection');
RESET ROLE;
SELECT public.fixture_assert(to_regprocedure('public.p6_project_resource_scope(uuid,uuid,boolean)') IS NULL
 AND md5((SELECT prosrc FROM pg_proc WHERE oid='p6one_staffing_private.assert_assignment_resource()'::regprocedure))='83e73d8aa54d9ac9dbcbb8eb68037ba7'
 AND (SELECT count(*) FROM public.project_staffing_assignments)=6
 AND (SELECT count(*) FROM public.fixture_assignment_audit WHERE actor='20000000-0000-4000-8000-000000000011')=3,
 'rollback preserves all assignments and audit and restores the trigger');
\echo PROJECT_STAFFING_RESOURCE_SCOPE_PASS
