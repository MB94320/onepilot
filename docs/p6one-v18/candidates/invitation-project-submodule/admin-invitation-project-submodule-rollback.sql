-- Run after revoking targeted grants if their live use must end before replacing the decision.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'public.p6one_authorization_decision(uuid,text,text,text,uuid)',$old$IF p6one_admin_invite_claim.module_excluded(p_organization_id,v_user,p_module_key) THEN
    IF p6one_admin_access_delegation.invitation_project_submodule(
         p_organization_id,v_user,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id)
      AND p6one_admin_access_delegation.project_submodule_read(p_organization_id,p_scope_id,p_scope_key)
      AND p6one_admin_access_delegation.exact_authority(
        p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id)='exact_delegation'
    THEN RETURN jsonb_build_object('allowed',true,'code','ALLOW','source','exact_delegation'); END IF;
    RETURN$old$,$new$IF p6one_admin_invite_claim.module_excluded(p_organization_id,v_user,p_module_key) THEN
    RETURN$new$),
  (2,'p6one_admin_access_delegation.project_submodule_membership(uuid,uuid,uuid,text,text,uuid)',$old$AND (NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_user,p_module)
     OR (a.metadata#>>'{after,permission_key}'='READ'
       AND p6one_admin_access_delegation.invitation_project_submodule(p_tenant,p_user,p_module,'READ',p_scope,p_project)))$old$,$new$AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_user,p_module)$new$),
  (3,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$old$AND (NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,scoped.module_key)
           OR p6one_admin_access_delegation.invitation_project_submodule(p_tenant,p_recipient,scoped.module_key,scoped.permission_key,scoped.scope_key,p_scope_id))$old$,$new$AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,scoped.module_key)$new$),
  (4,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamp with time zone,timestamp with time zone)',$old$IF v_suspension IS NULL OR (p6one_admin_invite_claim.module_excluded(p_tenant,v_user,v_module)
     AND NOT p6one_admin_access_delegation.invitation_project_submodule(p_tenant,v_user,v_module,v_permission,v_scope,v_scope_id))$old$,$new$IF v_suspension IS NULL OR p6one_admin_invite_claim.module_excluded(p_tenant,v_user,v_module)$new$),
  (5,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamp with time zone,timestamp with time zone)',$old$OR (p6one_admin_invite_claim.module_excluded(p_tenant,v_user,v_module)
           AND NOT p6one_admin_access_delegation.invitation_project_submodule(p_tenant,v_user,v_module,v_permission,v_scope,v_scope_id))
         OR p6one_admin_access_delegation.project_submodule_veto$old$,$new$OR p6one_admin_invite_claim.module_excluded(p_tenant,v_user,v_module)
         OR p6one_admin_access_delegation.project_submodule_veto$new$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence DESC
 LOOP
   definition:=pg_get_functiondef(change.signature::regprocedure);
   IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_INVITATION_PROJECT_SUBMODULE_ANCHOR_DRIFT %',change.sequence; END IF;
   EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END $patch$;
DROP FUNCTION p6one_admin_access_delegation.invitation_project_submodule(uuid,uuid,text,text,text,uuid);
DO $verify$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('public.p6one_authorization_decision(uuid,text,text,text,uuid)','f6f0c688e6dddb522611975d6bc4a967'),
   ('p6one_admin_access_delegation.project_submodule_membership(uuid,uuid,uuid,text,text,uuid)','4ac8ba1f2a58f2a09ce41f807c4f1178'),
   ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','e2ddfa98026a8f19d195dac6d8ba63da'),
   ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamp with time zone,timestamp with time zone)','aaaed6c9d953b7248aa4b2f0ad47f1aa'),
   ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','af13ad4dd3ed9ec0d1c81f26681ab98f'),
   ('p6one_admin_access_delegation.project_submodule_contracts()','d153176d18604245c17b9375a34de8ab'),
   ('p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)','93a99397db1f54798a403df821740ed1'),
   ('p6one_admin_invite_claim.module_excluded(uuid,uuid,text)','0fc4d06f1eb0bfa675e5a4250dd88886')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_INVITATION_PROJECT_SUBMODULE_BASELINE_DRIFT'; END IF;
END $verify$;
COMMIT;