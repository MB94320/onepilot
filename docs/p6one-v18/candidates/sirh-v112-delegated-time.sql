BEGIN;
SET LOCAL p6one.rh_demo_ref='rstazhtzkfftspusooqc';
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
SET LOCAL search_path=pg_catalog;

DO $target$
DECLARE
 expected_project constant text:='rstazhtzkfftspusooqc';
 expected_issuer constant text:='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
 expected_extended_source constant text:='6953d7815f2aefe54e8794647275e433';
BEGIN
 IF current_setting('server_version_num') IS DISTINCT FROM '170012'
    OR position('aarch64' in version())=0
    OR current_database() IS DISTINCT FROM 'postgres'
    OR current_setting('p6one.rh_demo_ref',true) IS DISTINCT FROM expected_project
 THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_DEMO_TARGET_MISMATCH'; END IF;

 IF NOT EXISTS (
   SELECT FROM pg_proc p
   WHERE p.oid=to_regprocedure('public.create_hr_employee_with_contract(jsonb,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text)')
     AND p.prokind='f' AND p.pronargs=52
     AND position(expected_issuer in p.prosrc)>0
     AND md5(btrim(replace(p.prosrc,chr(13),'')))=expected_extended_source
 ) OR EXISTS (
  SELECT FROM (VALUES
   ('d3600000-0000-4000-8001-000000000000'::uuid,'asteria-industries'),
   ('d3600000-0000-4000-8002-000000000000'::uuid,'nexa-conseil'),
   ('d3600000-0000-4000-8003-000000000000'::uuid,'orion-freelance')
  ) expected(id,slug)
  LEFT JOIN public.organizations o ON (o.id,o.slug)=(expected.id,expected.slug)
  WHERE o.id IS NULL
 ) THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_DEMO_ANCHOR_MISMATCH'; END IF;
END
$target$;

-- The candidate scripts independently compare this setting with current_database().
-- The connector must also explicitly select the independently observed project ref.
SET LOCAL p6one.rh_apply_target='postgres';

SET LOCAL search_path=public,pg_catalog;

DO $source$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('public.p6one_hr_can_decide_time(uuid,uuid,uuid)','03250d1eb3fa42e959f87bf1d044015d'),
   ('public.p6one_hr_canonical_time_boundary()','2b424bb935dce2da5fa5d4b64a730729'),
   ('public.p6one_hr_decide_time_entries(uuid,jsonb,text,text,uuid)','c1c31bed1dfeb7764dd35252ce67d7bc'),
   ('public.p6one_hr_save_time_entries(uuid,jsonb)','f230346e2a91717e3365901ed17d47a1'),
   ('public.p6one_hr_time_audit()','6c22831124a61253a6e223c1255c54b2'),
   ('public.p6one_hr_time_transition_guard()','a46ad142ec6a7163c8501202adf443b9')
  ) expected(signature,body)
  LEFT JOIN pg_proc p ON p.oid=to_regprocedure(expected.signature)
  WHERE md5(replace(p.prosrc,chr(13),'')) IS DISTINCT FROM expected.body
 ) THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_DEMO_TIME_CONTRACT_DRIFT'; END IF;
 IF EXISTS (
  SELECT FROM (VALUES
   ('rh_time_scoped_select_v112','c02babc0488c1acbf4e5a9a6a5535b8d',NULL),
   ('rh_time_scoped_update_v112','2377bb1f6354bbe8d12a22ef894649ea','6c89541e5187980b813bdc8234f9a754'),
   ('rh_time_self_insert_v112',NULL,'a27d7c2394ea4a6fcfaa4913ab792eff')
  ) expected(policy,qual,check_expr)
  LEFT JOIN pg_policy p ON p.polname=expected.policy
    AND p.polrelid='public.hr_time_activity_entries'::regclass
  WHERE p.oid IS NULL
   OR md5(pg_get_expr(p.polqual,p.polrelid)) IS DISTINCT FROM expected.qual
   OR md5(pg_get_expr(p.polwithcheck,p.polrelid)) IS DISTINCT FROM expected.check_expr
 ) THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_DEMO_POLICY_DRIFT'; END IF;
END
$source$;

