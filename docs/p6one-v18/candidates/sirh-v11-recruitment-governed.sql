BEGIN;
SET LOCAL lock_timeout='5s';
DO $$
BEGIN
 IF to_regclass('public.hr_recruitment_requisitions') IS NOT NULL
    OR to_regclass('public.hr_recruitment_applications') IS NOT NULL
    OR to_regprocedure('public.p6one_hr_recruitment_command(uuid,text,uuid,integer,text,jsonb)') IS NOT NULL
    OR to_regprocedure('public.p6one_hr_recruitment_audit()') IS NOT NULL
    OR to_regprocedure('public.p6one_hr_recruitment_history(uuid,uuid)') IS NOT NULL

    OR to_regprocedure('public.p6one_hr_recruitment_can_read(uuid)') IS NOT NULL
    OR NOT EXISTS (
      SELECT 1 FROM pg_class WHERE oid='public.hr_audit_logs'::regclass AND relrowsecurity
    )
    OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='hr_audit_logs'
               AND policyname<>'hr_skill_authorized_audit_read')
    OR NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conrelid='public.hr_audit_logs'::regclass
      AND conname='hr_audit_logs_entity_type_check'
      AND pg_get_constraintdef(oid)=$check$CHECK ((entity_type = ANY (ARRAY['employee'::text, 'contract'::text, 'time_activity'::text, 'skill_assessment'::text, 'hr_reference'::text])))$check$
    ) THEN
   RAISE EXCEPTION 'HR_RECRUITMENT_INSTALL_BOUNDARY_CHANGED';
 END IF;
END $$;
-- Requisition and application are recruitment records, not second Resource,
-- Account, Project, Skill, Document or authorization masters. A hired candidate
-- is explicitly linked to canonical Resource/Contract/Onboarding IDs.
CREATE TABLE IF NOT EXISTS public.hr_recruitment_requisitions(
 id uuid PRIMARY KEY,organization_id uuid NOT NULL REFERENCES public.organizations(id),
 staffing_need_id uuid REFERENCES public.project_staffing_needs(id),title text NOT NULL,
 manager_employee_id uuid NOT NULL REFERENCES public.hr_employees(id),recruiter_employee_id uuid REFERENCES public.hr_employees(id),
 job_description text NOT NULL DEFAULT '',technical_rounds integer NOT NULL DEFAULT 1 CHECK(technical_rounds IN(1,2)),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','approved','open','on_hold','closed','cancelled')),
 decision_reason text,approved_by uuid,approved_at timestamptz,
 created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),version integer NOT NULL DEFAULT 1,
 CHECK(length(btrim(title)) BETWEEN 1 AND 300),CHECK(length(job_description)<=12000)
);
CREATE TABLE IF NOT EXISTS public.hr_recruitment_applications(
 id uuid PRIMARY KEY,organization_id uuid NOT NULL REFERENCES public.organizations(id),requisition_id uuid NOT NULL REFERENCES public.hr_recruitment_requisitions(id),
 candidate_name text NOT NULL,candidate_email text,candidate_phone text,source text NOT NULL,
 location text,available_from date,last_contact_on date,next_action text,next_action_on date,
 stage text NOT NULL DEFAULT 'new' CHECK(stage IN('new','prequalified','technical_1','technical_2','hr_interview','reserve','selected','offered','accepted','contracted','preboarding','arrived','trial','confirmed','resource_active','rejected','withdrawn','offer_refused')),
 decision text CHECK(decision IN('go','nogo','reserve')),decision_reason text,decided_by uuid,decided_at timestamptz,
 evaluations jsonb NOT NULL DEFAULT '[]',offer_reference text,offer_response_reference text,
 employee_id uuid REFERENCES public.hr_employees(id),contract_id uuid REFERENCES public.hr_employee_contracts(id),onboarding_plan_id uuid REFERENCES public.hr_onboarding_plans(id),
 arrival_on date,trial_end_on date,trial_decision text CHECK(trial_decision IN('confirmed','renewed','employer_end','employee_end')),
 trial_details jsonb NOT NULL DEFAULT '{}',
 created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),version integer NOT NULL DEFAULT 1,
 CHECK(length(btrim(candidate_name)) BETWEEN 1 AND 300),CHECK(length(btrim(source)) BETWEEN 1 AND 200),
 CHECK(jsonb_typeof(evaluations)='array'),CHECK(jsonb_typeof(trial_details)='object')
);
CREATE UNIQUE INDEX IF NOT EXISTS rh_recruitment_one_email_per_need ON public.hr_recruitment_applications(organization_id,requisition_id,lower(btrim(candidate_email))) WHERE nullif(btrim(candidate_email),'') IS NOT NULL;
CREATE INDEX IF NOT EXISTS rh_recruitment_req_scope ON public.hr_recruitment_requisitions(organization_id,status,updated_at);
CREATE INDEX IF NOT EXISTS rh_recruitment_app_scope ON public.hr_recruitment_applications(organization_id,requisition_id,stage,next_action_on);

