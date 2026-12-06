BEGIN;

-- Candidate tied to the observed DEMO schema. Deliberately refuse to replace
-- an already installed producer or to run across schema drift unnoticed.
DO $preflight$
BEGIN
 IF to_regprocedure('public.p6one_hr_save_skills(uuid,uuid,jsonb)') IS NOT NULL
 OR to_regprocedure('public.p6one_hr_skill_record_access(uuid,uuid,text)') IS NOT NULL
 OR md5(pg_get_functiondef('public.p6one_authorize(uuid,text,text,text,uuid)'::regprocedure)) <> 'fd7779f18c12eb6aa5670c906b2da2f3'
 OR md5(pg_get_functiondef('public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure)) <> 'ed60365d843f7c2da257f7e11379ed18'
 OR md5(pg_get_functiondef('public.current_organization_role(uuid)'::regprocedure)) <> 'b06eb17a441d87b78d9c4eef9c34974b'
 OR md5(pg_get_functiondef('p6one_session_read.require_active(boolean)'::regprocedure)) <> 'd6688b70b55cd90fec3c09608a46d52b'
 OR md5(pg_get_functiondef('public.log_project_staffing_audit_event()'::regprocedure)) <> 'a64cceec85d30ba244886e5609edf2c2'
 OR NOT EXISTS (
   SELECT 1 FROM pg_policy
   WHERE polrelid='public.hr_employee_skills'::regclass
     AND polname='demo360_nexa_staffed_skill_read' AND polcmd='r'
     AND md5(pg_get_expr(polqual,polrelid))='8921d4dff930a3f5137636220734d04d'
 )
 OR md5(pg_get_functiondef('public.set_updated_at()'::regprocedure)) <> '4d6804d5850641a33867814c9e76a714'
 OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='public.hr_employee_skills'::regclass AND relrowsecurity)
 OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='public.hr_audit_logs'::regclass AND relrowsecurity)
 OR EXISTS (SELECT 1 FROM public.hr_employee_skills e WHERE NOT EXISTS (
   SELECT 1 FROM public.hr_skill_catalog c WHERE c.id=e.skill_id AND c.organization_id=e.organization_id
 ))
 OR EXISTS (SELECT 1 FROM pg_policy WHERE polrelid='public.hr_employee_skills'::regclass AND polcmd<>'r')
 OR NOT EXISTS (
   SELECT 1 FROM pg_trigger WHERE tgrelid='public.hr_employee_skills'::regclass
    AND tgfoid='public.log_project_staffing_audit_event()'::regprocedure AND tgenabled IN ('O','A')
    AND md5(pg_get_triggerdef(oid))='cb64c9f9fafa61c489a38e4f70cb63c7'
 ) THEN RAISE EXCEPTION 'RH_SKILL_HOSTED_PRECONDITION_CHANGED'; END IF;
END
$preflight$;

ALTER TABLE public.hr_employee_skills
 ADD COLUMN IF NOT EXISTS canonical_skill_id uuid GENERATED ALWAYS AS (skill_id) STORED REFERENCES public.hr_skill_catalog(id) ON DELETE RESTRICT,
 ADD COLUMN IF NOT EXISTS self_assessed_level integer CHECK (self_assessed_level BETWEEN 0 AND 4),
 ADD COLUMN IF NOT EXISTS self_assessed_at timestamptz,
 ADD COLUMN IF NOT EXISTS self_assessed_by uuid,
 ADD COLUMN IF NOT EXISTS self_assessment_evidence text,
 ADD COLUMN IF NOT EXISTS valid_until date;

