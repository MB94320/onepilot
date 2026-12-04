-- Opt-in project manager composition through the existing canonical commands.
-- No data migration. Existing responsibilities and standalone grants remain unchanged.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
SELECT pg_advisory_xact_lock(hashtextextended('p6one_admin_project_roles.governance_grants',0));
DO $baseline$
BEGIN
 IF EXISTS (SELECT FROM (VALUES
  ('p6one_admin_project_roles.operate(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz)','c2126ee4465ba7ee9756bcf6008977a6'),
  ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','61b00f7a42ed359a52d16f3781cc6845'),
  ('public.p6one_authorization_decision(uuid,text,text,text,uuid)','dd9549604d1cd40aeebab2800493c4e2'),
  ('p6one_admin_access_delegation.governance_membership(uuid,uuid,uuid)','1bdc53c4868ed1ffd77ad82abedfe33d'),
  ('p6one_admin_project_roles.project_row(p6one_admin_project_roles.assignments)','a87398c14f756c4f23628e528af54daf'),
  ('public.p6_admin_project_role_profiles(uuid,uuid)','7f73a3aad7a09e5148329f343dfe381a')
 ) e(signature,body_hash) LEFT JOIN pg_proc f ON f.oid=to_regprocedure(e.signature)
 WHERE md5(f.prosrc) IS DISTINCT FROM e.body_hash)
 OR NOT EXISTS(SELECT FROM pg_class c WHERE c.oid='p6one_admin_project_roles.assignments'::regclass
   AND c.relrowsecurity AND NOT EXISTS(SELECT FROM pg_policy p WHERE p.polrelid=c.oid AND p.polcmd<>'r'))
 THEN RAISE EXCEPTION 'ADM_PROJECT_PROFILE_GOVERNANCE_BASELINE_DRIFT'; END IF;
END
$baseline$;