CREATE FUNCTION public.p6one_hr_recruitment_can_read(p_organization_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN RETURN false; END IF;
 RETURN p6one_session_read.require_active(true) IS NOT NULL
    AND public.p6one_authorize(p_organization_id,'resources','READ') IS TRUE
    AND public.p6one_authorize(p_organization_id,'resources','ADMIN') IS TRUE;
END $$;
ALTER FUNCTION public.p6one_hr_recruitment_can_read(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_recruitment_can_read(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_recruitment_can_read(uuid) TO authenticated;
-- Confidential recruitment includes audit snapshots. READ alone is insufficient:
-- reuse the existing canonical resources ADMIN decision, never a role name.
ALTER TABLE public.hr_recruitment_requisitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_recruitment_requisitions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.hr_recruitment_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_recruitment_applications FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.hr_recruitment_requisitions,public.hr_recruitment_applications FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.hr_recruitment_requisitions,public.hr_recruitment_applications TO authenticated;
DROP POLICY IF EXISTS rh_recruitment_read ON public.hr_recruitment_requisitions;
CREATE POLICY rh_recruitment_read ON public.hr_recruitment_requisitions FOR SELECT TO authenticated USING(public.p6one_hr_recruitment_can_read(organization_id));
DROP POLICY IF EXISTS rh_recruitment_read ON public.hr_recruitment_applications;
CREATE POLICY rh_recruitment_read ON public.hr_recruitment_applications FOR SELECT TO authenticated USING(public.p6one_hr_recruitment_can_read(organization_id));

DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_expr(conbin,conrelid) INTO definition FROM pg_constraint WHERE conrelid='public.hr_audit_logs'::regclass AND conname='hr_audit_logs_entity_type_check';
 IF definition IS NULL THEN RAISE EXCEPTION 'RH_EXISTING_AUDIT_BOUNDARY_REQUIRED'; END IF;
 IF position('recruitment' IN definition)=0 THEN
  ALTER TABLE public.hr_audit_logs DROP CONSTRAINT hr_audit_logs_entity_type_check;
  EXECUTE 'ALTER TABLE public.hr_audit_logs ADD CONSTRAINT hr_audit_logs_entity_type_check CHECK (('||definition||') OR entity_type=''recruitment'')';
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.p6one_hr_recruitment_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE item jsonb; kind text;
BEGIN
 item:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 kind:=CASE WHEN TG_TABLE_NAME IN ('hr_recruitment_requisitions','hr_recruitment_applications') THEN 'recruitment' END;
 IF kind IS NULL THEN RAISE EXCEPTION 'RH_RECRUITMENT_AUDIT_SCOPE'; END IF;
 INSERT INTO public.hr_audit_logs(organization_id,employee_id,entity_type,entity_id,action,old_values,new_values,performed_by,performed_at,metadata)
 VALUES((item->>'organization_id')::uuid,(item->>'employee_id')::uuid,kind,(item->>'id')::uuid,CASE TG_OP WHEN 'INSERT' THEN 'created' WHEN 'UPDATE' THEN 'updated' ELSE 'deleted' END,CASE WHEN TG_OP<>'INSERT' THEN jsonb_build_object('state',coalesce(to_jsonb(OLD)->>'stage',to_jsonb(OLD)->>'status'),'version',to_jsonb(OLD)->'version') END,
        CASE WHEN TG_OP<>'DELETE' THEN jsonb_build_object('state',coalesce(to_jsonb(NEW)->>'stage',to_jsonb(NEW)->>'status'),'version',to_jsonb(NEW)->'version') END,auth.uid(),clock_timestamp(),jsonb_build_object('source','canonical_recruitment'));
 RETURN NULL;
END $$;
ALTER FUNCTION public.p6one_hr_recruitment_audit() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_recruitment_audit() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS rh_recruitment_audit ON public.hr_recruitment_requisitions;
CREATE TRIGGER rh_recruitment_audit AFTER INSERT OR UPDATE OR DELETE ON public.hr_recruitment_requisitions FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_recruitment_audit();
DROP TRIGGER IF EXISTS rh_recruitment_audit ON public.hr_recruitment_applications;
CREATE TRIGGER rh_recruitment_audit AFTER INSERT OR UPDATE OR DELETE ON public.hr_recruitment_applications FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_recruitment_audit();

CREATE OR REPLACE FUNCTION public.p6one_hr_recruitment_command(p_organization_id uuid,p_kind text,p_id uuid,p_expected_version integer,p_command text,p_values jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE req public.hr_recruitment_requisitions; app public.hr_recruitment_applications; body jsonb; reason text; gate text; verdict text; assessment jsonb; allowed_fields text[]; technical_entry jsonb; hr_entry jsonb; technical_second jsonb; technical_order bigint; hr_order bigint; second_order bigint; authority boolean; stamp timestamptz:=clock_timestamp();
BEGIN
 IF public.p6one_hr_recruitment_can_read(p_organization_id) IS NOT TRUE OR public.p6one_authorize(p_organization_id,'resources','WRITE') IS NOT TRUE THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_DENIED'; END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('requisition','application') OR p_command IS NULL
    OR p_id IS NULL OR jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR octet_length(p_values::text)>64000 THEN RAISE EXCEPTION 'RH_RECRUITMENT_VALUES_INVALID'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_organization_id::text||p_kind||p_id::text,0));
 reason:=nullif(btrim(p_values->>'reason'),'');
 authority:=public.p6one_authorize(p_organization_id,'resources','APPROVE') IS TRUE;
 IF p_kind='requisition' THEN
  SELECT * INTO req FROM public.hr_recruitment_requisitions WHERE id=p_id AND organization_id=p_organization_id FOR UPDATE;
  IF req.id IS NULL THEN
   IF p_command<>'create' OR p_expected_version IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_DENIED'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT k=ANY(ARRAY['title','staffing_need_id','manager_employee_id','recruiter_employee_id','job_description','technical_rounds'])) THEN RAISE EXCEPTION 'RH_RECRUITMENT_FIELDS_INVALID'; END IF;
   INSERT INTO public.hr_recruitment_requisitions(id,organization_id,title,staffing_need_id,manager_employee_id,recruiter_employee_id,job_description,technical_rounds,created_by)
   VALUES(p_id,p_organization_id,btrim(p_values->>'title'),nullif(p_values->>'staffing_need_id','')::uuid,(p_values->>'manager_employee_id')::uuid,nullif(p_values->>'recruiter_employee_id','')::uuid,coalesce(p_values->>'job_description',''),coalesce((p_values->>'technical_rounds')::integer,1),auth.uid()) RETURNING * INTO req;
  ELSE
   IF p_expected_version IS DISTINCT FROM req.version THEN RAISE EXCEPTION 'RH_RECRUITMENT_CONCURRENT_UPDATE'; END IF;
   IF p_command='edit' THEN
    IF req.status<>'draft' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT k=ANY(ARRAY['title','staffing_need_id','manager_employee_id','recruiter_employee_id','job_description','technical_rounds'])) THEN RAISE EXCEPTION 'RH_RECRUITMENT_DRAFT_REQUIRED'; END IF;
    body:=to_jsonb(req)||p_values;
    SELECT * INTO req FROM jsonb_populate_record(NULL::public.hr_recruitment_requisitions,body);
   ELSIF p_command IN('approve','open','hold','close','cancel') THEN
    IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE k<>'reason') OR reason IS NULL THEN RAISE EXCEPTION 'RH_RECRUITMENT_REASON_REQUIRED'; END IF;
    IF p_command='approve' THEN
     IF req.status<>'draft' OR NOT authority OR req.created_by=auth.uid() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_INDEPENDENT_APPROVAL_REQUIRED'; END IF;
     req.status:='approved';req.approved_by:=auth.uid();req.approved_at:=stamp;
    ELSIF p_command='open' THEN
     IF req.status NOT IN('approved','on_hold') OR req.approved_by IS NULL OR nullif(btrim(req.job_description),'') IS NULL THEN RAISE EXCEPTION 'RH_RECRUITMENT_APPROVED_JOB_REQUIRED'; END IF;req.status:='open';
    ELSIF p_command='hold' THEN
     IF req.status<>'open' THEN RAISE EXCEPTION 'RH_RECRUITMENT_STATE_INVALID'; END IF;req.status:='on_hold';
    ELSE
     IF NOT authority OR req.status IN('closed','cancelled') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_AUTHORITY_REQUIRED'; END IF;
     IF EXISTS(SELECT 1 FROM public.hr_recruitment_applications WHERE requisition_id=req.id AND stage NOT IN('rejected','withdrawn','offer_refused','resource_active')) THEN RAISE EXCEPTION 'RH_RECRUITMENT_OPEN_APPLICATIONS'; END IF;
     req.status:=CASE WHEN p_command='close' THEN 'closed' ELSE 'cancelled' END;
    END IF;
    req.decision_reason:=reason;
   ELSE RAISE EXCEPTION 'RH_RECRUITMENT_COMMAND_INVALID'; END IF;
   UPDATE public.hr_recruitment_requisitions SET title=req.title,staffing_need_id=req.staffing_need_id,manager_employee_id=req.manager_employee_id,recruiter_employee_id=req.recruiter_employee_id,job_description=req.job_description,technical_rounds=req.technical_rounds,status=req.status,decision_reason=req.decision_reason,approved_by=req.approved_by,approved_at=req.approved_at,updated_at=stamp,version=version+1 WHERE id=p_id RETURNING * INTO req;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=req.manager_employee_id AND organization_id=p_organization_id) OR (req.recruiter_employee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=req.recruiter_employee_id AND organization_id=p_organization_id)) OR (req.staffing_need_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_staffing_needs WHERE id=req.staffing_need_id AND organization_id=p_organization_id)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_DENIED'; END IF;
  RETURN to_jsonb(req);
 ELSIF p_kind<>'application' THEN RAISE EXCEPTION 'RH_RECRUITMENT_KIND_INVALID'; END IF;

 SELECT * INTO app FROM public.hr_recruitment_applications WHERE id=p_id AND organization_id=p_organization_id FOR UPDATE;
 IF app.id IS NULL THEN
  IF p_command<>'create' OR p_expected_version IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_DENIED'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT k=ANY(ARRAY['requisition_id','candidate_name','candidate_email','candidate_phone','source','location','available_from','last_contact_on','next_action','next_action_on'])) THEN RAISE EXCEPTION 'RH_RECRUITMENT_FIELDS_INVALID'; END IF;
  SELECT * INTO req FROM public.hr_recruitment_requisitions WHERE id=(p_values->>'requisition_id')::uuid AND organization_id=p_organization_id FOR UPDATE;
  IF req.id IS NULL OR req.status<>'open' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_DENIED'; END IF;
  INSERT INTO public.hr_recruitment_applications(id,organization_id,requisition_id,candidate_name,candidate_email,candidate_phone,source,location,available_from,last_contact_on,next_action,next_action_on,created_by)
  VALUES(p_id,p_organization_id,req.id,btrim(p_values->>'candidate_name'),nullif(btrim(p_values->>'candidate_email'),''),nullif(btrim(p_values->>'candidate_phone'),''),btrim(p_values->>'source'),nullif(btrim(p_values->>'location'),''),nullif(p_values->>'available_from','')::date,nullif(p_values->>'last_contact_on','')::date,nullif(btrim(p_values->>'next_action'),''),nullif(p_values->>'next_action_on','')::date,auth.uid()) RETURNING * INTO app;
  IF app.last_contact_on>CURRENT_DATE THEN RAISE EXCEPTION 'RH_RECRUITMENT_CONTACT_DATE_INVALID'; END IF;
  RETURN to_jsonb(app);
 END IF;
 IF p_expected_version IS DISTINCT FROM app.version THEN RAISE EXCEPTION 'RH_RECRUITMENT_CONCURRENT_UPDATE'; END IF;
 SELECT * INTO req FROM public.hr_recruitment_requisitions WHERE id=app.requisition_id AND organization_id=p_organization_id FOR UPDATE;
 IF req.id IS NULL OR req.status NOT IN('open','on_hold') OR app.stage IN('rejected','withdrawn','offer_refused','resource_active') THEN RAISE EXCEPTION 'RH_RECRUITMENT_CLOSED_OR_UNAVAILABLE'; END IF;
 IF req.status='on_hold' AND p_command NOT IN('edit','withdraw') THEN RAISE EXCEPTION 'RH_RECRUITMENT_REQUISITION_ON_HOLD'; END IF;
 IF app.employee_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.hr_employees WHERE id=app.employee_id AND user_id=auth.uid()) AND p_command NOT IN('edit','withdraw') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_SELF_DECISION_DENIED'; END IF;
 IF p_command='edit' THEN
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT k=ANY(ARRAY['candidate_name','candidate_email','candidate_phone','source','location','available_from','last_contact_on','next_action','next_action_on'])) THEN RAISE EXCEPTION 'RH_RECRUITMENT_FIELDS_INVALID'; END IF;
  body:=to_jsonb(app)||p_values;SELECT * INTO app FROM jsonb_populate_record(NULL::public.hr_recruitment_applications,body);
 ELSE
  IF reason IS NULL OR length(reason)>12000 THEN RAISE EXCEPTION 'RH_RECRUITMENT_REASON_REQUIRED'; END IF;
  IF p_command='evaluate' THEN
   IF public.p6one_authorize(p_organization_id,'resources','VALIDATE') IS NOT TRUE OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT k=ANY(ARRAY['gate','verdict','reason','evidence_reference','details'])) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_EVALUATION_DENIED'; END IF;
   gate:=p_values->>'gate';verdict:=p_values->>'verdict';
   IF verdict IS NULL OR verdict NOT IN('go','nogo','reserve') OR nullif(btrim(p_values->>'evidence_reference'),'') IS NULL THEN RAISE EXCEPTION 'RH_RECRUITMENT_EVALUATION_REQUIRED'; END IF;
   IF gate IS NULL OR NOT ((gate='prequalification' AND app.stage='new') OR (gate='technical_1' AND app.stage='prequalified') OR (gate='technical_2' AND app.stage='technical_1' AND req.technical_rounds=2) OR (gate='hr_interview' AND ((req.technical_rounds=1 AND app.stage='technical_1') OR (req.technical_rounds=2 AND app.stage='technical_2'))) OR (app.stage='reserve' AND gate=app.evaluations->-1->>'gate' AND app.evaluations->-1->>'verdict'='reserve') OR (gate='trial' AND app.stage='trial')) THEN RAISE EXCEPTION 'RH_RECRUITMENT_GATE_ORDER_REQUIRED'; END IF;
   assessment:=coalesce(p_values->'details','{}');
   allowed_fields:=CASE gate WHEN 'prequalification' THEN ARRAY['professional_context','experience','motivation','mobility','availability','compensation_expectations'] WHEN 'hr_interview' THEN ARRAY['motivation','collaboration','communication','job_expectations','availability','conditions_to_confirm'] WHEN 'trial' THEN ARRAY['professional_competence','autonomy','reliability','cooperation','integration','development_needs'] ELSE ARRAY['skills_demonstrated','methods','examples','strengths','gaps','follow_up'] END;
   IF jsonb_typeof(assessment) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'RH_RECRUITMENT_ASSESSMENT_DETAILS_INVALID'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_each(assessment) fields(key,value) WHERE NOT key=ANY(allowed_fields) OR jsonb_typeof(value) NOT IN('string','null') OR length(value#>>'{}')>4000) THEN RAISE EXCEPTION 'RH_RECRUITMENT_ASSESSMENT_DETAILS_INVALID'; END IF;
   app.evaluations:=app.evaluations||jsonb_build_array(jsonb_build_object('gate',gate,'verdict',verdict,'reason',reason,'evidence_reference',btrim(p_values->>'evidence_reference'),'details',jsonb_strip_nulls(assessment),'actor',auth.uid(),'at',stamp));
   app.stage:=CASE WHEN gate='trial' THEN 'trial' WHEN verdict='nogo' THEN 'rejected' WHEN verdict='reserve' THEN 'reserve' WHEN gate='prequalification' THEN 'prequalified' ELSE gate END;
  ELSIF p_command='decide' THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT k=ANY(ARRAY['verdict','reason'])) OR NOT authority THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_AUTHORITY_REQUIRED'; END IF;
   verdict:=p_values->>'verdict';
   IF app.stage NOT IN('hr_interview','reserve') OR verdict IS NULL OR verdict NOT IN('go','nogo','reserve') THEN RAISE EXCEPTION 'RH_RECRUITMENT_DECISION_STATE_INVALID'; END IF;
   SELECT entry,ordinal INTO technical_entry,technical_order FROM jsonb_array_elements(app.evaluations) WITH ORDINALITY records(entry,ordinal) WHERE entry->>'gate'='technical_1' ORDER BY ordinal DESC LIMIT 1;
   SELECT entry,ordinal INTO hr_entry,hr_order FROM jsonb_array_elements(app.evaluations) WITH ORDINALITY records(entry,ordinal) WHERE entry->>'gate'='hr_interview' ORDER BY ordinal DESC LIMIT 1;
   SELECT entry,ordinal INTO technical_second,second_order FROM jsonb_array_elements(app.evaluations) WITH ORDINALITY records(entry,ordinal) WHERE entry->>'gate'='technical_2' ORDER BY ordinal DESC LIMIT 1;
   IF verdict='go' AND (technical_entry IS NULL OR hr_entry IS NULL OR technical_entry->>'verdict'<>'go' OR hr_entry->>'verdict'<>'go' OR technical_entry->>'actor'=hr_entry->>'actor' OR hr_order<=technical_order OR (req.technical_rounds=2 AND (technical_second IS NULL OR technical_second->>'verdict'<>'go' OR technical_second->>'actor'=hr_entry->>'actor' OR hr_order<=second_order))) THEN RAISE EXCEPTION 'RH_RECRUITMENT_INDEPENDENT_COLLEGIATE_REQUIRED'; END IF;
   app.decision:=verdict;app.decision_reason:=reason;app.decided_by:=auth.uid();app.decided_at:=stamp;app.stage:=CASE verdict WHEN 'go' THEN 'selected' WHEN 'nogo' THEN 'rejected' ELSE 'reserve' END;
  ELSIF p_command='reassess' THEN
   gate:=p_values->>'gate';
   IF NOT authority OR app.stage NOT IN('prequalified','technical_1','technical_2','hr_interview','reserve','selected') OR gate IS NULL OR gate NOT IN('prequalification','technical_1','technical_2','hr_interview') OR (gate='technical_2' AND req.technical_rounds<>2) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_REASSESSMENT_AUTHORITY_REQUIRED'; END IF;
   app.evaluations:=app.evaluations||jsonb_build_array(jsonb_build_object('gate',gate,'verdict','reassessment_requested','reason',reason,'actor',auth.uid(),'at',stamp));
   app.stage:=CASE gate WHEN 'prequalification' THEN 'new' WHEN 'technical_1' THEN 'prequalified' WHEN 'technical_2' THEN 'technical_1' WHEN 'hr_interview' THEN CASE req.technical_rounds WHEN 2 THEN 'technical_2' ELSE 'technical_1' END END;
   app.decision:=NULL;app.decision_reason:=NULL;app.decided_by:=NULL;app.decided_at:=NULL;
  ELSIF p_command='offer' THEN
   IF app.stage<>'selected' OR NOT authority OR nullif(btrim(p_values->>'reference'),'') IS NULL THEN RAISE EXCEPTION 'RH_RECRUITMENT_SELECTED_OFFER_REQUIRED'; END IF;
   app.offer_reference:=btrim(p_values->>'reference');app.stage:='offered';
  ELSIF p_command='offer_response' THEN
   IF app.stage<>'offered' OR p_values->>'verdict' IS NULL OR p_values->>'verdict' NOT IN('accepted','refused') OR nullif(btrim(p_values->>'reference'),'') IS NULL THEN RAISE EXCEPTION 'RH_RECRUITMENT_RESPONSE_EVIDENCE_REQUIRED'; END IF;
   app.offer_response_reference:=btrim(p_values->>'reference');app.stage:=CASE WHEN p_values->>'verdict'='accepted' THEN 'accepted' ELSE 'offer_refused' END;
  ELSIF p_command='contract' THEN
   IF app.stage<>'accepted' THEN RAISE EXCEPTION 'RH_RECRUITMENT_ACCEPTANCE_REQUIRED'; END IF;
   app.employee_id:=(p_values->>'employee_id')::uuid;app.contract_id:=(p_values->>'contract_id')::uuid;
   IF NOT EXISTS(SELECT 1 FROM public.hr_employee_contracts c JOIN public.hr_employees e ON e.id=c.employee_id AND e.organization_id=c.organization_id WHERE c.id=app.contract_id AND c.organization_id=p_organization_id AND c.employee_id=app.employee_id AND c.status IN ('signed','active')) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_DENIED'; END IF;app.stage:='contracted';
  ELSIF p_command='preboard' THEN
   IF app.stage<>'contracted' THEN RAISE EXCEPTION 'RH_RECRUITMENT_CONTRACT_REQUIRED'; END IF;
   app.onboarding_plan_id:=(p_values->>'onboarding_plan_id')::uuid;
   IF NOT EXISTS(SELECT 1 FROM public.hr_onboarding_plans WHERE id=app.onboarding_plan_id AND organization_id=p_organization_id AND employee_id=app.employee_id AND archived_at IS NULL AND status NOT IN ('cancelled','archived')) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_DENIED'; END IF;app.stage:='preboarding';
  ELSIF p_command='arrival' THEN
   app.arrival_on:=(p_values->>'date')::date;
   IF app.stage<>'preboarding' OR app.arrival_on IS NULL OR app.arrival_on>CURRENT_DATE OR NOT EXISTS(SELECT 1 FROM public.hr_employee_contracts WHERE id=app.contract_id AND organization_id=p_organization_id AND employee_id=app.employee_id AND status IN ('signed','active') AND start_date<=app.arrival_on AND (end_date IS NULL OR end_date>=app.arrival_on))
    OR NOT EXISTS(SELECT 1 FROM public.hr_onboarding_plans WHERE id=app.onboarding_plan_id AND organization_id=p_organization_id AND employee_id=app.employee_id AND archived_at IS NULL AND status NOT IN ('cancelled','archived')) THEN RAISE EXCEPTION 'RH_RECRUITMENT_ARRIVAL_DATE_INVALID'; END IF;app.stage:='arrived';
  ELSIF p_command='trial' THEN
   SELECT probation_end_date INTO app.trial_end_on FROM public.hr_employee_contracts WHERE id=app.contract_id AND organization_id=p_organization_id AND probation_start_date=app.arrival_on;
   IF app.stage<>'arrived' OR app.trial_end_on IS NULL OR app.trial_end_on<app.arrival_on THEN RAISE EXCEPTION 'RH_RECRUITMENT_CANONICAL_TRIAL_PERIOD_REQUIRED'; END IF;app.stage:='trial';
  ELSIF p_command='trial_decision' THEN
   verdict:=p_values->>'verdict';
   IF app.stage<>'trial' OR NOT authority OR verdict IS NULL OR verdict NOT IN('confirmed','renewed','employer_end','employee_end') OR nullif(btrim(p_values->>'reference'),'') IS NULL OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(app.evaluations) e WHERE e->>'gate'='trial') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_TRIAL_AUTHORITY_EVIDENCE_REQUIRED'; END IF;
   IF verdict='renewed' THEN
    IF nullif(btrim(p_values->>'renewal_basis'),'') IS NULL OR (p_values->>'end_date')::date IS NULL OR (p_values->>'end_date')::date<=app.trial_end_on OR NOT EXISTS(SELECT 1 FROM public.hr_employee_contracts WHERE id=app.contract_id AND organization_id=p_organization_id AND probation_renewable IS TRUE AND probation_renewed IS TRUE AND probation_end_date=(p_values->>'end_date')::date) THEN RAISE EXCEPTION 'RH_RECRUITMENT_CANONICAL_RENEWAL_POLICY_REQUIRED'; END IF;app.trial_end_on:=(p_values->>'end_date')::date;
   END IF;
   app.trial_decision:=verdict;app.trial_details:=app.trial_details||jsonb_build_object('decision',verdict,'reason',reason,'reference',p_values->>'reference','actor',auth.uid(),'at',stamp,'renewal_basis',p_values->>'renewal_basis');
   app.stage:=CASE verdict WHEN 'confirmed' THEN 'confirmed' WHEN 'renewed' THEN 'trial' ELSE 'withdrawn' END;
  ELSIF p_command='activate' THEN
   IF NOT authority OR app.stage NOT IN ('confirmed','arrived')
     OR NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=app.employee_id AND organization_id=p_organization_id AND employment_status='active' AND is_active)
     OR NOT EXISTS(
       SELECT 1 FROM public.hr_employee_contracts c WHERE c.id=app.contract_id AND c.organization_id=p_organization_id
       AND c.employee_id=app.employee_id AND c.status='active' AND c.start_date<=CURRENT_DATE
       AND (c.end_date IS NULL OR c.end_date>=CURRENT_DATE)
       AND (app.stage='confirmed' OR (c.probation_start_date IS NULL AND c.probation_end_date IS NULL))
     ) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_CANONICAL_ACTIVE_RESOURCE_REQUIRED'; END IF;
   app.stage:='resource_active';
  ELSIF p_command='withdraw' THEN app.stage:='withdrawn';app.decision_reason:=reason;
  ELSE RAISE EXCEPTION 'RH_RECRUITMENT_COMMAND_INVALID'; END IF;
  -- Every command records its last business action in server-controlled history.
  app.trial_details:=app.trial_details||jsonb_build_object('last_command',p_command,'last_reason',reason);
 END IF;
 IF app.last_contact_on>CURRENT_DATE THEN RAISE EXCEPTION 'RH_RECRUITMENT_CONTACT_DATE_INVALID'; END IF;
 UPDATE public.hr_recruitment_applications SET candidate_name=app.candidate_name,candidate_email=nullif(btrim(app.candidate_email),''),candidate_phone=app.candidate_phone,source=app.source,location=app.location,available_from=app.available_from,last_contact_on=app.last_contact_on,next_action=app.next_action,next_action_on=app.next_action_on,stage=app.stage,decision=app.decision,decision_reason=app.decision_reason,decided_by=app.decided_by,decided_at=app.decided_at,evaluations=app.evaluations,offer_reference=app.offer_reference,offer_response_reference=app.offer_response_reference,employee_id=app.employee_id,contract_id=app.contract_id,onboarding_plan_id=app.onboarding_plan_id,arrival_on=app.arrival_on,trial_end_on=app.trial_end_on,trial_decision=app.trial_decision,trial_details=app.trial_details,updated_at=stamp,version=version+1 WHERE id=p_id RETURNING * INTO app;
 RETURN to_jsonb(app);