SET LOCAL lock_timeout='5s';
SET LOCAL search_path=pg_catalog;

DO $check$
BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database()
  OR to_regprocedure('public.p6one_hr_save_time_entries(uuid,jsonb)') IS NULL
  OR to_regprocedure('p6one_finance_closure.assert_project_period_open(uuid,date,date)') IS NULL
  OR to_regclass('p6one_finance_closure.journal_tenant_fences') IS NULL
  OR NOT EXISTS (
   SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.p6one_hr_save_time_entries(uuid,jsonb)')
    AND NOT p.prosecdef AND p.proowner='postgres'::regrole AND position('RH_TIME_CONCURRENT_UPDATE' in p.prosrc)>0
  ) OR NOT EXISTS (
   SELECT FROM pg_trigger t WHERE t.tgrelid='public.hr_time_activity_entries'::regclass
    AND t.tgname='rh_canonical_time_boundary' AND t.tgenabled IN ('O','A')
  ) OR NOT EXISTS (
   SELECT FROM pg_trigger t WHERE t.tgrelid='public.hr_time_activity_entries'::regclass
    AND t.tgname='rh_canonical_time_audit' AND t.tgenabled IN ('O','A')
  )
 THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_PREREQUISITE_DRIFT'; END IF;
END
$check$;

CREATE SCHEMA p6one_hr_time_delegation AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA p6one_hr_time_delegation FROM PUBLIC,anon,authenticated,service_role;

-- Store attribution and the idempotency receipt. Hours/cost remain in canonical Time.
CREATE TABLE p6one_hr_time_delegation.origin (
 entry_id uuid PRIMARY KEY REFERENCES public.hr_time_activity_entries(id),
 organization_id uuid NOT NULL,
 employee_id uuid NOT NULL,
 subject_user_id uuid NOT NULL,
 creator_user_id uuid NOT NULL CHECK (creator_user_id<>subject_user_id),
 request_hash bytea NOT NULL CHECK (octet_length(request_hash)=32)
);
ALTER TABLE p6one_hr_time_delegation.origin ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_hr_time_delegation.origin FROM PUBLIC,anon,authenticated,service_role;

-- A platform-wide ALLOW does not establish a role, licence or scoped grant.
-- Accept a Founder only when the canonical decision can prove business authority.
CREATE FUNCTION p6one_hr_time_delegation.business_authorized(
 p_org uuid,p_module text,p_permission text,p_scope text DEFAULT 'tenant',p_target uuid DEFAULT NULL
) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 SELECT (decision->>'allowed'='true' AND decision->>'source' IN ('role','grant')) IS TRUE
 FROM (SELECT public.p6one_authorization_decision(p_org,p_module,p_permission,p_scope,p_target) AS decision) source
