-- Offer exact project approval as an explicit linked option for Project Directors.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
SELECT pg_advisory_xact_lock(hashtextextended('p6one_admin_project_roles.governance_grants',0));
DO $patch$
DECLARE change record; definition text;
BEGIN
 IF EXISTS(SELECT FROM (VALUES
  ('p6one_admin_project_roles.governance_contracts()','7dddd609bfe593b06486e44bdf837836'),
  ('public.p6_admin_project_role_profiles(uuid,uuid)','5c9375f7d2989f952fb2d0ce1e5be81d'),
  ('public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz,boolean)','412840996250f141e07752872a4f61d5'),
  ('p6one_admin_project_roles.project_row(p6one_admin_project_roles.assignments)','1927410419efb740f182f37ddd03695a')
 ) e(signature,body_hash) LEFT JOIN pg_proc f ON f.oid=to_regprocedure(e.signature)
 WHERE md5(f.prosrc) IS DISTINCT FROM e.body_hash)
 THEN RAISE EXCEPTION 'ADM_PROJECT_DIRECTOR_APPROVAL_BASELINE_DRIFT'; END IF;
 FOR change IN SELECT * FROM (VALUES
  (1,'p6one_admin_project_roles.governance_contracts()',$prior$('project_manager','projects','WRITE','projects.governance')) c$prior$,$next$('project_manager','projects','WRITE','projects.governance'),
              ('project_director','projects','APPROVE','projects.governance')) c$next$),
  (2,'public.p6_admin_project_role_profiles(uuid,uuid)',$prior$jsonb_build_object('role_key','project_director','eligible_primary_roles',ARRAY['member','manager'],'permissions','[]'::jsonb)$prior$,$next$jsonb_build_object('role_key','project_director','eligible_primary_roles',ARRAY['member','manager'],'permissions','[]'::jsonb,
      'governance_option',(SELECT to_jsonb(c) FROM p6one_admin_project_roles.governance_contracts() c
        WHERE c.role_key='project_director' AND (p6one_admin_access_delegation.options(p_tenant)->'options')
         @> jsonb_build_array(jsonb_build_object('module_key',c.module_key,'permission_key',c.permission_key,'scope_key',c.scope_key))))$next$),
  (3,'public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz,boolean)',$prior$   WHERE a.id=p_target AND a.organization_id=p_tenant AND a.role_key='project_manager'
    AND a.revoked_at IS NULL AND a.suspended_at IS NULL AND a.starts_at<=statement_timestamp()
    AND g.user_id=a.user_id AND g.scope_id=a.project_id AND g.module_key='projects' AND g.permission_key='WRITE'
    AND g.scope_key='projects.governance' AND g.effect='allow'$prior$,$next$   JOIN p6one_admin_project_roles.governance_contracts() c ON c.role_key=a.role_key AND c.module_key=g.module_key
    AND c.permission_key=g.permission_key AND c.scope_key=g.scope_key
   WHERE a.id=p_target AND a.organization_id=p_tenant
    AND a.revoked_at IS NULL AND a.suspended_at IS NULL AND a.starts_at<=statement_timestamp()
    AND g.user_id=a.user_id AND g.scope_id=a.project_id AND g.effect='allow'$next$),
  (4,'p6one_admin_project_roles.project_row(p6one_admin_project_roles.assignments)',$prior$coalesce(p_assignment.role_key='project_manager' AND p_assignment.ends_at>statement_timestamp()$prior$,$next$coalesce(EXISTS (SELECT FROM p6one_admin_project_roles.governance_contracts() c WHERE c.role_key=p_assignment.role_key
        AND c.module_key=g.module_key AND c.permission_key=g.permission_key AND c.scope_key=g.scope_key)
        AND p_assignment.ends_at>statement_timestamp()$next$),
  (5,'p6one_admin_project_roles.project_row(p6one_admin_project_roles.assignments)',$prior$        AND g.user_id=p_assignment.user_id AND g.scope_id=p_assignment.project_id AND g.module_key='projects'
        AND g.permission_key='WRITE' AND g.scope_key='projects.governance' AND g.effect='allow'$prior$,$next$        AND g.user_id=p_assignment.user_id AND g.scope_id=p_assignment.project_id AND g.effect='allow'$next$),
  (6,'p6one_admin_project_roles.project_row(p6one_admin_project_roles.assignments)',$prior$FROM p6one_admin_project_roles.governance_grants l JOIN public.canonical_access_grants g ON g.id=l.grant_id$prior$,$next$FROM p6one_admin_project_roles.governance_grants l JOIN public.canonical_access_grants g ON g.id=l.grant_id AND g.organization_id=l.organization_id$next$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence
 LOOP
   definition:=pg_get_functiondef(change.signature::regprocedure);
   IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_PROJECT_DIRECTOR_APPROVAL_ANCHOR_DRIFT %',change.sequence; END IF;
   EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