CREATE FUNCTION public.p6one_hr_skill_record_access(p_organization_id uuid,p_employee_id uuid,p_action text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path=pg_catalog SET row_security=off
AS $function$
DECLARE
 v_actor uuid:=auth.uid();
 v_role text;
 v_employee public.hr_employees%ROWTYPE;
 v_actor_employee uuid;
 v_is_direct_manager boolean;
BEGIN
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 OR p_action IS NULL OR p_action NOT IN ('READ','WRITE','VALIDATE','APPROVE') THEN
   RETURN false;
 END IF;
 IF p6one_session_read.require_active(true) IS NULL
 OR NOT public.p6one_authorize(p_organization_id,'resources',p_action,'tenant',NULL) THEN
   RETURN false;
 END IF;
 v_role:=public.current_organization_role(p_organization_id);
 SELECT * INTO v_employee FROM public.hr_employees
 WHERE id=p_employee_id AND organization_id=p_organization_id AND is_active;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT CASE WHEN count(*)=1 THEN (array_agg(id))[1] END INTO v_actor_employee
 FROM public.hr_employees WHERE organization_id=p_organization_id AND user_id=v_actor AND is_active;
 v_is_direct_manager:=v_actor_employee IS NOT NULL AND v_employee.manager_employee_id IS NOT DISTINCT FROM v_actor_employee;
 IF p_action='VALIDATE' THEN RETURN v_is_direct_manager AND v_employee.user_id IS DISTINCT FROM v_actor; END IF;
 IF p_action='APPROVE' THEN
   RETURN v_role='tenant_owner' AND v_actor_employee IS NOT NULL AND v_employee.user_id IS DISTINCT FROM v_actor;
 END IF;
 RETURN coalesce(v_role IN ('tenant_owner','tenant_admin') OR v_employee.user_id=v_actor OR v_is_direct_manager,false);
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_skill_record_access(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_skill_record_access(uuid,uuid,text) TO authenticated;

CREATE POLICY hr_skill_authorized_record_read ON public.hr_employee_skills FOR SELECT TO authenticated
 USING (public.p6one_hr_skill_record_access(organization_id,employee_id,'READ'));
CREATE POLICY hr_skill_authorized_audit_read ON public.hr_audit_logs FOR SELECT TO authenticated
 USING (entity_type='skill_assessment' AND public.p6one_hr_skill_record_access(organization_id,employee_id,'READ'));

CREATE FUNCTION public.p6one_hr_save_skills(p_organization_id uuid,p_employee_id uuid,p_entries jsonb)
RETURNS uuid[]
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog SET row_security=off
AS $function$
DECLARE
 v_actor uuid:=auth.uid();
 v_command jsonb;
 v_body jsonb;
 v_id uuid;
 v_expected timestamptz;
 v_before public.hr_employee_skills%ROWTYPE;
 v_input public.hr_employee_skills%ROWTYPE;
 v_after public.hr_employee_skills%ROWTYPE;
 v_subject uuid;
 v_validator uuid;
 v_step_at timestamptz;
 v_insert boolean;
 v_decision boolean;
 v_declaration boolean;
 v_result uuid[]:=ARRAY[]::uuid[];
BEGIN
 IF NOT public.p6one_hr_skill_record_access(p_organization_id,p_employee_id,'WRITE')
 OR NOT public.p6one_hr_skill_record_access(p_organization_id,p_employee_id,'READ') THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_WRITE_DENIED';
 END IF;
 IF jsonb_typeof(p_entries) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'RH_SKILL_BATCH_INVALID'; END IF;
 IF jsonb_array_length(p_entries) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'RH_SKILL_BATCH_INVALID'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_organization_id::text||p_employee_id::text,0));
 SELECT user_id INTO v_subject FROM public.hr_employees WHERE id=p_employee_id AND organization_id=p_organization_id;
 FOR v_command IN SELECT value FROM jsonb_array_elements(p_entries) ORDER BY value->>'id' LOOP
   IF jsonb_typeof(v_command) IS DISTINCT FROM 'object'
    OR EXISTS (SELECT 1 FROM jsonb_object_keys(v_command) k WHERE k NOT IN ('id','values','expected_updated_at')) THEN
     RAISE EXCEPTION 'RH_SKILL_BATCH_FIELDS_INVALID';
   END IF;
   v_id:=(v_command->>'id')::uuid;
   v_expected:=(v_command->>'expected_updated_at')::timestamptz;
   v_body:=v_command->'values';
   IF v_id IS NULL OR v_id=ANY(v_result) OR jsonb_typeof(v_body) IS DISTINCT FROM 'object' OR v_body='{}'::jsonb THEN
     RAISE EXCEPTION 'RH_SKILL_BATCH_FIELDS_INVALID';
   END IF;
   SELECT * INTO v_before FROM public.hr_employee_skills
   WHERE id=v_id AND organization_id=p_organization_id AND employee_id=p_employee_id FOR UPDATE;
   v_insert:=NOT FOUND;
   IF (v_insert AND v_expected IS NOT NULL) OR (NOT v_insert AND (v_expected IS NULL OR v_before.updated_at IS DISTINCT FROM v_expected)) THEN
     RAISE EXCEPTION 'RH_SKILL_CONCURRENT_UPDATE';
   END IF;
   v_decision:=NOT v_insert AND v_body ? 'validation_status';
   IF EXISTS (
     SELECT 1 FROM jsonb_object_keys(v_body) k
     WHERE NOT (k=ANY(CASE
       WHEN v_insert THEN ARRAY['canonical_skill_id','initial_level','current_level','level','target_level','validation_status','status','self_assessed_level','self_assessment_evidence']
       WHEN v_decision THEN ARRAY['validation_status','current_level','evidence','comments','valid_until']
       ELSE ARRAY['target_level','self_assessed_level','self_assessment_evidence'] END))
   ) THEN RAISE EXCEPTION 'RH_SKILL_BATCH_FIELDS_INVALID'; END IF;
   v_input:=jsonb_populate_record(NULL::public.hr_employee_skills,v_body);
   v_declaration:=v_body ?| ARRAY['self_assessed_level','self_assessment_evidence'];
   v_step_at:=clock_timestamp();
   IF v_declaration AND v_subject IS DISTINCT FROM v_actor THEN
     RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_SELF_DECLARATION_REQUIRES_SUBJECT';
   END IF;
   IF v_declaration AND (CASE WHEN v_body ? 'self_assessed_level' THEN v_input.self_assessed_level ELSE v_before.self_assessed_level END) IS NULL THEN
     RAISE EXCEPTION 'RH_SKILL_SELF_LEVEL_REQUIRED';
   END IF;

   IF v_insert THEN
     IF v_input.initial_level IS NULL OR v_input.current_level IS DISTINCT FROM v_input.initial_level
      OR v_input.level IS DISTINCT FROM v_input.initial_level OR v_input.validation_status IS DISTINCT FROM 'declared'
      OR v_input.status IS DISTINCT FROM 'active' OR v_input.canonical_skill_id IS NULL THEN
       RAISE EXCEPTION 'RH_SKILL_EXPLICIT_LEVEL_REQUIRED';
     END IF;
     IF NOT EXISTS (
       SELECT 1 FROM public.hr_skill_catalog c JOIN public.hr_skills h ON h.id=c.id AND h.organization_id=c.organization_id
       WHERE c.id=v_input.canonical_skill_id AND c.organization_id=p_organization_id
        AND c.is_active AND c.archived_at IS NULL AND h.is_active
     ) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_CATALOG_SCOPE_DENIED'; END IF;
     INSERT INTO public.hr_employee_skills (
       id,organization_id,employee_id,skill_id,initial_level,current_level,level,target_level,
       validation_status,status,self_assessed_level,self_assessment_evidence,self_assessed_by,self_assessed_at,last_self_assessment_at
     ) VALUES (
       v_id,p_organization_id,p_employee_id,v_input.canonical_skill_id,v_input.initial_level,
       v_input.current_level,v_input.initial_level,v_input.target_level,'declared','active',
       v_input.self_assessed_level,v_input.self_assessment_evidence,
       CASE WHEN v_declaration THEN v_actor END,CASE WHEN v_declaration THEN v_step_at END,
       CASE WHEN v_declaration THEN CURRENT_DATE END
     ) ON CONFLICT DO NOTHING;
     IF NOT FOUND THEN RAISE EXCEPTION 'RH_SKILL_CONCURRENT_UPDATE'; END IF;
   ELSE
     IF v_before.archived_at IS NOT NULL OR v_before.status IN ('archived','inactive') THEN
       RAISE EXCEPTION 'RH_SKILL_RECORD_INACTIVE';
     END IF;
     IF NOT EXISTS (
       SELECT 1 FROM public.hr_skill_catalog c JOIN public.hr_skills h ON h.id=c.id AND h.organization_id=c.organization_id
       WHERE c.id=v_before.skill_id AND c.organization_id=p_organization_id AND c.is_active AND c.archived_at IS NULL AND h.is_active
     ) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_CATALOG_SCOPE_DENIED'; END IF;
     IF v_decision THEN
       IF v_input.validation_status IS NULL OR v_input.validation_status NOT IN ('manager_validated','hr_validated')
       OR (v_before.validation_status='hr_validated' AND v_input.validation_status='manager_validated')
       OR nullif(btrim(v_input.evidence),'') IS NULL
       OR ((CASE WHEN v_body ? 'valid_until' THEN v_input.valid_until ELSE v_before.valid_until END)<CURRENT_DATE)
       OR coalesce(v_input.current_level,v_before.current_level) IS NULL
       OR (v_body ? 'current_level' AND v_input.current_level IS NULL) THEN
         RAISE EXCEPTION 'RH_SKILL_INDEPENDENT_EVIDENCED_VALIDATION_REQUIRED';
       END IF;
       IF NOT public.p6one_hr_skill_record_access(p_organization_id,p_employee_id,
          CASE v_input.validation_status WHEN 'manager_validated' THEN 'VALIDATE' ELSE 'APPROVE' END)
        OR v_subject IS NOT DISTINCT FROM v_actor OR v_before.self_assessed_by IS NOT DISTINCT FROM v_actor THEN
         RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_VALIDATION_AUTHORITY_REQUIRED';
       END IF;
       SELECT CASE WHEN count(*)=1 THEN (array_agg(id))[1] END INTO v_validator
       FROM public.hr_employees WHERE organization_id=p_organization_id AND user_id=v_actor AND is_active;
       IF v_validator IS NULL OR v_validator=p_employee_id OR
        (v_before.validation_status='manager_validated' AND v_input.validation_status='hr_validated' AND v_before.validated_by_employee_id=v_validator) THEN
         RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_VALIDATION_AUTHORITY_REQUIRED';
       END IF;
       UPDATE public.hr_employee_skills SET
         validation_status=v_input.validation_status,evidence=btrim(v_input.evidence),
         comments=CASE WHEN v_body ? 'comments' THEN v_input.comments ELSE comments END,
         current_level=coalesce(v_input.current_level,current_level),level=coalesce(v_input.current_level,current_level),
         assessment_date=CURRENT_DATE,
         valid_until=CASE WHEN v_body ? 'valid_until' THEN v_input.valid_until ELSE valid_until END,
         validated_at=transaction_timestamp(),validated_by_employee_id=v_validator
       WHERE id=v_id AND organization_id=p_organization_id AND employee_id=p_employee_id;
     ELSE
       UPDATE public.hr_employee_skills SET
         target_level=CASE WHEN v_body ? 'target_level' THEN v_input.target_level ELSE target_level END,
         self_assessed_level=CASE WHEN v_body ? 'self_assessed_level' THEN v_input.self_assessed_level ELSE self_assessed_level END,
         self_assessment_evidence=CASE WHEN v_body ? 'self_assessment_evidence' THEN v_input.self_assessment_evidence ELSE self_assessment_evidence END,
         self_assessed_by=CASE WHEN v_declaration THEN v_actor ELSE self_assessed_by END,
         self_assessed_at=CASE WHEN v_declaration THEN v_step_at ELSE self_assessed_at END,
         last_self_assessment_at=CASE WHEN v_declaration THEN CURRENT_DATE ELSE last_self_assessment_at END
       WHERE id=v_id AND organization_id=p_organization_id AND employee_id=p_employee_id;
     END IF;
   END IF;
   SELECT * INTO STRICT v_after FROM public.hr_employee_skills
   WHERE id=v_id AND organization_id=p_organization_id AND employee_id=p_employee_id;
   INSERT INTO public.hr_audit_logs (
     organization_id,employee_id,entity_type,entity_id,action,old_values,new_values,performed_by,performed_at,metadata
   ) VALUES (
     p_organization_id,p_employee_id,'skill_assessment',v_id,CASE WHEN v_insert THEN 'created' ELSE 'updated' END,
     CASE WHEN NOT v_insert THEN to_jsonb(v_before) END,to_jsonb(v_after),v_actor,v_step_at,
     jsonb_build_object('source','canonical_skills')
   );
   v_result:=array_append(v_result,v_id);
 END LOOP;
 RETURN v_result;
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_save_skills(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_save_skills(uuid,uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