$fn$;
REVOKE ALL ON FUNCTION p6one_hr_time_delegation.business_authorized(uuid,text,text,text,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

-- The existing journal close command obtains a conflicting row lock by upsert.
-- Refuse an absent fence rather than create a Finance record or assume an open month.
CREATE FUNCTION p6one_hr_time_delegation.assert_open(p_org uuid,p_day date)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
BEGIN
 PERFORM 1 FROM p6one_finance_closure.journal_tenant_fences f WHERE f.organization_id=p_org FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RH_TIME_PERIOD_UNVERIFIED' USING ERRCODE='PT409'; END IF;
 PERFORM p6one_finance_closure.assert_project_period_open(p_org,p_day,p_day);
END
$fn$;
REVOKE ALL ON FUNCTION p6one_hr_time_delegation.assert_open(uuid,date)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_hr_time_delegation.guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $fn$
DECLARE creator uuid; intended_subject uuid; actor uuid:=auth.uid();
BEGIN
 SELECT o.creator_user_id,o.subject_user_id INTO creator,intended_subject
 FROM p6one_hr_time_delegation.origin o WHERE o.entry_id=OLD.id
  AND (o.organization_id,o.employee_id)=(OLD.organization_id,OLD.employee_id);
 IF NOT FOUND THEN
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
 END IF;
 IF TG_OP='DELETE' OR actor IS NULL OR actor=creator
   OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR (auth.jwt()->>'role') IS DISTINCT FROM 'authenticated'
   OR p6one_hr_time_delegation.business_authorized(OLD.organization_id,'resources','READ') IS NOT TRUE
   OR p6one_hr_time_delegation.business_authorized(OLD.organization_id,'resources','WRITE') IS NOT TRUE THEN
  RAISE EXCEPTION 'RH_TIME_DELEGATION_DENIED' USING ERRCODE='42501';
 END IF;
 IF (NEW.activity_date,NEW.employee_id,NEW.organization_id,NEW.created_by)
    IS DISTINCT FROM (OLD.activity_date,OLD.employee_id,OLD.organization_id,OLD.created_by) THEN
  RAISE EXCEPTION 'RH_TIME_DELEGATION_IDENTITY_IMMUTABLE' USING ERRCODE='42501';
 END IF;
 IF NEW.validation_manager_status IN ('approved','rejected')
    AND NEW.validation_manager_status IS DISTINCT FROM OLD.validation_manager_status THEN
  IF actor=intended_subject OR
     p6one_hr_time_delegation.business_authorized(OLD.organization_id,'resources','VALIDATE') IS NOT TRUE THEN
   RAISE EXCEPTION 'RH_TIME_DELEGATION_INDEPENDENT_DECISION_REQUIRED' USING ERRCODE='42501';
  END IF;
 ELSIF OLD.status IN ('draft','rejected') AND NEW.status='submitted' AND actor<>intended_subject THEN
  RAISE EXCEPTION 'RH_TIME_DELEGATION_SUBJECT_REQUIRED' USING ERRCODE='42501';
 ELSIF OLD.status='draft' AND actor<>intended_subject THEN
  RAISE EXCEPTION 'RH_TIME_DELEGATION_SUBJECT_REQUIRED' USING ERRCODE='42501';
 END IF;
 IF NEW.canonical_project_id IS NULL OR
   p6one_hr_time_delegation.business_authorized(OLD.organization_id,'projects','READ','project',OLD.canonical_project_id) IS NOT TRUE OR
   (NEW.canonical_project_id IS DISTINCT FROM OLD.canonical_project_id
    AND p6one_hr_time_delegation.business_authorized(OLD.organization_id,'projects','READ','project',NEW.canonical_project_id) IS NOT TRUE) THEN
  RAISE EXCEPTION 'RH_TIME_DELEGATION_DENIED' USING ERRCODE='42501';
 END IF;
 PERFORM p6one_hr_time_delegation.assert_open(OLD.organization_id,OLD.activity_date);
 RETURN NEW;
END
$fn$;
ALTER FUNCTION p6one_hr_time_delegation.guard() OWNER TO postgres;
REVOKE ALL ON FUNCTION p6one_hr_time_delegation.guard() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER p6one_hr_delegated_time_guard BEFORE UPDATE OR DELETE ON public.hr_time_activity_entries
 FOR EACH ROW EXECUTE FUNCTION p6one_hr_time_delegation.guard();

CREATE FUNCTION public.p6one_hr_create_delegated_time_draft(
 p_org uuid,p_employee uuid,p_project uuid,p_day date,p_command uuid,p_hours jsonb,p_reason text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $fn$
DECLARE
 actor uuid:=auth.uid();
 subject uuid;
 project record;
 receipt record;
 contract_id uuid;
 recorded_count bigint;
 primary_count bigint;
 result uuid[];
 category text;
 duration numeric;
 total numeric:=0;
 categories constant text[]:=ARRAY[
  'avv_hours','management_hours','production_hours','rework_hours','training_hours','intercontract_hours'
 ];
 reason text:=nullif(btrim(p_reason),'');
 v_request_hash bytea;
BEGIN
 IF actor IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR (auth.jwt()->>'role') IS DISTINCT FROM 'authenticated'
    OR p_org IS NULL OR p_employee IS NULL OR p_project IS NULL OR p_command IS NULL
    OR p6one_hr_time_delegation.business_authorized(p_org,'resources','READ') IS NOT TRUE
    OR p6one_hr_time_delegation.business_authorized(p_org,'resources','WRITE') IS NOT TRUE
    OR p6one_hr_time_delegation.business_authorized(p_org,'projects','READ','project',p_project) IS NOT TRUE
    OR NOT EXISTS (
      SELECT FROM public.organization_members m WHERE m.organization_id=p_org AND m.user_id=actor
        AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
        AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
    )
 THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_DENIED' USING ERRCODE='42501'; END IF;

 SELECT employee.user_id INTO subject
 FROM public.hr_employees employee
 JOIN public.hr_employees manager
   ON (manager.organization_id,manager.id)=(employee.organization_id,employee.manager_employee_id)
 WHERE (employee.organization_id,employee.id)=(p_org,p_employee)
   AND manager.user_id=actor AND manager.is_active AND manager.id<>employee.id
   AND employee.user_id IS NOT NULL AND employee.user_id<>actor
   AND EXISTS (
    SELECT FROM public.organization_members m WHERE m.organization_id=p_org AND m.user_id=employee.user_id
      AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
      AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
   )
 FOR SHARE OF employee,manager;
 IF NOT FOUND THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_DENIED' USING ERRCODE='42501'; END IF;

 SELECT p.code,p.name,p.status,p.start_date,p.end_date INTO project
 FROM public.project_projects p
 WHERE (p.organization_id,p.id)=(p_org,p_project) AND p.archived_at IS NULL
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_DENIED' USING ERRCODE='42501'; END IF;
 IF p_day IS NULL OR NOT isfinite(p_day) OR p_day>=current_date OR reason IS NULL OR length(reason)>2000
  OR jsonb_typeof(p_hours) IS DISTINCT FROM 'object'
 THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_INVALID_INPUT' USING ERRCODE='22023'; END IF;
 IF EXISTS (SELECT FROM jsonb_object_keys(p_hours) key WHERE NOT key=ANY(categories)) THEN
  RAISE EXCEPTION 'RH_TIME_DELEGATION_INVALID_INPUT' USING ERRCODE='22023';
 END IF;
 FOREACH category IN ARRAY categories LOOP
  IF jsonb_typeof(p_hours->category) IS DISTINCT FROM 'number' THEN
   RAISE EXCEPTION 'RH_TIME_DELEGATION_INVALID_INPUT' USING ERRCODE='22023';
  END IF;
  duration:=(p_hours->>category)::numeric;
  IF duration<0 OR duration>24 THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_INVALID_INPUT' USING ERRCODE='22023'; END IF;
  total:=total+duration;
 END LOOP;
 IF total<=0 OR total>24 THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_INVALID_INPUT' USING ERRCODE='22023'; END IF;

 PERFORM p6one_hr_time_delegation.assert_open(p_org,p_day);
 IF project.status IS NULL OR project.status IN ('closed','completed','cancelled','archived')
  OR (project.start_date IS NOT NULL AND p_day<project.start_date)
  OR (project.end_date IS NOT NULL AND p_day>project.end_date)
  OR NOT EXISTS (
   SELECT FROM public.project_staffing_assignments a
   WHERE (a.organization_id,a.project_id,a.employee_id)=(p_org,p_project,p_employee)
     AND a.assignment_status IN ('planned','confirmed','active') AND a.start_date<=p_day
     AND (a.end_date IS NULL OR a.end_date>=p_day)
  )
 THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_PERIOD_DENIED' USING ERRCODE='PT409'; END IF;

 WITH eligible AS MATERIALIZED (
  SELECT c.id,c.is_primary FROM public.hr_employee_contracts c
  WHERE (c.organization_id,c.employee_id)=(p_org,p_employee)
   AND c.status IN ('active','signed','current','confirmed') AND c.start_date<=p_day
   AND (c.end_date IS NULL OR c.end_date>=p_day)
  ORDER BY c.id FOR SHARE
 )
 SELECT count(*),count(*) FILTER(WHERE is_primary),
   (array_agg(id ORDER BY is_primary DESC NULLS LAST,id))[1]
 INTO recorded_count,primary_count,contract_id FROM eligible;
 IF NOT (primary_count=1 OR (primary_count=0 AND recorded_count=1)) THEN
  RAISE EXCEPTION 'RH_TIME_DELEGATION_CONTRACT_UNVERIFIED' USING ERRCODE='PT409';
 END IF;

 -- Acquire the exact canonical command lock. The RPC, canonical row trigger
 -- and existing audit remain the only mechanisms that write a Time entry.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_org::text||p_command::text,0));
 v_request_hash:=sha256(convert_to(jsonb_build_object('project',p_project,'date',p_day,'hours',p_hours,'reason',reason)::text,'UTF8'));
 SELECT o.request_hash,o.creator_user_id,o.subject_user_id INTO receipt
 FROM p6one_hr_time_delegation.origin o
 WHERE (o.entry_id,o.organization_id,o.employee_id)=(p_command,p_org,p_employee);
 IF FOUND THEN
  IF receipt.request_hash IS NOT DISTINCT FROM v_request_hash AND receipt.creator_user_id=actor AND receipt.subject_user_id=subject THEN RETURN p_command; END IF;
  RAISE EXCEPTION 'RH_TIME_DELEGATION_COMMAND_CONFLICT' USING ERRCODE='PT409';
 END IF;
 IF EXISTS (SELECT FROM public.hr_time_activity_entries t WHERE (t.organization_id,t.id)=(p_org,p_command)) THEN
  RAISE EXCEPTION 'RH_TIME_DELEGATION_COMMAND_CONFLICT' USING ERRCODE='PT409';
 END IF;
 BEGIN
  result:=public.p6one_hr_save_time_entries(p_org,jsonb_build_array(jsonb_build_object(
    'id',p_command,'values',p_hours||jsonb_build_object(
     'employee_id',p_employee,'canonical_project_id',p_project,'activity_date',p_day,'activity_type','project',
     'project_number',project.code,'project_designation',project.name,'project_status',project.status,
     'project_start_date',project.start_date,'project_end_date',project.end_date,
     'total_hours',total,'comments',reason,'status','draft','validation_manager_status','draft'
   ))));
 EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'RH_TIME_DELEGATION_COMMAND_CONFLICT' USING ERRCODE='PT409';
 END;
 IF result IS DISTINCT FROM ARRAY[p_command] OR NOT EXISTS (
  SELECT FROM public.hr_time_activity_entries t WHERE (t.organization_id,t.id,t.employee_id)=(p_org,p_command,p_employee)
   AND t.created_by=actor AND t.cost_contract_id=contract_id AND t.status='draft' AND t.validation_manager_status='draft'
   AND t.submitted_at IS NULL AND t.manager_validated_at IS NULL AND t.archived_at IS NULL
 ) THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_READBACK_FAILED' USING ERRCODE='PT409'; END IF;

 INSERT INTO p6one_hr_time_delegation.origin VALUES (p_command,p_org,p_employee,subject,actor,v_request_hash);
 RETURN p_command;