DO $retained$
DECLARE link_table regclass:=to_regclass('p6one_admin_project_roles.governance_grants');
BEGIN
 IF link_table IS NULL THEN RETURN; END IF;
 LOCK TABLE p6one_admin_project_roles.governance_grants IN ACCESS EXCLUSIVE MODE;
 IF NOT EXISTS(SELECT FROM pg_class c JOIN pg_roles r ON r.oid=c.relowner
      WHERE c.oid=link_table AND c.relrowsecurity AND r.rolname=current_user AND c.relkind='r')
   OR EXISTS(SELECT FROM pg_policy p WHERE p.polrelid=link_table)
   OR EXISTS(SELECT FROM (VALUES ('anon'),('authenticated'),('service_role')) r(role_name)
     WHERE has_table_privilege(r.role_name,link_table,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
   OR (SELECT array_agg(attname::text||':'||format_type(atttypid,atttypmod)||':'||attnotnull::text ORDER BY attnum)
       FROM pg_attribute WHERE attrelid=link_table AND attnum>0 AND NOT attisdropped) IS DISTINCT FROM
     ARRAY['assignment_id:uuid:true','grant_id:uuid:true','organization_id:uuid:true','role_paused_at:timestamp with time zone:false']
   OR (SELECT array_agg(pg_get_constraintdef(oid) ORDER BY conname) FROM pg_constraint WHERE conrelid=link_table)
      IS DISTINCT FROM ARRAY[
       'FOREIGN KEY (assignment_id) REFERENCES p6one_admin_project_roles.assignments(id) ON DELETE CASCADE',
       'CHECK (false) NOT VALID',
       'FOREIGN KEY (grant_id) REFERENCES public.canonical_access_grants(id) ON DELETE CASCADE',
       'UNIQUE (grant_id)',
       'FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE',
       'PRIMARY KEY (assignment_id)'
     ]
 THEN RAISE EXCEPTION 'ADM_PROJECT_PROFILE_GOVERNANCE_STORAGE_DRIFT'; END IF;
 ALTER TABLE p6one_admin_project_roles.governance_grants DROP CONSTRAINT governance_grants_disabled;
END
$retained$;

CREATE TABLE IF NOT EXISTS p6one_admin_project_roles.governance_grants (
 assignment_id uuid PRIMARY KEY REFERENCES p6one_admin_project_roles.assignments(id) ON DELETE CASCADE,
 grant_id uuid NOT NULL UNIQUE REFERENCES public.canonical_access_grants(id) ON DELETE CASCADE,
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 role_paused_at timestamptz
);
ALTER TABLE p6one_admin_project_roles.governance_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_admin_project_roles.governance_grants FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_admin_project_roles.governance_contracts()
RETURNS TABLE(role_key text,module_key text,permission_key text,scope_key text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $contract$
 SELECT r.role_key,c.module_key,c.permission_key,c.scope_key
 FROM (VALUES ('project_manager','projects','WRITE','projects.governance')) c(role_key,module_key,permission_key,scope_key)
 JOIN public.canonical_role_registry r USING(role_key)
 WHERE NOT r.platform_role AND p6one_admin_access_delegation.supported(c.module_key,c.permission_key,c.scope_key)
$contract$;

CREATE FUNCTION p6one_admin_project_roles.governance_link_active(p_tenant uuid,p_grant uuid,p_user uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $link$
BEGIN
 IF NOT EXISTS(SELECT FROM p6one_admin_project_roles.governance_grants l WHERE l.grant_id=p_grant)
 THEN RETURN true; END IF;
 IF auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
 THEN RETURN false; END IF;
 RETURN EXISTS(
  SELECT FROM p6one_admin_project_roles.governance_grants l
  JOIN p6one_admin_project_roles.assignments a ON a.id=l.assignment_id AND a.organization_id=l.organization_id
  JOIN public.canonical_access_grants g ON g.id=l.grant_id AND g.organization_id=l.organization_id
  JOIN public.organization_members m ON m.organization_id=a.organization_id AND m.user_id=a.user_id
  JOIN public.project_projects p ON p.organization_id=a.organization_id AND p.id=a.project_id
  JOIN p6one_admin_project_roles.governance_contracts() c ON c.role_key=a.role_key AND c.module_key=g.module_key
    AND c.permission_key=g.permission_key AND c.scope_key=g.scope_key
  WHERE l.organization_id=p_tenant AND l.grant_id=p_grant AND a.user_id=p_user AND g.user_id=p_user AND g.scope_id=a.project_id
    AND a.revoked_at IS NULL AND a.suspended_at IS NULL AND a.starts_at<=statement_timestamp()
    AND (a.ends_at IS NULL OR a.ends_at>statement_timestamp())
    AND m.status='active' AND m.revoked_at IS NULL AND m.suspended_at IS NULL
    AND m.created_at=a.membership_created_at AND m.starts_at=a.membership_starts_at
    AND CASE m.role WHEN 'user' THEN 'member' ELSE m.role END=a.recipient_role_key
    AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
    AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_user,g.module_key)
    AND p.archived_at IS NULL
    AND p6one_admin_access_delegation.project_read_expiry(p_tenant,p_user,p.id) IS NOT NULL
    AND NOT EXISTS (
      SELECT FROM public.canonical_access_grants deny
      WHERE deny.organization_id=p_tenant AND deny.user_id=p_user AND deny.module_key=g.module_key
        AND deny.permission_key IN ('READ',g.permission_key) AND deny.effect='deny' AND deny.revoked_at IS NULL
        AND deny.starts_at<=statement_timestamp() AND (deny.ends_at IS NULL OR deny.ends_at>statement_timestamp())
        AND ((deny.scope_key='tenant' AND (deny.scope_id IS NULL OR deny.scope_id=p_tenant))
          OR (deny.scope_key IN ('project',g.scope_key) AND (deny.scope_id IS NULL OR deny.scope_id=p.id)))
    )
 );
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$link$;

CREATE FUNCTION p6one_admin_project_roles.governance_lifecycle(p_tenant uuid,p_assignment uuid,p_action text,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $lifecycle$
DECLARE
 v_link record;
 v_receipt jsonb;
 v_pause jsonb;
BEGIN
 SELECT l.grant_id,l.role_paused_at,g.ends_at,g.revoked_at INTO v_link
 FROM p6one_admin_project_roles.governance_grants l
 JOIN public.canonical_access_grants g ON g.id=l.grant_id AND g.organization_id=l.organization_id
 WHERE l.assignment_id=p_assignment AND l.organization_id=p_tenant
 FOR UPDATE OF l,g;
 IF NOT FOUND OR v_link.revoked_at IS NOT NULL THEN RETURN; END IF;
 IF p_action='suspend' AND (v_link.ends_at IS NULL OR v_link.ends_at>statement_timestamp()) THEN
   v_receipt:=p6one_admin_access_delegation.operate(p_tenant,'suspend',v_link.grant_id,p_reason,NULL,NULL,NULL,NULL,NULL,NULL);
   UPDATE p6one_admin_project_roles.governance_grants
    SET role_paused_at=(v_receipt#>>'{suspension,suspended_at}')::timestamptz
    WHERE assignment_id=p_assignment;
 ELSIF p_action='reactivate' AND v_link.role_paused_at IS NOT NULL THEN
   v_pause:=p6one_admin_access_delegation.suspension(p_tenant,v_link.grant_id,v_link.ends_at);
   IF (v_pause->>'suspended_at')::timestamptz=v_link.role_paused_at
      AND ((v_pause->>'original_ends_at')::timestamptz>statement_timestamp())
   THEN
     -- Reusing the grant command revalidates the delegator's WRITE on this
     -- project, including authority duration, underlying eligibility and vetoes.
     PERFORM p6one_admin_access_delegation.operate(p_tenant,'reactivate',v_link.grant_id,p_reason,NULL,NULL,NULL,NULL,NULL,NULL);
   END IF;
   UPDATE p6one_admin_project_roles.governance_grants SET role_paused_at=NULL WHERE assignment_id=p_assignment;
 ELSIF p_action='revoke' THEN
   PERFORM p6one_admin_access_delegation.operate(p_tenant,'revoke',v_link.grant_id,p_reason,NULL,NULL,NULL,NULL,NULL,NULL);
 END IF;
END
$lifecycle$;

-- Same public command name; the extra named flag explicitly opts in.
CREATE FUNCTION public.p6_admin_project_role_assignment(
 p_tenant uuid,p_action text,p_target uuid,p_reason text,p_project uuid,p_role text,
 p_starts_at timestamptz,p_ends_at timestamptz,p_governance boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $operation$
DECLARE
 v_contract record;
 v_assignment jsonb;
 v_grant jsonb;
 v_result jsonb;
BEGIN
 IF p_action IS DISTINCT FROM 'create' OR p_governance IS NOT TRUE OR p_ends_at IS NULL OR p_starts_at IS NOT NULL
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 PERFORM pg_advisory_xact_lock(hashtextextended('p6one_admin_project_roles.governance_grants',0));
 SELECT * INTO v_contract FROM p6one_admin_project_roles.governance_contracts() c WHERE c.role_key=p_role;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 -- Both commands lock the tenant and audit independently. Any failure
 -- rolls back the assignment, delegation and linking event together.
 v_assignment:=p6one_admin_project_roles.operate(p_tenant,p_action,p_target,p_reason,p_project,p_role,p_starts_at,p_ends_at);
 v_grant:=p6one_admin_access_delegation.operate(p_tenant,'create',p_target,p_reason,v_contract.module_key,
   v_contract.permission_key,v_contract.scope_key,p_project,p_starts_at,p_ends_at);
 INSERT INTO p6one_admin_project_roles.governance_grants(assignment_id,grant_id,organization_id)
 VALUES ((v_assignment->>'id')::uuid,(v_grant->>'id')::uuid,p_tenant);
 SELECT p6one_admin_project_roles.project_row(a) INTO STRICT v_result
 FROM p6one_admin_project_roles.assignments a WHERE a.id=(v_assignment->>'id')::uuid AND a.organization_id=p_tenant;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES (auth.uid(),p_tenant,'admin.project_role_assignment.link_governance','role_assignment',
   (v_assignment->>'id')::uuid,'success',jsonb_build_object('reason',btrim(p_reason),'assignment',v_result,'grant',v_grant));
 RETURN v_result;
END
$operation$;
REVOKE ALL ON FUNCTION p6one_admin_project_roles.governance_contracts(),
 p6one_admin_project_roles.governance_link_active(uuid,uuid,uuid),
 p6one_admin_project_roles.governance_lifecycle(uuid,uuid,text,text),
 public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz,boolean)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz,boolean) TO authenticated;

DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'public.p6one_authorization_decision(uuid,text,text,text,uuid)',$before$AND g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)
      AND g.effect='allow' AND g.revoked_at$before$,$after$AND g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)
      AND (p_scope_key<>'projects.governance' OR p6one_admin_project_roles.governance_link_active(p_organization_id,g.id,v_user))
      AND g.effect='allow' AND g.revoked_at$after$),
  (2,'p6one_admin_access_delegation.governance_membership(uuid,uuid,uuid)',$before$WHERE audit.organization_id=p_tenant AND audit.target_id=p_grant AND audit.target_type='grant'$before$,$after$WHERE audit.organization_id=p_tenant AND audit.target_id=p_grant AND audit.target_type='grant'
     AND p6one_admin_project_roles.governance_link_active(p_tenant,p_grant,p_user)$after$),
  (3,'p6one_admin_project_roles.project_row(p6one_admin_project_roles.assignments)',$before$'revoked_at',p_assignment.revoked_at,$before$,$after$'revoked_at',p_assignment.revoked_at,
   'governance_delegation',(SELECT jsonb_build_object('id',g.id,'permission_key',g.permission_key,'ends_at',g.ends_at)
     FROM p6one_admin_project_roles.governance_grants l JOIN public.canonical_access_grants g ON g.id=l.grant_id
     WHERE l.assignment_id=p_assignment.id AND l.organization_id=p_assignment.organization_id),$after$),
  (4,'public.p6_admin_project_role_profiles(uuid,uuid)',$before$jsonb_build_object('role_key','project_manager','eligible_primary_roles',ARRAY['member','manager'],'permissions','[]'::jsonb)$before$,$after$jsonb_build_object('role_key','project_manager','eligible_primary_roles',ARRAY['member','manager'],'permissions','[]'::jsonb,
      'governance_option',(SELECT to_jsonb(c) FROM p6one_admin_project_roles.governance_contracts() c
        WHERE c.role_key='project_manager' AND (p6one_admin_access_delegation.options(p_tenant)->'options')
         @> jsonb_build_array(jsonb_build_object('module_key',c.module_key,'permission_key',c.permission_key,'scope_key',c.scope_key))))$after$),
  (5,'p6one_admin_project_roles.operate(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz)',$before$ v_result := p6one_admin_project_roles.project_row(v_assignment);$before$,$after$ IF p_action IN ('suspend','reactivate','revoke') THEN
   PERFORM p6one_admin_project_roles.governance_lifecycle(p_tenant,v_assignment.id,p_action,p_reason);
 END IF;
 v_result := p6one_admin_project_roles.project_row(v_assignment);$after$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence
 LOOP
   definition:=pg_get_functiondef(change.signature::regprocedure);
   IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_PROJECT_PROFILE_GOVERNANCE_ANCHOR_DRIFT %',change.sequence; END IF;
   EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
