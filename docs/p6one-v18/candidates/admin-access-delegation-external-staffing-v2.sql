-- Generalize only the Staffing aggregate under the existing exact guard.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $baseline$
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
  ('p6one_admin_access_delegation.managed(uuid,uuid)','c70ac3479a795712b8b6609e10a33ee6'),
  ('p6one_admin_access_delegation.read_grant(uuid,uuid)','a16e0e809653d998bd94f09594652977'),
  ('p6one_admin_access_delegation.project_read_expiry(uuid,uuid,uuid)','3d25371a9560d8c6e4185c49ae04dd9e'),
  ('p6one_delivery.governance_detail(uuid,uuid)','815a54e0811f882d65c122c413629dc5'),
  ('public.p6_project_record_detail(uuid,uuid)','edbf702824834dfd4100cda2a0a507f9')
 ) e(signature,body_hash) LEFT JOIN pg_proc f ON f.oid=to_regprocedure(e.signature)
 WHERE md5(f.prosrc) IS DISTINCT FROM e.body_hash)
 THEN RAISE EXCEPTION 'ADM_EXTERNAL_STAFFING_BASELINE_DRIFT'; END IF;
END
$baseline$;
-- Extend the duration proof for this aggregate only. The principal role,
-- WBS-only grants and unrelated project assignments do not supply Project READ.
CREATE FUNCTION p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant uuid,p_recipient uuid,p_project uuid)
RETURNS timestamptz LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $expiry$
 WITH scope AS (
 SELECT m.role,m.ends_at,m.created_at,m.starts_at FROM public.organization_members m
 JOIN public.organizations o ON o.id=m.organization_id
 JOIN public.project_projects p ON p.organization_id=m.organization_id AND p.id=p_project
 WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND m.status='active'
   AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
   AND p.archived_at IS NULL AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,'projects')
   AND p_recipient IS DISTINCT FROM o.owner_user_id
   AND NOT EXISTS(SELECT FROM public.platform_superadmins s WHERE s.user_id=p_recipient)
 ), candidates AS (
  SELECT p6one_admin_access_delegation.project_read_expiry(p_tenant,p_recipient,p_project) AS ends_at
  UNION ALL
  SELECT max(coalesce(a.ends_at,'infinity'::timestamptz))
  FROM scope m JOIN p6one_admin_project_roles.assignments a
   ON a.organization_id=p_tenant AND a.user_id=p_recipient AND a.project_id=p_project
   AND a.recipient_role_key='external' AND a.membership_created_at=m.created_at AND a.membership_starts_at=m.starts_at
  WHERE m.role='external' AND a.suspended_at IS NULL AND a.revoked_at IS NULL
   AND a.starts_at<=statement_timestamp() AND (a.ends_at IS NULL OR a.ends_at>statement_timestamp())
   AND EXISTS(SELECT FROM p6one_admin_project_roles.permissions(a.role_key) permission
     WHERE permission.module_key='projects' AND permission.permission_key='READ' AND permission.scope_key='project')
 ), limit_read AS (
  SELECT min(d.starts_at) AS starts_at FROM public.canonical_access_grants d
  WHERE d.organization_id=p_tenant AND d.user_id=p_recipient AND d.module_key='projects'
   AND d.permission_key='READ' AND d.effect='deny' AND d.revoked_at IS NULL AND (d.ends_at IS NULL OR d.ends_at>statement_timestamp())
   AND ((d.scope_key='tenant' AND (d.scope_id IS NULL OR d.scope_id=p_tenant))
      OR (d.scope_key='project' AND (d.scope_id IS NULL OR d.scope_id=p_project)))
 ), coverage AS (
  SELECT least((SELECT max(c.ends_at) FROM candidates c),coalesce(m.ends_at,'infinity'::timestamptz),
     coalesce(d.starts_at,'infinity'::timestamptz)) AS cap
  FROM scope m CROSS JOIN limit_read d
  WHERE EXISTS (SELECT FROM candidates WHERE ends_at IS NOT NULL)
 )
 SELECT cap FROM coverage WHERE cap>statement_timestamp()