END
$fn$;
ALTER FUNCTION public.p6one_hr_create_delegated_time_draft(uuid,uuid,uuid,date,uuid,jsonb,text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_create_delegated_time_draft(uuid,uuid,uuid,date,uuid,jsonb,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_create_delegated_time_draft(uuid,uuid,uuid,date,uuid,jsonb,text) TO authenticated;
NOTIFY pgrst,'reload schema';

SET LOCAL lock_timeout='5s';
SET LOCAL search_path=pg_catalog;

DO $check$
BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database()
  OR to_regprocedure('public.p6one_hr_create_delegated_time_draft(uuid,uuid,uuid,date,uuid,jsonb,text)') IS NULL
  OR to_regprocedure('p6one_hr_time_delegation.business_authorized(uuid,text,text,text,uuid)') IS NULL
  OR to_regprocedure('p6one_finance_closure.assert_project_period_open(uuid,date,date)') IS NULL
  OR to_regclass('p6one_finance_closure.journal_tenant_fences') IS NULL
 THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_PREFLIGHT_PREREQUISITE_DRIFT'; END IF;
END
$check$;

-- Boolean-only preflight. Existing Times permissions remain the source of the
-- selector labels. Canonical mutation still acquires locks and verifies again.
CREATE FUNCTION public.p6one_hr_delegated_time_preflight(
 p_org uuid,p_employee uuid DEFAULT NULL,p_project uuid DEFAULT NULL,p_day date DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $fn$
DECLARE actor uuid:=auth.uid(); contract_count bigint; primary_count bigint;
BEGIN
 IF actor IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR (auth.jwt()->>'role') IS DISTINCT FROM 'authenticated'
    OR p_org IS NULL
    OR p6one_hr_time_delegation.business_authorized(p_org,'resources','READ') IS NOT TRUE
    OR p6one_hr_time_delegation.business_authorized(p_org,'resources','WRITE') IS NOT TRUE
    OR NOT EXISTS (
      SELECT FROM public.organization_members m WHERE m.organization_id=p_org AND m.user_id=actor
        AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
        AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
    )
    OR NOT EXISTS (
      SELECT FROM public.hr_employees employee
      JOIN public.hr_employees manager
        ON (manager.organization_id,manager.id)=(employee.organization_id,employee.manager_employee_id)
      JOIN public.organization_members membership
        ON (membership.organization_id,membership.user_id)=(employee.organization_id,employee.user_id)
      WHERE employee.organization_id=p_org AND (p_employee IS NULL OR employee.id=p_employee)
        AND manager.user_id=actor AND manager.is_active AND manager.id<>employee.id AND employee.user_id<>actor
        AND membership.status='active' AND membership.suspended_at IS NULL AND membership.revoked_at IS NULL
        AND membership.starts_at<=statement_timestamp() AND (membership.ends_at IS NULL OR membership.ends_at>statement_timestamp())
    )
 THEN RETURN false; END IF;
 IF p_employee IS NULL AND p_project IS NULL AND p_day IS NULL THEN RETURN true; END IF;
 IF p_employee IS NULL OR p_project IS NULL OR p_day IS NULL OR NOT isfinite(p_day) OR p_day>=current_date OR
  p6one_hr_time_delegation.business_authorized(p_org,'projects','READ','project',p_project) IS NOT TRUE OR
  NOT EXISTS (SELECT FROM p6one_finance_closure.journal_tenant_fences f WHERE f.organization_id=p_org) OR
  NOT EXISTS (
    SELECT FROM public.project_projects p JOIN public.project_staffing_assignments a
      ON (a.organization_id,a.project_id)=(p.organization_id,p.id)
    WHERE (p.organization_id,p.id,a.employee_id)=(p_org,p_project,p_employee)
      AND p.archived_at IS NULL AND p.status NOT IN ('closed','completed','cancelled','archived')
      AND (p.start_date IS NULL OR p_day>=p.start_date) AND (p.end_date IS NULL OR p_day<=p.end_date)
      AND a.assignment_status IN ('planned','confirmed','active') AND a.start_date<=p_day
      AND (a.end_date IS NULL OR a.end_date>=p_day)
  )
 THEN RETURN false; END IF;

 PERFORM p6one_finance_closure.assert_project_period_open(p_org,p_day,p_day);
 SELECT count(*),count(*) FILTER(WHERE is_primary) INTO contract_count,primary_count
 FROM public.hr_employee_contracts c WHERE (c.organization_id,c.employee_id)=(p_org,p_employee)
  AND c.status IN ('active','signed','current','confirmed') AND c.start_date<=p_day
  AND (c.end_date IS NULL OR c.end_date>=p_day);
 RETURN primary_count=1 OR (primary_count=0 AND contract_count=1);
EXCEPTION WHEN SQLSTATE 'PT409' THEN RETURN false;
END
$fn$;
ALTER FUNCTION public.p6one_hr_delegated_time_preflight(uuid,uuid,uuid,date) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_delegated_time_preflight(uuid,uuid,uuid,date)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_delegated_time_preflight(uuid,uuid,uuid,date) TO authenticated;
NOTIFY pgrst,'reload schema';

DO $receipt_guard$
BEGIN
 IF to_regclass('p6one_hr_time_delegation.origin') IS NULL OR NOT EXISTS (
   SELECT FROM pg_trigger t WHERE t.tgrelid='public.hr_time_activity_entries'::regclass
    AND t.tgname='p6one_hr_delegated_time_guard' AND t.tgenabled IN ('O','A')
    AND t.tgfoid=to_regprocedure('p6one_hr_time_delegation.guard()')
 )
 THEN RAISE EXCEPTION 'RH_TIME_DELEGATION_PROTECTION_MISSING'; END IF;
END
$receipt_guard$;

COMMIT;
