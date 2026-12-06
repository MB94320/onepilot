BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $precondition$
BEGIN
 IF EXISTS (SELECT 1 FROM public.organization_members WHERE role='hr_responsible' AND revoked_at IS NULL)
 OR EXISTS (SELECT 1 FROM public.canonical_access_grants WHERE scope_key='resources.skills' AND revoked_at IS NULL) THEN
   RAISE EXCEPTION 'SIRH_HR_PROFILE_RESTORE_MEMBERSHIP_BEFORE_ROLLBACK';
 END IF;
END
$precondition$;
DO $patch$
DECLARE v_definition text; v_member_command text; v_edit record;
BEGIN
 v_member_command:=pg_get_functiondef('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'::regprocedure);
 IF position('v_role<>''tenant_owner'' OR v_actor IS DISTINCT FROM v_owner' IN v_member_command)=0
  OR cardinality(string_to_array(v_member_command,$roles$'executive_director','finance_director','hr_responsible'$roles$))<7 THEN
   RAISE EXCEPTION 'SIRH_HR_PROFILE_ASSIGNMENT_SCOPE_DRIFT';
 END IF;
 EXECUTE replace(v_member_command,$roles$'executive_director','finance_director','hr_responsible'$roles$,$roles$'executive_director','finance_director'$roles$);
 FOR v_edit IN SELECT * FROM (VALUES
  (1,'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)',$old$      OR (p_payload->>'role'='hr_responsible' AND (
        SELECT count(*) FROM public.hr_employees e
        WHERE e.organization_id=p_tenant AND e.user_id=p_target AND e.is_active
      )<>1)
      OR (p_payload->>'role'='external'$old$,$new$      OR (p_payload->>'role'='external'$new$),
  (2,'public.p6one_hr_save_skills(uuid,uuid,jsonb)',$old$     IF v_decision THEN
       IF public.current_organization_role(p_organization_id)='hr_responsible'
        AND v_before.validation_status NOT IN ('manager_validated','hr_validated') THEN
         RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_VALIDATION_AUTHORITY_REQUIRED';
       END IF;
       IF v_input.validation_status IS NULL$old$,$new$     IF v_decision THEN
       IF v_input.validation_status IS NULL$new$),
  (3,'public.p6one_hr_save_skills(uuid,uuid,jsonb)',$old$ v_body:=v_command->'values';
   IF public.current_organization_role(p_organization_id)='hr_responsible'
    AND (v_expected IS NULL OR v_body->>'validation_status' IS DISTINCT FROM 'hr_validated') THEN
     RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_VALIDATION_AUTHORITY_REQUIRED';
   END IF;$old$,$new$ v_body:=v_command->'values';$new$),
  (4,'public.p6one_hr_skill_record_access(uuid,uuid,text)',$old$ IF v_role='hr_responsible' THEN
   RETURN p_action='READ' OR (
     p_action IN ('WRITE','APPROVE') AND v_actor_employee IS NOT NULL
     AND NOT v_is_direct_manager AND v_employee.user_id IS DISTINCT FROM v_actor
   );
 END IF;
 IF p_action='VALIDATE' THEN RETURN v_is_direct_manager AND v_employee.user_id IS DISTINCT FROM v_actor; END IF;$old$,$new$ IF p_action='VALIDATE' THEN RETURN v_is_direct_manager AND v_employee.user_id IS DISTINCT FROM v_actor; END IF;$new$),
  (5,'public.p6one_hr_skill_record_access(uuid,uuid,text)',$old$ IF p6one_session_read.require_active(true) IS NULL THEN RETURN false; END IF;
 v_role:=public.current_organization_role(p_organization_id);
 IF v_role='hr_responsible' THEN
   IF p_action='VALIDATE'
     OR public.p6one_authorize(p_organization_id,'resources','READ','resources.skills',p_employee_id) IS NOT TRUE
     OR (p_action IN ('WRITE','APPROVE') AND
       public.p6one_authorize(p_organization_id,'resources','APPROVE','resources.skills',p_employee_id) IS NOT TRUE) THEN
     RETURN false;
   END IF;
 ELSE
   IF public.p6one_authorize(p_organization_id,'resources',p_action,'tenant',NULL) IS NOT TRUE THEN RETURN false; END IF;
 END IF;$old$,$new$ IF p6one_session_read.require_active(true) IS NULL
 OR NOT public.p6one_authorize(p_organization_id,'resources',p_action,'tenant',NULL) THEN
   RETURN false;
 END IF;
 v_role:=public.current_organization_role(p_organization_id);$new$),
  (6,'public.p6one_authorization_decision(uuid,text,text,text,uuid)',$old$  IF v_role='hr_responsible' AND p_module_key IS DISTINCT FROM 'profile' THEN
    IF p_module_key IS DISTINCT FROM 'resources' OR p_scope_key IS DISTINCT FROM 'resources.skills'
       OR p_scope_id IS NULL OR upper(p_permission_key) NOT IN ('READ','APPROVE') OR p_permission_key IS NULL
       OR (p_scope_id<>p_organization_id AND NOT EXISTS (
         SELECT 1 FROM public.hr_employees e WHERE e.organization_id=p_organization_id AND e.id=p_scope_id AND e.is_active
       ))
       OR (SELECT count(*) FROM public.hr_employees e
           WHERE e.organization_id=p_organization_id AND e.user_id=v_user AND e.is_active)<>1 THEN
      RETURN jsonb_build_object('allowed',false,'code','ROLE_DENIED','source','skills_scope');
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.canonical_access_grants g WHERE g.organization_id=p_organization_id
      AND g.user_id=v_user AND g.module_key='resources' AND g.permission_key=upper(p_permission_key)
      AND g.scope_key IN ('tenant','resources.skills')
      AND (g.scope_id IS NULL OR g.scope_id IN (p_organization_id,p_scope_id))
      AND g.effect='deny' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
    ) THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','explicit_deny'); END IF;
    RETURN jsonb_build_object('allowed',true,'code','ALLOW','source','scoped_hr_profile');
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.canonical_role_permissions rp$old$,$new$  SELECT EXISTS(SELECT 1 FROM public.canonical_role_permissions rp$new$),
  (7,'public.current_organization_role(uuid)',$old$         THEN CASE WHEN p6one_session_read.require_active(true) IS NOT NULL THEN 'finance_director' END END
       WHEN 'hr_responsible' THEN CASE WHEN auth.jwt()->>'aal'='aal2'
         THEN CASE WHEN p6one_session_read.require_active(true) IS NOT NULL THEN 'hr_responsible' END END$old$,$new$         THEN CASE WHEN p6one_session_read.require_active(true) IS NOT NULL THEN 'finance_director' END END$new$)
 ) AS edits(sequence,signature,old_value,new_value) ORDER BY sequence LOOP
  v_definition:=pg_get_functiondef(v_edit.signature::regprocedure);
  IF cardinality(string_to_array(v_definition,v_edit.old_value)) IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'SIRH_HR_PROFILE_ANCHOR_DRIFT %',v_edit.sequence;
  END IF;
  EXECUTE replace(v_definition,v_edit.old_value,v_edit.new_value);
 END LOOP;
END
$patch$;
DELETE FROM public.canonical_role_permissions WHERE role_key='hr_responsible' AND module_key='profile' AND permission_key='READ';
-- Retain the role and scope catalogue for terminal memberships and historical
-- access records. No role can resolve it, advertise a right or assign it.
NOTIFY pgrst,'reload schema';
COMMIT;
