-- Opt-in, atomic renewal of a Chef de projet's linked WRITE Gouvernance grant.
-- No permissions, assignments, grants or deadlines are changed at installation.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
SELECT pg_advisory_xact_lock(hashtextextended('p6one_admin_project_roles.governance_grants',0));
DO $baseline$
BEGIN
 IF EXISTS(SELECT FROM (VALUES
  ('public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz,boolean)','1ff3e47023a19a9d5128978b0cc867de'),
  ('p6one_admin_project_roles.project_row(p6one_admin_project_roles.assignments)','870a63ff73eef5890be6e69bfd5cfc41')
 ) e(signature,body_hash) LEFT JOIN pg_proc f ON f.oid=to_regprocedure(e.signature)
 WHERE md5(f.prosrc) IS DISTINCT FROM e.body_hash)
 THEN RAISE EXCEPTION 'ADM_PROJECT_PROFILE_LINKED_EXTENSION_BASELINE_DRIFT'; END IF;
END
$baseline$;

DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz,boolean)',
$before$ v_result jsonb;
BEGIN
 IF p_action IS DISTINCT FROM 'create' OR p_governance IS NOT TRUE OR p_ends_at IS NULL OR p_starts_at IS NOT NULL$before$,
$after$ v_result jsonb;
 v_link uuid;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('create','extend') OR p_governance IS NOT TRUE
    OR p_ends_at IS NULL OR p_starts_at IS NOT NULL
    OR (p_action='extend' AND (p_project IS NOT NULL OR p_role IS NOT NULL))$after$),
  (2,'public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz,boolean)',
$before$ SELECT * INTO v_contract FROM p6one_admin_project_roles.governance_contracts() c WHERE c.role_key=p_role;$before$,
$after$ IF p_action='extend' THEN
   -- Canonical role command performs tenant locking, membership checks and audit.
   -- Any failure below rolls back the updated role and its audit as well.
   v_assignment:=p6one_admin_project_roles.operate(p_tenant,'extend',p_target,p_reason,NULL,NULL,NULL,p_ends_at);
   SELECT g.id INTO v_link FROM p6one_admin_project_roles.governance_grants l
   JOIN p6one_admin_project_roles.assignments a ON a.id=l.assignment_id AND a.organization_id=l.organization_id
   JOIN public.canonical_access_grants g ON g.id=l.grant_id AND g.organization_id=l.organization_id
   WHERE a.id=p_target AND a.organization_id=p_tenant AND a.role_key='project_manager'
    AND a.revoked_at IS NULL AND a.suspended_at IS NULL AND a.starts_at<=statement_timestamp()
    AND g.user_id=a.user_id AND g.scope_id=a.project_id AND g.module_key='projects' AND g.permission_key='WRITE'
    AND g.scope_key='projects.governance' AND g.effect='allow' AND g.revoked_at IS NULL AND l.role_paused_at IS NULL
    AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp()
   FOR UPDATE OF l,g;
   IF NOT FOUND THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   v_grant:=p6one_admin_access_delegation.operate(p_tenant,'extend',v_link,p_reason,NULL,NULL,NULL,NULL,NULL,p_ends_at);
   SELECT p6one_admin_project_roles.project_row(a) INTO STRICT v_result
   FROM p6one_admin_project_roles.assignments a WHERE a.id=p_target AND a.organization_id=p_tenant;
   IF (v_result#>>'{governance_delegation,id}')::uuid IS DISTINCT FROM v_link
      OR (v_result#>>'{governance_delegation,ends_at}')::timestamptz IS DISTINCT FROM p_ends_at
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
   VALUES(auth.uid(),p_tenant,'admin.project_role_assignment.extend_linked_governance','role_assignment',p_target,'success',
     jsonb_build_object('reason',btrim(p_reason),'assignment',v_result,'grant',v_grant));
   RETURN v_result;
 END IF;
 SELECT * INTO v_contract FROM p6one_admin_project_roles.governance_contracts() c WHERE c.role_key=p_role;$after$),
  (3,'p6one_admin_project_roles.project_row(p6one_admin_project_roles.assignments)',
$before$jsonb_build_object('id',g.id,'permission_key',g.permission_key,'ends_at',g.ends_at)$before$,
$after$jsonb_build_object('id',g.id,'permission_key',g.permission_key,'ends_at',g.ends_at,
       'can_extend_linked',coalesce(p_assignment.role_key='project_manager' AND p_assignment.ends_at>statement_timestamp()
        AND p_assignment.revoked_at IS NULL AND p_assignment.suspended_at IS NULL AND p_assignment.starts_at<=statement_timestamp()
        AND g.user_id=p_assignment.user_id AND g.scope_id=p_assignment.project_id AND g.module_key='projects'
        AND g.permission_key='WRITE' AND g.scope_key='projects.governance' AND g.effect='allow'
        AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp() AND l.role_paused_at IS NULL,false))$after$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence
 LOOP
   definition:=pg_get_functiondef(change.signature::regprocedure);
   IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_PROJECT_PROFILE_LINKED_EXTENSION_ANCHOR_DRIFT %',change.sequence; END IF;
   EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