END $$;
ALTER FUNCTION public.p6one_hr_recruitment_command(uuid,text,uuid,integer,text,jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_recruitment_command(uuid,text,uuid,integer,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.p6one_hr_recruitment_command(uuid,text,uuid,integer,text,jsonb) TO authenticated;
-- Expose chronology for one authorized recruitment record without opening the audit table.
CREATE FUNCTION public.p6one_hr_recruitment_history(p_organization_id uuid,p_entity_id uuid)
RETURNS TABLE(id uuid,organization_id uuid,employee_id uuid,entity_type text,entity_id uuid,
              action text,performed_by uuid,performed_at timestamptz,performed_by_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF public.p6one_hr_recruitment_can_read(p_organization_id) IS NOT TRUE
    OR NOT (
      EXISTS(SELECT 1 FROM public.hr_recruitment_requisitions r WHERE r.organization_id=p_organization_id AND r.id=p_entity_id)
      OR EXISTS(SELECT 1 FROM public.hr_recruitment_applications a WHERE a.organization_id=p_organization_id AND a.id=p_entity_id)
    ) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RECRUITMENT_DENIED'; END IF;
 RETURN QUERY
 SELECT h.id,h.organization_id,h.employee_id,h.entity_type,h.entity_id,h.action,h.performed_by,h.performed_at,NULL::text
 FROM public.hr_audit_logs h
 WHERE h.organization_id=p_organization_id AND h.entity_id=p_entity_id AND h.entity_type='recruitment'
 ORDER BY h.performed_at DESC,h.id DESC LIMIT 30;
END $$;
ALTER FUNCTION public.p6one_hr_recruitment_history(uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_recruitment_history(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.p6one_hr_recruitment_history(uuid,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
