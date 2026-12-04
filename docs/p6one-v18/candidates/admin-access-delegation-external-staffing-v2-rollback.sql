-- Run after targeted revocation of any grants created outside the former rollout.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
LOCK TABLE public.canonical_access_grants IN SHARE ROW EXCLUSIVE MODE;
DO $rollback$
BEGIN
 IF EXISTS(SELECT FROM public.canonical_access_grants g
  WHERE g.module_key='resources' AND g.permission_key='READ' AND g.scope_key='resources.staffing'
    AND g.effect='allow' AND g.revoked_at IS NULL AND
    (EXISTS(SELECT FROM public.canonical_audit_events a WHERE a.organization_id=g.organization_id
      AND a.target_id=g.id AND a.target_type='grant' AND a.action_key='admin.access_delegation.create'
      AND a.result='success' AND a.metadata->>'recipient_role_at_action'='external')
     OR g.organization_id<>'d3600000-0000-4000-8002-000000000000'
     OR g.scope_id IS DISTINCT FROM '0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid))
 THEN RAISE EXCEPTION 'ADM_EXTERNAL_STAFFING_REVOKE_NEW_GRANTS_FIRST'; END IF;
END
$rollback$;
DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'public.p6_scoped_navigation(uuid)',$before$ -- Build the additional list from the same exact staffing authorization used by the aggregate.
 WITH authorized AS MATERIALIZED (
   SELECT p.id,p.code,p.name FROM public.project_projects p
   WHERE p.organization_id=p_tenant AND p.archived_at IS NULL
     AND EXISTS(SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_tenant AND g.user_id=v_user
       AND g.scope_id=p.id AND g.module_key='resources' AND g.permission_key='READ' AND g.scope_key='resources.staffing'
       AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp())
     AND p6one_admin_access_delegation.project_submodule_read(p_tenant,p.id,'resources.staffing')
   ORDER BY p.code,p.id LIMIT 51
 ), first_page AS (
   SELECT id,code,name FROM authorized ORDER BY code,id LIMIT 50
 )
 SELECT coalesce((SELECT jsonb_agg(jsonb_build_object('scope','resources.staffing','project_id',id,'code',code,'name',name)
       ORDER BY code,id) FROM first_page),'[]'::jsonb), (SELECT count(*)<=50 FROM authorized)
 INTO v_staffing,v_staffing_complete;
 IF public.p6one_authorize(p_tenant,'projects','READ','tenant',NULL) IS NOT TRUE
   AND EXISTS(SELECT FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=v_user AND m.role='external')
   AND EXISTS(SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_tenant AND g.user_id=v_user
      AND g.module_key='resources' AND g.permission_key='READ' AND g.scope_key='resources.staffing'
      AND g.effect='allow' AND p6one_admin_access_delegation.provenance(p_tenant,g.id))
 THEN v_project_scope_only:=true; END IF;
 -- Keep the historical response byte-compatible when no live staffing destination exists.
 RETURN jsonb_build_object('organization_id',p_tenant,'destinations',v_rows,
  'complete',v_complete,'project_scope_only',v_project_scope_only)
  || CASE WHEN jsonb_array_length(v_staffing)>0 THEN jsonb_build_object(
   'staffing_destinations',v_staffing,'staffing_complete',v_staffing_complete) ELSE '{}'::jsonb END;$before$,$after$ RETURN jsonb_build_object('organization_id',p_tenant,'destinations',v_rows,
  'complete',v_complete,'project_scope_only',v_project_scope_only);$after$),
  (2,'public.p6_scoped_navigation(uuid)',$before$ v_rows jsonb;
 v_staffing jsonb;
 v_staffing_complete boolean;$before$,$after$ v_rows jsonb;$after$),
  (3,'p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date)',$before$IF NOT allowed_project OR public.p6one_authorize(p_organization_id,'resources','READ') IS NOT TRUE
    OR EXISTS(SELECT FROM public.organization_members m WHERE m.organization_id=p_organization_id
      AND m.user_id=auth.uid() AND m.role='external') THEN$before$,$after$IF public.p6one_authorize(p_organization_id,'resources','READ') IS NOT TRUE THEN$after$),
  (4,'p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date)',$before$IF auth.uid() IS NULL$before$,$after$IF NOT allowed_project
    OR auth.uid() IS NULL$after$),
  (5,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$before$AND (c.organization_id IS NULL OR c.organization_id=p_tenant)
       AND (c.project_id IS NULL OR c.project_id=p_object))$before$,$after$AND c.organization_id=p_tenant AND c.project_id=p_object)$after$),
  (6,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$v_required_read_end:=CASE WHEN v_scope='resources.staffing'
       THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,v_user,v_scope_id)
       ELSE p6one_admin_access_delegation.project_read_expiry(p_tenant,v_user,v_scope_id) END;$before$,$after$v_required_read_end:=p6one_admin_access_delegation.project_read_expiry(p_tenant,v_user,v_scope_id);$after$),
  (7,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$(v_project_contract.organization_id IS NOT NULL AND p_tenant<>v_project_contract.organization_id)
         OR (v_project_contract.project_id IS NOT NULL AND v_scope_id<>v_project_contract.project_id)$before$,$after$p_tenant<>v_project_contract.organization_id OR v_scope_id<>v_project_contract.project_id$after$),
  (8,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$p_action IN ('extend','shorten','reactivate') AND NOT v_tenant_scope AND NOT v_business_scope
         AND NOT v_project_submodule AND v_recipient.role='external'$before$,$after$p_action IN ('extend','shorten','reactivate') AND NOT v_tenant_scope AND NOT v_business_scope AND v_recipient.role='external'$after$),
  (9,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$OR v_tenant_scope OR (v_project_submodule AND v_scope='resources.staffing')))
    OR (v_business_scope$before$,$after$OR v_tenant_scope))
    OR (v_business_scope$after$),
  (10,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$before$CASE WHEN mo.scope_key='resources.staffing'
       THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,p_recipient,p_scope_id)
       ELSE p6one_admin_access_delegation.project_read_expiry(p_tenant,p_recipient,p_scope_id) END
     ELSE 'infinity'::timestamptz END AS read_end$before$,$after$p6one_admin_access_delegation.project_read_expiry(p_tenant,p_recipient,p_scope_id) ELSE 'infinity'::timestamptz END AS read_end$after$),
  (11,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$before$((scoped.organization_id IS NULL OR scoped.organization_id=p_tenant)
          AND (scoped.project_id IS NULL OR scoped.project_id=p_scope_id)$before$,$after$(scoped.organization_id=p_tenant AND scoped.project_id=p_scope_id$after$),
  (12,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$before$(m.role='external' AND p_scope IN ('projects.planning','resources.staffing'))$before$,$after$(m.role='external' AND p_scope='projects.planning')$after$),
  (13,'p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)',$before$p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,auth.uid(),p_project)$before$,$after$p6one_admin_access_delegation.project_read_expiry(p_tenant,auth.uid(),p_project)$after$),
  (14,'p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)',$before$WHERE c.scope_key=p_scope AND (c.organization_id IS NULL OR c.organization_id=p_tenant)
   AND (c.project_id IS NULL OR c.project_id=p_project)
   AND EXISTS(SELECT FROM public.project_projects p
     WHERE p.organization_id=p_tenant AND p.id=p_project AND p.archived_at IS NULL)
   AND auth.jwt()->>'aal'='aal2'
   AND public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS TRUE$before$,$after$WHERE c.scope_key=p_scope AND c.organization_id=p_tenant AND c.project_id=p_project$after$),
  (15,'p6one_admin_access_delegation.project_submodule_veto(uuid,uuid,text,uuid)',$before$AND (coalesce(cardinality(d.submodule_keys),0)=0 OR EXISTS (
        SELECT FROM unnest(d.submodule_keys) k WHERE lower(btrim(k))=CASE
          WHEN lower(btrim(d.module_key))='projects' THEN 'portefeuille projets' ELSE c.legacy_submodule END))
      AND (coalesce(cardinality(d.action_keys),0)=0 OR EXISTS (
        SELECT FROM unnest(d.action_keys) k WHERE lower(btrim(k)) IN ('view','read')))$before$,$after$AND (coalesce(cardinality(d.submodule_keys),0)=0 OR c.legacy_submodule=ANY(d.submodule_keys))
      AND (coalesce(cardinality(d.action_keys),0)=0 OR d.action_keys&&ARRAY['view','read'])$after$),
  (16,'p6one_admin_access_delegation.project_submodule_veto(uuid,uuid,text,uuid)',$before$AND lower(btrim(d.module_key)) IN ('hr',c.module_key,'projects') AND lower(btrim(d.effect))='deny'
      AND lower(btrim(coalesce(nullif(d.status,''),'active'))) IN ('active','actif','enabled')$before$,$after$AND d.module_key IN ('hr',c.module_key) AND d.effect='deny' AND d.status='active'$after$),
  (17,'p6one_admin_access_delegation.project_submodule_veto(uuid,uuid,text,uuid)',$before$WHERE c.scope_key=p_scope AND (c.organization_id IS NULL OR c.organization_id=p_tenant)
   AND (c.project_id IS NULL OR c.project_id=p_project)$before$,$after$WHERE c.scope_key=p_scope AND c.organization_id=p_tenant AND c.project_id=p_project$after$),
  (18,'p6one_admin_access_delegation.project_submodule_membership(uuid,uuid,uuid,text,text,uuid)',$before$AND (m.role IN ('manager','member','user') OR (m.role='external' AND p_module='resources' AND p_scope='resources.staffing'))
   AND a.metadata->>'recipient_role_at_action'=m.role$before$,$after$AND m.role IN ('manager','member','user') AND a.metadata->>'recipient_role_at_action'=m.role$after$),
  (19,'p6one_admin_access_delegation.project_submodule_contracts()',$before$NULL::uuid,NULL::uuid,interval '2 hours','charge'$before$,$after$'d3600000-0000-4000-8002-000000000000'::uuid,'0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid,interval '2 hours','charge'$after$)
 , (21,'p6one_admin_access_delegation.managed(uuid,uuid)',$before$OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant)
         OR (a.module_key='resources' AND a.scope_key='resources.staffing' AND a.scope_id IS NOT NULL)$before$,$after$OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant)$after$)
 , (22,'p6one_admin_access_delegation.read_grant(uuid,uuid)',$before$OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant)
         OR (a.module_key='resources' AND a.scope_key='resources.staffing' AND a.scope_id IS NOT NULL)$before$,$after$OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant)$after$)
 , (23,'p6one_delivery.governance_detail(uuid,uuid)',$before$e.organization_id=p_tenant AND e.is_active AND NOT EXISTS (
   SELECT FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=auth.uid()
    AND m.role='external' AND m.status='active' AND m.revoked_at IS NULL AND m.suspended_at IS NULL
    AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
 ) AND e.id IN ($before$,$after$e.organization_id=p_tenant AND e.is_active AND e.id IN ($after$)
 , (24,'p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date)',$before$        -- Preserve the reviewed historical full-RH rollout and its Founder fixture.
        -- The independent aggregate uses the exact per-project delegated reader.
        allowed_project boolean := p_organization_id='d3600000-0000-4000-8002-000000000000'::uuid
          AND p_project_id='0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid;$before$,$after$        allowed_project boolean := EXISTS (
          SELECT FROM p6one_admin_access_delegation.project_submodule_contracts() c
          WHERE c.scope_key='resources.staffing' AND c.organization_id=p_organization_id AND c.project_id=p_project_id
        );$after$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence
 LOOP
   definition:=pg_get_functiondef(change.signature::regprocedure);
   IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_EXTERNAL_STAFFING_ANCHOR_DRIFT %',change.sequence; END IF;
   EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END
$patch$;
DO $restored$
BEGIN
 IF EXISTS(SELECT FROM (VALUES
  ('p6one_admin_access_delegation.project_submodule_contracts()','5cc1834ea68806d456d2bc73a259b657'),
  ('p6one_admin_access_delegation.project_submodule_membership(uuid,uuid,uuid,text,text,uuid)','4fdad966e9b1c9b587b3250cea2c38f9'),
  ('p6one_admin_access_delegation.project_submodule_veto(uuid,uuid,text,uuid)','0a0da139d7bb717eee9c389d1dfae0da'),
  ('p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)','22175e197d7924162171845d5c8d7229'),
  ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','52a23fe71cbae9ce12c12327d3b2be95'),
  ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','61b00f7a42ed359a52d16f3781cc6845'),
  ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','f4131799f4e9bbe8d3ea94e44056707e'),
  ('p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date)','76340ca63415d6c015622c2ae8978723'),
  ('public.p6_scoped_navigation(uuid)','f2153346384240bc448ed6f2c16b8528'),
  ('p6one_delivery.governance_detail(uuid,uuid)','815a54e0811f882d65c122c413629dc5'),
  ('public.p6_project_record_detail(uuid,uuid)','edbf702824834dfd4100cda2a0a507f9')
 ) e(signature,body_hash) LEFT JOIN pg_proc f ON f.oid=to_regprocedure(e.signature)
 WHERE md5(f.prosrc) IS DISTINCT FROM e.body_hash)
 THEN RAISE EXCEPTION 'ADM_EXTERNAL_STAFFING_RESTORED_DRIFT'; END IF;
END
$restored$;
DROP FUNCTION p6one_admin_access_delegation.staffing_project_read_expiry(uuid,uuid,uuid);
COMMIT;
