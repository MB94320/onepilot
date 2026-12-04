-- Restore the preceding exact definitions. Preserve existing grant and audit records.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF EXISTS(
  SELECT FROM (VALUES
   ('p6one_admin_access_delegation.supported(text,text,text)','d13c604fda92ae5b1564dd445de0dda3'),
   ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','52a23fe71cbae9ce12c12327d3b2be95'),
   ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','117d35fb1f0358bbba426d3241263a9b'),
   ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','f4131799f4e9bbe8d3ea94e44056707e'),
   ('p6one_delivery.order_consultation(uuid,uuid)','669dc4a35d77c6a3a711a07b9d190aa6'),
   ('p6one_admin_access_delegation.managed(uuid,uuid)','7b1b3a7e8f388b3c0e2acf9aca0216dc'),
   ('p6one_admin_access_delegation.read_grant(uuid,uuid)','d3c06e4b5163b19cc8245fc0225c7a74')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash OR f.proowner<>current_user::regrole
 ) THEN RAISE EXCEPTION 'ADM_PUBLISHED_ORDER_DELEGATION_ROLLBACK_DRIFT'; END IF;
END
$preflight$;
DO $patch$
DECLARE
 change record;
 v_definition text;
 v_old text;
 v_new text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'p6one_admin_access_delegation.supported(text,text,text)',$before$   WHERE c.module_key=p_module AND c.permission_key=p_permission AND c.scope_key=p_scope)
   AND EXISTS(SELECT FROM public.canonical_permission_registry$before$,$after$   WHERE c.module_key=p_module AND c.permission_key=p_permission AND c.scope_key=p_scope
   UNION ALL SELECT FROM p6one_admin_access_delegation.business_object_contracts() c
   WHERE c.module_key=p_module AND c.permission_key=p_permission AND c.scope_key=p_scope)
   AND EXISTS(SELECT FROM public.canonical_permission_registry$after$),
  (2,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$before$ v_authority := p6one_admin_access_delegation.require_admin(p_tenant);
 IF EXISTS(SELECT FROM p6one_admin_access_delegation.tenant_submodule_contracts()$before$,$after$ v_authority := p6one_admin_access_delegation.require_admin(p_tenant);
 IF EXISTS(SELECT FROM p6one_admin_access_delegation.business_object_contracts() c WHERE c.scope_key=p_scope) THEN
  RETURN p6one_admin_access_delegation.business_object_offer(p_tenant,p_recipient,p_scope,p_scope_id);
 END IF;
 IF EXISTS(SELECT FROM p6one_admin_access_delegation.tenant_submodule_contracts()$after$),
  (3,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$ v_tenant_contract record;
BEGIN$before$,$after$ v_tenant_contract record;
 v_business_contract record;
 v_business_scope boolean;
 v_business_end timestamptz;
BEGIN$after$),
  (4,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$ v_project_submodule:=FOUND;
 v_authority_scope := CASE WHEN v_tenant_scope THEN v_scope ELSE 'project' END;$before$,$after$ v_project_submodule:=FOUND;
 SELECT * INTO v_business_contract FROM p6one_admin_access_delegation.business_object_contracts() c
  WHERE c.scope_key=v_scope AND c.module_key=v_module AND c.permission_key=v_permission;
 v_business_scope:=FOUND;
 v_authority_scope := CASE WHEN v_tenant_scope OR v_business_scope THEN v_scope ELSE 'project' END;$after$),
  (5,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$      OR v_tenant_scope))
   )
 FOR SHARE;$before$,$after$      OR v_tenant_scope))
    OR (v_business_scope AND (m.role=ANY(v_business_contract.recipient_roles) OR p_action='revoke'))
   )
 FOR SHARE;$after$),
  (6,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$ ELSE
   IF (v_project_submodule AND ($before$,$after$ ELSE
   IF v_business_scope THEN
     PERFORM FROM public.commercial_documents d WHERE d.id=v_scope_id AND d.organization_id=p_tenant
       AND d.document_type='order' FOR SHARE;
     IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
     IF p_action IN ('extend','shorten') AND NOT EXISTS (
       SELECT FROM public.canonical_audit_events a WHERE a.organization_id=p_tenant AND a.target_id=v_grant.id
        AND a.target_type='grant' AND a.action_key='admin.access_delegation.create' AND a.result='success'
        AND a.actor_user_id=v_grant.created_by AND a.metadata->>'recipient_role_at_action'=v_recipient.role
        AND a.metadata->'recipient_membership_created_epoch'=to_jsonb(extract(epoch from v_recipient.created_at))
        AND a.metadata->'recipient_membership_started_epoch'=to_jsonb(extract(epoch from v_recipient.starts_at))
        AND a.metadata#>>'{after,organization_id}'=p_tenant::text
        AND a.metadata#>>'{after,scope_id}'=v_scope_id::text AND a.metadata#>>'{after,user_id}'=v_user::text
     ) THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
     v_business_end:=p6one_admin_access_delegation.business_object_offer_cap(p_tenant,v_user,v_scope,v_scope_id,v_grant.id);
     IF p_ends_at IS NULL OR v_business_end IS NULL OR p_ends_at>v_business_end
     THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
   END IF;
   IF (v_project_submodule AND ($after$),
  (7,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$p_action IN ('extend','shorten') AND NOT v_tenant_scope AND v_recipient.role='external'$before$,$after$p_action IN ('extend','shorten') AND NOT v_tenant_scope AND NOT v_business_scope AND v_recipient.role='external'$after$),
  (8,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$OR (NOT v_tenant_scope AND NOT EXISTS (SELECT FROM public.project_projects p$before$,$after$OR (NOT v_tenant_scope AND NOT v_business_scope AND NOT EXISTS (SELECT FROM public.project_projects p$after$),
  (9,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$OR (NOT v_tenant_scope AND NOT v_project_submodule AND NOT EXISTS (SELECT FROM public.canonical_role_permissions rp$before$,$after$OR (NOT v_tenant_scope AND NOT v_project_submodule AND NOT v_business_scope AND NOT EXISTS (SELECT FROM public.canonical_role_permissions rp$after$),
  (10,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$before$ v_project_contract boolean;
 v_requires_project_read boolean;$before$,$after$ v_project_contract boolean;
 v_requires_project_read boolean;
 v_business_contract record;
 v_business_scope boolean;$after$),
  (11,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$before$ v_tenant_scope:=coalesce(v_tenant_scope,false);
 IF v_tenant_scope THEN
   IF p_object IS DISTINCT FROM p_tenant THEN RETURN NULL; END IF;
 ELSE$before$,$after$ v_tenant_scope:=coalesce(v_tenant_scope,false);
 SELECT * INTO v_business_contract FROM p6one_admin_access_delegation.business_object_contracts() c
 WHERE c.scope_key=p_scope AND c.module_key=p_module AND c.permission_key=p_permission;
 v_business_scope:=FOUND;
 IF v_tenant_scope THEN
   IF p_object IS DISTINCT FROM p_tenant THEN RETURN NULL; END IF;
 ELSIF v_business_scope THEN
   IF p6one_admin_access_delegation.business_object_exists(p_tenant,v_business_contract.object_type,p_object) IS NOT TRUE
   THEN RETURN NULL; END IF;
 ELSE$after$),
  (12,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$before$     AND (NOT v_tenant_scope OR p6one_admin_access_delegation.tenant_submodule_membership(p_tenant,g.id,v_actor,p_scope))
$before$,$after$     AND (NOT v_tenant_scope OR p6one_admin_access_delegation.tenant_submodule_membership(p_tenant,g.id,v_actor,p_scope))
     AND (NOT v_business_scope OR (m.role=ANY(v_business_contract.recipient_roles) AND g.ends_at IS NOT NULL))
$after$),
  (13,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$before$ RETURN 'exact_delegation';$before$,$after$ IF v_business_scope AND p6one_admin_access_delegation.business_object_veto(p_tenant,v_business_contract.object_type,v_actor)
 THEN RETURN 'consumer_guard'; END IF;
 RETURN 'exact_delegation';$after$),
  (14,'p6one_admin_access_delegation.managed(uuid,uuid)',$before$OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant)$before$,$after$OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant)
         OR (a.scope_id IS NOT NULL AND EXISTS (SELECT FROM p6one_admin_access_delegation.business_object_contracts() c
           WHERE c.module_key=a.module_key AND c.permission_key=a.permission_key AND c.scope_key=a.scope_key))$after$),
  (15,'p6one_admin_access_delegation.read_grant(uuid,uuid)',$before$OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant)$before$,$after$OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant)
         OR (a.scope_id IS NOT NULL AND EXISTS (SELECT FROM p6one_admin_access_delegation.business_object_contracts() c
           WHERE c.module_key=a.module_key AND c.permission_key=a.permission_key AND c.scope_key=a.scope_key))$after$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence DESC
 LOOP
  v_definition:=pg_get_functiondef(change.signature::regprocedure);
  IF cardinality(string_to_array(v_definition,change.new_value)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_PUBLISHED_ORDER_DELEGATION_ANCHOR_DRIFT %',change.sequence; END IF;
  EXECUTE replace(v_definition,change.new_value,change.old_value);
 END LOOP;

 v_definition:=pg_get_functiondef('p6one_delivery.order_consultation(uuid,uuid)'::regprocedure);
 v_old:=$before$) OR p6one_admin_access_delegation.business_object_veto(p_tenant,'published_sales_order',v_actor) THEN RAISE EXCEPTION$before$;
 IF cardinality(string_to_array(v_definition,v_old)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_PUBLISHED_ORDER_CONSULTATION_ROLLBACK_DRIFT'; END IF;
 v_new:=$restore$) OR EXISTS (
   SELECT FROM public.platform_access_grants g
   CROSS JOIN LATERAL (
     -- An explicit view action denies regardless of level. Without action
     -- keys, use the Commandes matrix level, then the legacy access level.
     SELECT bool_or(lower(btrim(level)) IN ('view','edit','admin')) AS denies_view
     FROM jsonb_each(CASE WHEN jsonb_typeof(g.permission_matrix)='object'
       THEN g.permission_matrix ELSE '{}'::jsonb END) AS entry(key,value)
     CROSS JOIN LATERAL (VALUES (CASE
       WHEN jsonb_typeof(entry.value)='string' THEN entry.value #>> '{}'
       WHEN jsonb_typeof(entry.value->'level')='string' THEN entry.value->>'level'
     END)) AS matrix(level)
     WHERE lower(btrim(entry.key))='commandes'
   ) matrix_veto
   WHERE g.organization_id=p_tenant
     AND (g.user_id=v_actor OR g.employee_id=v_employee)
     AND lower(btrim(g.module_key))='commerce' AND lower(btrim(g.effect))='deny'
     AND lower(btrim(coalesce(nullif(g.status,''),'active'))) IN ('active','actif','enabled')
     AND g.suspended_at IS NULL AND g.archived_at IS NULL
     AND (g.starts_at IS NULL OR g.starts_at<=v_now) AND (g.ends_at IS NULL OR g.ends_at>v_now)
     AND (coalesce(cardinality(g.submodule_keys),0)=0 OR EXISTS (
       SELECT FROM unnest(g.submodule_keys) k WHERE lower(btrim(k))='commandes'))
     AND (EXISTS (SELECT FROM unnest(g.action_keys) k WHERE lower(btrim(k)) IN ('view','read'))
       OR (coalesce(cardinality(g.action_keys),0)=0 AND coalesce(matrix_veto.denies_view,
         lower(btrim(g.access_level)) IN ('view','edit','admin'),false)))
 ) THEN RAISE EXCEPTION$restore$;
 EXECUTE replace(v_definition,v_old,v_new);
END
$patch$;
DROP FUNCTION p6one_admin_access_delegation.business_object_offer(uuid,uuid,text,uuid),
 p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid),
 p6one_admin_access_delegation.business_object_veto(uuid,text,uuid),
 p6one_admin_access_delegation.business_object_exists(uuid,text,uuid),
 p6one_admin_access_delegation.business_object_contracts();
NOTIFY pgrst,'reload schema';
COMMIT;
