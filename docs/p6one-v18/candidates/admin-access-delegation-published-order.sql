-- Additional catalogue object: the published sales order. No new public command.
-- Install after the exact authority resolver and the published order projection.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF EXISTS(
  SELECT FROM (VALUES
   ('public.p6one_authorization_decision(uuid,text,text,text,uuid)','dd9549604d1cd40aeebab2800493c4e2'),
   ('p6one_admin_access_delegation.supported(text,text,text)','b74d3af57cddc1062abc1a6532ce2e96'),
   ('p6one_admin_access_delegation.options(uuid)','730df49b8f5fc3681376ac87be2f6ea5'),
   ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','baad76351188ae3c790717dee080d1fa'),
   ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','c73963bf6fb3f546830efae80cb1d14d'),
   ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','86a14bfa35c2d6f94efad61366d34fd4'),
   ('p6one_delivery.order_consultation(uuid,uuid)','d2b0c9ec421b3403daa6d8804b3de6c8'),
   ('p6one_admin_access_delegation.managed(uuid,uuid)','4701bef1426d2bb07a6588221ba3a27d'),
   ('p6one_admin_access_delegation.read_grant(uuid,uuid)','094e90cc6c59d302ad9d1a849e0de336')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash OR f.proowner<>current_user::regrole
 ) OR NOT EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key='contract' AND resource_bound)
   OR to_regprocedure('p6one_admin_access_delegation.business_object_contracts()') IS NOT NULL
   OR (SELECT count(*) FROM pg_class WHERE oid IN (
       to_regclass('public.commercial_documents'),to_regclass('p6one_delivery.order_versions')
      ) AND relrowsecurity)<>2
 THEN RAISE EXCEPTION 'ADM_PUBLISHED_ORDER_DELEGATION_BASELINE_DRIFT'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_admin_access_delegation.business_object_contracts()
RETURNS TABLE(scope_key text,module_key text,permission_key text,object_type text,lifetime interval,recipient_roles text[])
LANGUAGE sql STABLE SET search_path=pg_catalog AS $contract$
 SELECT c.scope_key,c.module_key,c.permission_key,c.object_type,c.lifetime,c.recipient_roles
 FROM (VALUES ('contract','commerce','READ','published_sales_order',interval '2 hours',
       ARRAY['external','manager','member','user'])) c(scope_key,module_key,permission_key,object_type,lifetime,recipient_roles)
 JOIN public.canonical_scope_registry s USING (scope_key)
 JOIN public.canonical_module_registry m USING (module_key)
 JOIN public.canonical_permission_registry p USING (permission_key)
 WHERE s.resource_bound AND m.active
$contract$;

