-- Do not remove the association guard while a linked grant can be reactivated.
-- Revoke linked grants through the canonical command first. Keep association and audit history.
BEGIN;
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
SELECT pg_advisory_xact_lock(hashtextextended('p6one_admin_project_roles.governance_grants',0));
LOCK TABLE p6one_admin_project_roles.governance_grants IN ACCESS EXCLUSIVE MODE;
DO $rollback$
BEGIN
 IF EXISTS (SELECT FROM p6one_admin_project_roles.governance_grants l
   JOIN public.canonical_access_grants g ON g.id=l.grant_id WHERE g.revoked_at IS NULL)
 THEN RAISE EXCEPTION 'ADM_PROJECT_PROFILE_GOVERNANCE_REVOKE_LINKED_GRANTS_FIRST'; END IF;
END
$rollback$;
-- Fence off any caller that already entered the old function and waited for
-- the rollback. NOT VALID preserves history and rejects a late linked insert.
ALTER TABLE p6one_admin_project_roles.governance_grants
 ADD CONSTRAINT governance_grants_disabled CHECK(false) NOT VALID;
DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (0,'p6one_admin_project_roles.operate(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz)',$before$ IF p_action IN ('suspend','reactivate','revoke') THEN
   PERFORM p6one_admin_project_roles.governance_lifecycle(p_tenant,v_assignment.id,p_action,p_reason);
 END IF;
 v_result := p6one_admin_project_roles.project_row(v_assignment);$before$,$after$ v_result := p6one_admin_project_roles.project_row(v_assignment);$after$),
  (1,'public.p6_admin_project_role_profiles(uuid,uuid)',$before$jsonb_build_object('role_key','project_manager','eligible_primary_roles',ARRAY['member','manager'],'permissions','[]'::jsonb,
      'governance_option',(SELECT to_jsonb(c) FROM p6one_admin_project_roles.governance_contracts() c
        WHERE c.role_key='project_manager' AND (p6one_admin_access_delegation.options(p_tenant)->'options')
         @> jsonb_build_array(jsonb_build_object('module_key',c.module_key,'permission_key',c.permission_key,'scope_key',c.scope_key))))$before$,$after$jsonb_build_object('role_key','project_manager','eligible_primary_roles',ARRAY['member','manager'],'permissions','[]'::jsonb)$after$),
  (2,'p6one_admin_project_roles.project_row(p6one_admin_project_roles.assignments)',$before$'revoked_at',p_assignment.revoked_at,
   'governance_delegation',(SELECT jsonb_build_object('id',g.id,'permission_key',g.permission_key,'ends_at',g.ends_at)
     FROM p6one_admin_project_roles.governance_grants l JOIN public.canonical_access_grants g ON g.id=l.grant_id
     WHERE l.assignment_id=p_assignment.id AND l.organization_id=p_assignment.organization_id),$before$,$after$'revoked_at',p_assignment.revoked_at,$after$),
  (3,'p6one_admin_access_delegation.governance_membership(uuid,uuid,uuid)',$before$WHERE audit.organization_id=p_tenant AND audit.target_id=p_grant AND audit.target_type='grant'
     AND p6one_admin_project_roles.governance_link_active(p_tenant,p_grant,p_user)$before$,$after$WHERE audit.organization_id=p_tenant AND audit.target_id=p_grant AND audit.target_type='grant'$after$),
  (4,'public.p6one_authorization_decision(uuid,text,text,text,uuid)',$before$AND g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)
      AND (p_scope_key<>'projects.governance' OR p6one_admin_project_roles.governance_link_active(p_organization_id,g.id,v_user))
      AND g.effect='allow' AND g.revoked_at$before$,$after$AND g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)
      AND g.effect='allow' AND g.revoked_at$after$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence
 LOOP
   definition:=pg_get_functiondef(change.signature::regprocedure);
   IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_PROJECT_PROFILE_GOVERNANCE_ANCHOR_DRIFT %',change.sequence; END IF;
   EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END
$patch$;
DROP FUNCTION public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz,boolean);
DROP FUNCTION p6one_admin_project_roles.governance_lifecycle(uuid,uuid,text,text);
DROP FUNCTION p6one_admin_project_roles.governance_link_active(uuid,uuid,uuid);
DROP FUNCTION p6one_admin_project_roles.governance_contracts();
NOTIFY pgrst,'reload schema';
COMMIT;