$expiry$;
REVOKE ALL ON FUNCTION p6one_admin_access_delegation.staffing_project_read_expiry(uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'p6one_admin_access_delegation.project_submodule_contracts()',$before$'d3600000-0000-4000-8002-000000000000'::uuid,'0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid,interval '2 hours','charge'$before$,$after$NULL::uuid,NULL::uuid,interval '2 hours','charge'$after$),
  (2,'p6one_admin_access_delegation.project_submodule_membership(uuid,uuid,uuid,text,text,uuid)',$before$AND m.role IN ('manager','member','user') AND a.metadata->>'recipient_role_at_action'=m.role$before$,$after$AND (m.role IN ('manager','member','user') OR (m.role='external' AND p_module='resources' AND p_scope='resources.staffing'))
   AND a.metadata->>'recipient_role_at_action'=m.role$after$),
  (3,'p6one_admin_access_delegation.project_submodule_veto(uuid,uuid,text,uuid)',$before$WHERE c.scope_key=p_scope AND c.organization_id=p_tenant AND c.project_id=p_project$before$,$after$WHERE c.scope_key=p_scope AND (c.organization_id IS NULL OR c.organization_id=p_tenant)
   AND (c.project_id IS NULL OR c.project_id=p_project)$after$),
  (4,'p6one_admin_access_delegation.project_submodule_veto(uuid,uuid,text,uuid)',$before$AND d.module_key IN ('hr',c.module_key) AND d.effect='deny' AND d.status='active'$before$,$after$AND lower(btrim(d.module_key)) IN ('hr',c.module_key,'projects') AND lower(btrim(d.effect))='deny'
      AND lower(btrim(coalesce(nullif(d.status,''),'active'))) IN ('active','actif','enabled')$after$),
  (5,'p6one_admin_access_delegation.project_submodule_veto(uuid,uuid,text,uuid)',$before$AND (coalesce(cardinality(d.submodule_keys),0)=0 OR c.legacy_submodule=ANY(d.submodule_keys))
      AND (coalesce(cardinality(d.action_keys),0)=0 OR d.action_keys&&ARRAY['view','read'])$before$,$after$AND (coalesce(cardinality(d.submodule_keys),0)=0 OR EXISTS (
        SELECT FROM unnest(d.submodule_keys) k WHERE lower(btrim(k))=CASE
          WHEN lower(btrim(d.module_key))='projects' THEN 'portefeuille projets' ELSE c.legacy_submodule END))
      AND (coalesce(cardinality(d.action_keys),0)=0 OR EXISTS (
        SELECT FROM unnest(d.action_keys) k WHERE lower(btrim(k)) IN ('view','read')))$after$),
  (6,'p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)',$before$WHERE c.scope_key=p_scope AND c.organization_id=p_tenant AND c.project_id=p_project$before$,$after$WHERE c.scope_key=p_scope AND (c.organization_id IS NULL OR c.organization_id=p_tenant)
   AND (c.project_id IS NULL OR c.project_id=p_project)
   AND EXISTS(SELECT FROM public.project_projects p
     WHERE p.organization_id=p_tenant AND p.id=p_project AND p.archived_at IS NULL)
   AND auth.jwt()->>'aal'='aal2'
   AND public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS TRUE$after$),
  (7,'p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)',$before$p6one_admin_access_delegation.project_read_expiry(p_tenant,auth.uid(),p_project)$before$,$after$p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,auth.uid(),p_project)$after$),
  (8,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$before$(m.role='external' AND p_scope='projects.planning')$before$,$after$(m.role='external' AND p_scope IN ('projects.planning','resources.staffing'))$after$),
  (9,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$before$(scoped.organization_id=p_tenant AND scoped.project_id=p_scope_id$before$,$after$((scoped.organization_id IS NULL OR scoped.organization_id=p_tenant)
          AND (scoped.project_id IS NULL OR scoped.project_id=p_scope_id)$after$),
  (10,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$before$p6one_admin_access_delegation.project_read_expiry(p_tenant,p_recipient,p_scope_id) ELSE 'infinity'::timestamptz END AS read_end$before$,$after$CASE WHEN mo.scope_key='resources.staffing'
       THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,p_recipient,p_scope_id)
       ELSE p6one_admin_access_delegation.project_read_expiry(p_tenant,p_recipient,p_scope_id) END
     ELSE 'infinity'::timestamptz END AS read_end$after$),
  (11,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$OR v_tenant_scope))
    OR (v_business_scope$before$,$after$OR v_tenant_scope OR (v_project_submodule AND v_scope='resources.staffing')))
    OR (v_business_scope$after$),
  (12,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$p_action IN ('extend','shorten','reactivate') AND NOT v_tenant_scope AND NOT v_business_scope AND v_recipient.role='external'$before$,$after$p_action IN ('extend','shorten','reactivate') AND NOT v_tenant_scope AND NOT v_business_scope
         AND NOT v_project_submodule AND v_recipient.role='external'$after$),
  (13,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$p_tenant<>v_project_contract.organization_id OR v_scope_id<>v_project_contract.project_id$before$,$after$(v_project_contract.organization_id IS NOT NULL AND p_tenant<>v_project_contract.organization_id)
         OR (v_project_contract.project_id IS NOT NULL AND v_scope_id<>v_project_contract.project_id)$after$),
  (14,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$v_required_read_end:=p6one_admin_access_delegation.project_read_expiry(p_tenant,v_user,v_scope_id);$before$,$after$v_required_read_end:=CASE WHEN v_scope='resources.staffing'
       THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,v_user,v_scope_id)
       ELSE p6one_admin_access_delegation.project_read_expiry(p_tenant,v_user,v_scope_id) END;$after$),
  (15,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$before$AND c.organization_id=p_tenant AND c.project_id=p_object)$before$,$after$AND (c.organization_id IS NULL OR c.organization_id=p_tenant)
       AND (c.project_id IS NULL OR c.project_id=p_object))$after$),
  (16,'p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date)',$before$IF NOT allowed_project
    OR auth.uid() IS NULL$before$,$after$IF auth.uid() IS NULL$after$),
  (17,'p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date)',$before$IF public.p6one_authorize(p_organization_id,'resources','READ') IS NOT TRUE THEN$before$,$after$IF NOT allowed_project OR public.p6one_authorize(p_organization_id,'resources','READ') IS NOT TRUE
    OR EXISTS(SELECT FROM public.organization_members m WHERE m.organization_id=p_organization_id
      AND m.user_id=auth.uid() AND m.role='external') THEN$after$),
  (18,'public.p6_scoped_navigation(uuid)',$before$ v_rows jsonb;$before$,$after$ v_rows jsonb;
 v_staffing jsonb;
 v_staffing_complete boolean;$after$),
  (19,'public.p6_scoped_navigation(uuid)',$before$ RETURN jsonb_build_object('organization_id',p_tenant,'destinations',v_rows,
  'complete',v_complete,'project_scope_only',v_project_scope_only);$before$,$after$ -- Build the additional list from the same exact staffing authorization used by the aggregate.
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
   'staffing_destinations',v_staffing,'staffing_complete',v_staffing_complete) ELSE '{}'::jsonb END;$after$)
 , (21,'p6one_admin_access_delegation.managed(uuid,uuid)',$before$OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant)$before$,$after$OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant)
         OR (a.module_key='resources' AND a.scope_key='resources.staffing' AND a.scope_id IS NOT NULL)$after$)
 , (22,'p6one_admin_access_delegation.read_grant(uuid,uuid)',$before$OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant)$before$,$after$OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant)
         OR (a.module_key='resources' AND a.scope_key='resources.staffing' AND a.scope_id IS NOT NULL)$after$)
 , (23,'p6one_delivery.governance_detail(uuid,uuid)',$before$e.organization_id=p_tenant AND e.is_active AND e.id IN ($before$,$after$e.organization_id=p_tenant AND e.is_active AND NOT EXISTS (
   SELECT FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=auth.uid()
    AND m.role='external' AND m.status='active' AND m.revoked_at IS NULL AND m.suspended_at IS NULL
    AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
 ) AND e.id IN ($after$)
 , (24,'p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date)',$before$        allowed_project boolean := EXISTS (
          SELECT FROM p6one_admin_access_delegation.project_submodule_contracts() c
          WHERE c.scope_key='resources.staffing' AND c.organization_id=p_organization_id AND c.project_id=p_project_id
        );$before$,$after$        -- Preserve the reviewed historical full-RH rollout and its Founder fixture.
        -- The independent aggregate uses the exact per-project delegated reader.
        allowed_project boolean := p_organization_id='d3600000-0000-4000-8002-000000000000'::uuid
          AND p_project_id='0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid;$after$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence
 LOOP
   definition:=pg_get_functiondef(change.signature::regprocedure);
   IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_EXTERNAL_STAFFING_ANCHOR_DRIFT %',change.sequence; END IF;
   EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END
$patch$;
COMMIT;