CREATE FUNCTION p6one_admin_access_delegation.business_object_exists(p_tenant uuid,p_type text,p_object uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $object$
 SELECT CASE p_type WHEN 'published_sales_order' THEN EXISTS (
  SELECT FROM public.commercial_documents d
  CROSS JOIN LATERAL (
   SELECT v.published_at,v.lines FROM p6one_delivery.order_versions v
   WHERE v.organization_id=d.organization_id AND v.order_id=d.id AND v.status='PUBLISHED'
   ORDER BY v.version DESC LIMIT 1
  ) published
  WHERE d.organization_id=p_tenant AND d.id=p_object AND d.document_type='order'
    AND d.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED') AND published.published_at IS NOT NULL
    AND CASE WHEN jsonb_typeof(published.lines)='array' THEN jsonb_array_length(published.lines) BETWEEN 1 AND 200 ELSE false END
 ) ELSE false END
$object$;

CREATE FUNCTION p6one_admin_access_delegation.business_object_veto(
 p_tenant uuid,p_type text,p_user uuid
) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $veto$
 SELECT CASE p_type WHEN 'published_sales_order' THEN EXISTS (
  SELECT FROM public.platform_access_grants g
  CROSS JOIN LATERAL (
   SELECT bool_or(lower(btrim(level)) IN ('view','edit','admin')) AS denies_view
   FROM jsonb_each(CASE WHEN jsonb_typeof(g.permission_matrix)='object'
     THEN g.permission_matrix ELSE '{}'::jsonb END) AS entry(key,value)
   CROSS JOIN LATERAL (VALUES (CASE WHEN jsonb_typeof(entry.value)='string' THEN entry.value #>> '{}'
     WHEN jsonb_typeof(entry.value->'level')='string' THEN entry.value->>'level' END)) AS matrix(level)
   WHERE lower(btrim(entry.key))='commandes'
  ) matrix_veto
  WHERE g.organization_id=p_tenant
   AND (g.user_id=p_user OR CASE WHEN p_user=auth.uid() THEN g.employee_id=public.current_hr_employee_id(p_tenant)
     ELSE EXISTS(SELECT FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.user_id=p_user AND e.id=g.employee_id) END)
   AND lower(btrim(g.module_key))='commerce' AND lower(btrim(g.effect))='deny'
   AND lower(btrim(coalesce(nullif(g.status,''),'active'))) IN ('active','actif','enabled')
   AND g.suspended_at IS NULL AND g.archived_at IS NULL
   AND (g.starts_at IS NULL OR g.starts_at<=statement_timestamp()) AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
   AND (coalesce(cardinality(g.submodule_keys),0)=0 OR EXISTS (
     SELECT FROM unnest(g.submodule_keys) k WHERE lower(btrim(k))='commandes'))
   AND (EXISTS (SELECT FROM unnest(g.action_keys) k WHERE lower(btrim(k)) IN ('view','read'))
     OR (coalesce(cardinality(g.action_keys),0)=0 AND coalesce(matrix_veto.denies_view,
       lower(btrim(g.access_level)) IN ('view','edit','admin'),false)))
 ) ELSE true END
$veto$;

CREATE FUNCTION p6one_admin_access_delegation.business_object_offer_cap(
 p_tenant uuid,p_recipient uuid,p_scope text,p_scope_id uuid,p_exclude uuid DEFAULT NULL
) RETURNS timestamptz LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $cap$
DECLARE
 v_contract record;
 v_actor uuid:=auth.uid();
 v_authority text;
 v_actor_end timestamptz;
 v_recipient_end timestamptz;
 v_independent_end timestamptz;
 v_next_window timestamptz;
 v_now timestamptz:=statement_timestamp();
BEGIN
 v_authority:=p6one_admin_access_delegation.require_admin(p_tenant);
 SELECT * INTO v_contract FROM p6one_admin_access_delegation.business_object_contracts() c WHERE c.scope_key=p_scope;
 IF NOT FOUND OR p_recipient IS NULL OR p_recipient=v_actor
    OR p6one_admin_access_delegation.business_object_exists(p_tenant,v_contract.object_type,p_scope_id) IS NOT TRUE
    OR EXISTS(SELECT FROM (VALUES ('READ'),('SHARE')) required(permission_key)
      WHERE public.p6one_authorize(p_tenant,v_contract.module_key,required.permission_key,'tenant',NULL) IS NOT TRUE
       OR public.p6one_authorize(p_tenant,v_contract.module_key,required.permission_key,p_scope,p_scope_id) IS NOT TRUE)
    OR p6one_admin_access_delegation.business_object_veto(p_tenant,v_contract.object_type,v_actor)
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 SELECT m.ends_at INTO v_actor_end FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_actor AND m.status='active'
   AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
   AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND CASE m.role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE m.role END=v_authority;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT m.ends_at INTO v_recipient_end FROM public.organization_members m
 JOIN public.organizations o ON o.id=m.organization_id
 WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND m.role=ANY(v_contract.recipient_roles)
   AND m.user_id IS DISTINCT FROM o.owner_user_id AND m.status='active'
   AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
   AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND NOT EXISTS(SELECT FROM public.platform_superadmins a WHERE a.user_id=p_recipient);
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 IF p6one_commercial.feature_entitled(p_tenant,'module.'||v_contract.module_key) IS NOT TRUE
    OR p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,v_contract.module_key)
    OR p6one_admin_access_delegation.business_object_veto(p_tenant,v_contract.object_type,p_recipient)
 THEN RETURN NULL; END IF;
 IF public.is_platform_superadmin() IS NOT TRUE THEN
  SELECT min(proof.ends_at) INTO v_independent_end
  FROM (VALUES ('READ'),('SHARE')) required(permission_key)
  CROSS JOIN LATERAL (
   SELECT max(coalesce(g.ends_at,'infinity'::timestamptz)) ends_at
   FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=v_contract.module_key
    AND g.permission_key=required.permission_key AND g.scope_key=p_scope
    AND g.scope_id=p_scope_id AND g.effect='allow' AND g.revoked_at IS NULL
    AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
    AND NOT p6one_admin_access_delegation.provenance(p_tenant,g.id)
  ) proof HAVING count(proof.ends_at)=2;
  IF NOT FOUND THEN RETURN NULL; END IF;
 END IF;
 IF EXISTS (SELECT FROM public.canonical_access_grants g
  WHERE g.organization_id=p_tenant AND g.user_id IN (v_actor,p_recipient) AND g.module_key=v_contract.module_key
   AND g.effect='deny' AND g.revoked_at IS NULL AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
   AND (g.permission_key='READ' OR g.user_id=v_actor AND g.permission_key='SHARE')
   AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
      OR (g.scope_key=p_scope AND (g.scope_id IS NULL OR g.scope_id=p_scope_id))))
 THEN RETURN NULL; END IF;
 SELECT min(g.starts_at) INTO v_next_window FROM public.canonical_access_grants g
 WHERE g.organization_id=p_tenant AND g.module_key=v_contract.module_key AND g.revoked_at IS NULL
 AND g.id IS DISTINCT FROM p_exclude AND g.starts_at>v_now
 AND ((g.user_id=p_recipient AND g.effect='allow' AND g.permission_key=v_contract.permission_key
       AND g.scope_key=p_scope AND (g.scope_id IS NULL OR g.scope_id=p_scope_id))
  OR (g.user_id IN (v_actor,p_recipient) AND g.effect='deny'
      AND (g.permission_key='READ' OR g.user_id=v_actor AND g.permission_key='SHARE')
      AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
        OR (g.scope_key=p_scope AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)))));
 IF EXISTS(SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_tenant AND g.user_id=p_recipient
    AND g.module_key=v_contract.module_key AND g.permission_key=v_contract.permission_key
    AND g.scope_key=p_scope AND (g.scope_id IS NULL OR g.scope_id=p_scope_id) AND g.effect='allow'
    AND g.revoked_at IS NULL AND g.id IS DISTINCT FROM p_exclude AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now))
 THEN RETURN NULL; END IF;
 RETURN least(v_now+v_contract.lifetime,v_actor_end,v_recipient_end,v_independent_end,v_next_window);
