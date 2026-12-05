-- Roll back the public consumer first. Preserve existing grant and audit history.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'public.p6_scoped_navigation(uuid)',$old$'staffing_destinations',v_staffing,'staffing_complete',v_staffing_complete) ELSE '{}'::jsonb END
  || CASE WHEN jsonb_array_length(v_absences)>0 THEN jsonb_build_object(
   'absence_destinations',v_absences,'absence_complete',v_absences_complete) ELSE '{}'::jsonb END;$old$,$new$'staffing_destinations',v_staffing,'staffing_complete',v_staffing_complete) ELSE '{}'::jsonb END;$new$),
  (2,'public.p6_scoped_navigation(uuid)',$old$ INTO v_staffing,v_staffing_complete;

 WITH authorized AS MATERIALIZED (
   SELECT p.id,p.code,p.name FROM public.project_projects p
   WHERE p.organization_id=p_tenant AND p.archived_at IS NULL
     AND EXISTS(SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_tenant AND g.user_id=v_user
       AND g.scope_id=p.id AND g.module_key='resources' AND g.permission_key='READ' AND g.scope_key='resources.absences'
       AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp())
     AND p6one_admin_access_delegation.project_submodule_read(p_tenant,p.id,'resources.absences')
   ORDER BY p.code,p.id LIMIT 51
 ), first_page AS (
   SELECT id,code,name FROM authorized ORDER BY code,id LIMIT 50
 )
 SELECT coalesce((SELECT jsonb_agg(jsonb_build_object('scope','resources.absences','project_id',id,'code',code,'name',name)
       ORDER BY code,id) FROM first_page),'[]'::jsonb), (SELECT count(*)<=50 FROM authorized)
 INTO v_absences,v_absences_complete;$old$,$new$ INTO v_staffing,v_staffing_complete;$new$),
  (3,'public.p6_scoped_navigation(uuid)',$old$ v_staffing_complete boolean;
 v_absences jsonb;
 v_absences_complete boolean;$old$,$new$ v_staffing_complete boolean;$new$),
  (4,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$old$OR p6one_admin_access_delegation.project_submodule_veto(p_tenant,v_scope_id,v_scope,v_user)
         OR (v_scope='resources.absences' AND NOT p6one_project_capacity_private.project_absence_is_published(p_tenant,v_scope_id))$old$,$new$OR p6one_admin_access_delegation.project_submodule_veto(p_tenant,v_scope_id,v_scope,v_user)$new$),
  (5,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$old$AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_scope_id,p_scope,p_recipient)
          AND (p_scope<>'resources.absences' OR p6one_project_capacity_private.project_absence_is_published(p_tenant,p_scope_id))))$old$,$new$AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_scope_id,p_scope,p_recipient)))$new$),
  (6,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$old$ IF p_scope='resources.absences'
   AND p6one_admin_access_delegation.project_submodule_read(p_tenant,p_object,p_scope) IS NOT TRUE
 THEN RETURN 'consumer_guard'; END IF;
 RETURN 'exact_delegation';$old$,$new$ RETURN 'exact_delegation';$new$),
  (7,'p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)',$old$AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_project,p_scope,auth.uid())
   AND (p_scope<>'resources.absences' OR p6one_project_capacity_private.project_absence_is_published(p_tenant,p_project))$old$,$new$AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_project,p_scope,auth.uid())$new$),
  (8,'p6one_admin_access_delegation.read_grant(uuid,uuid)',$old$a.scope_key IN ('resources.staffing','resources.absences') AND a.scope_id IS NOT NULL$old$,$new$a.scope_key='resources.staffing' AND a.scope_id IS NOT NULL$new$),
  (9,'p6one_admin_access_delegation.managed(uuid,uuid)',$old$a.scope_key IN ('resources.staffing','resources.absences') AND a.scope_id IS NOT NULL$old$,$new$a.scope_key='resources.staffing' AND a.scope_id IS NOT NULL$new$),
  (10,'p6one_admin_access_delegation.project_submodule_contracts()',$old$NULL::uuid,NULL::uuid,interval '2 hours','charge'),
   ('resources.absences','resources','READ',NULL::uuid,NULL::uuid,interval '2 hours','absences'))$old$,$new$NULL::uuid,NULL::uuid,interval '2 hours','charge'))$new$)
  ,(11,'p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)',$old$(CASE WHEN p_scope='resources.staffing'
          THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,auth.uid(),p_project)
          ELSE p6one_admin_access_delegation.project_read_expiry(p_tenant,auth.uid(),p_project)
        END) IS NOT NULL$old$,$new$p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,auth.uid(),p_project) IS NOT NULL$new$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence
 LOOP
   definition:=pg_get_functiondef(change.signature::regprocedure);
   IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_PROJECT_ABSENCE_SCOPE_ANCHOR_DRIFT %',change.sequence; END IF;
   EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END $patch$;
DO $verify$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('p6one_admin_access_delegation.project_submodule_contracts()','442eb8afba4b50c2f123a9a81eacc47c'),
   ('p6one_admin_access_delegation.managed(uuid,uuid)','48023120e847667741b4b91a814a4cab'),
   ('p6one_admin_access_delegation.read_grant(uuid,uuid)','64720f584486a07dbba7d38e0d9f7d55'),
   ('p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)','e72ecbc772be20f8faff7ec68dcf0a1a'),
   ('public.p6_scoped_navigation(uuid)','02546ba72285b4e27aed745a1ea406f4'),
   ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','0e89f9f105486a89aafadfbd4166baf2'),
   ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','becc604117ddae40b485b4bfef9aea07'),
   ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','747eb78d0b3212575b8e5f0d5778c7c8')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_PROJECT_ABSENCE_SCOPE_BASELINE_DRIFT'; END IF;
END $verify$;
DROP FUNCTION p6one_project_capacity_private.project_absence_is_published(uuid,uuid);
COMMIT;