END
$cap$;

CREATE FUNCTION p6one_admin_access_delegation.business_object_offer(p_tenant uuid,p_recipient uuid,p_scope text,p_scope_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $offer$
DECLARE v_cap timestamptz; v_options jsonb:='[]'::jsonb;
BEGIN
 v_cap:=p6one_admin_access_delegation.business_object_offer_cap(p_tenant,p_recipient,p_scope,p_scope_id);
 IF v_cap>statement_timestamp() THEN
  SELECT jsonb_build_array(jsonb_build_object('module_key',c.module_key,'permission_key',c.permission_key,
    'scope_key',c.scope_key,'max_ends_at',v_cap)) INTO v_options
  FROM p6one_admin_access_delegation.business_object_contracts() c WHERE c.scope_key=p_scope;
 END IF;
 RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_recipient,'scope_key',p_scope,'scope_id',p_scope_id,
   'checked_at',statement_timestamp(),'options',v_options);
END
$offer$;

REVOKE ALL ON FUNCTION p6one_admin_access_delegation.business_object_contracts(),
 p6one_admin_access_delegation.business_object_exists(uuid,text,uuid),
 p6one_admin_access_delegation.business_object_veto(uuid,text,uuid),
 p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid),
 p6one_admin_access_delegation.business_object_offer(uuid,uuid,text,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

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
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence
 LOOP
  v_definition:=pg_get_functiondef(change.signature::regprocedure);
  IF cardinality(string_to_array(v_definition,change.old_value)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_PUBLISHED_ORDER_DELEGATION_ANCHOR_DRIFT %',change.sequence; END IF;
  EXECUTE replace(v_definition,change.old_value,change.new_value);
 END LOOP;

 -- The captured block is checked against the exact published projection before
 -- being replaced by the same negative decision used by the resolver and offer.
 v_definition:=pg_get_functiondef('p6one_delivery.order_consultation(uuid,uuid)'::regprocedure);
 v_old:=substring(v_definition FROM '(?s)\) OR EXISTS \(\n   SELECT FROM public.platform_access_grants g.*?\n \) THEN RAISE EXCEPTION');
 IF v_old IS NULL OR cardinality(string_to_array(v_definition,v_old)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_PUBLISHED_ORDER_CONSULTATION_ANCHOR_DRIFT'; END IF;
 v_new:=$new$) OR p6one_admin_access_delegation.business_object_veto(p_tenant,'published_sales_order',v_actor) THEN RAISE EXCEPTION$new$;
 EXECUTE replace(v_definition,v_old,v_new);
END
$patch$;
DO $verify$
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
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_PUBLISHED_ORDER_DELEGATION_RESULT_DRIFT'; END IF;
END
$verify$;
NOTIFY pgrst,'reload schema';
COMMIT;
