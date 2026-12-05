-- Canonical recipient audience for the exact published private GED version.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $verify$
BEGIN
 IF EXISTS(SELECT FROM (VALUES
  ('p6one_admin_access_delegation.business_object_contracts()','1514a9b90ce8cf7a7d7cfa9ed8509f27'),
  ('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)','4b45a82d8653584af2a7f681972e06aa'),
  ('p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)','e5e59ef301446f49e3201e79dc616e7e'),
  ('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)','68a97f18fafa4fb73ff366f6a3c84c7c'),
  ('p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)','0901b64107b43f32b184a2620dccc813'),
  ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','747eb78d0b3212575b8e5f0d5778c7c8'),
  ('p6one_demo_ged.object_allowed(text,boolean)','7a45c1f3a37abb53ef840289901e3111'),
  ('public.p6_ged_exact_version_export(uuid,uuid,uuid)','02c6534e9d1f380e14360aba7148262f')
 ) e(signature,body_hash) LEFT JOIN pg_proc f ON f.oid=to_regprocedure(e.signature)
 WHERE (md5(f.prosrc) IS DISTINCT FROM e.body_hash
   AND NOT (e.signature='p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)'
            AND md5(f.prosrc)='c29dd51d9636549163b822628967b627'))
   OR f.proowner<>'postgres'::regrole)
 OR NOT EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key='document' AND resource_bound)
 THEN RAISE EXCEPTION 'ADM_GED_AUDIENCE_BASELINE_DRIFT'; END IF;
END $verify$;

CREATE FUNCTION p6one_demo_ged.managed_version_path(p_tenant uuid,p_document uuid,p_version uuid)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $path$
 SELECT substring(v.metadata->>'privateFileReference' FROM length('storage://p6one-demo360-private/')+1)
 FROM public.document_versions v JOIN public.platform_document_catalog d
  ON d.organization_id=v.organization_id AND d.id=v.document_id
 WHERE v.organization_id=p_tenant AND v.id=p_version
   AND (p_document IS NULL OR v.document_id=p_document)
   AND v.status='ACTIVE' AND v.classification='internal' AND d.archived_at IS NULL
   AND v.metadata->>'privateFileReference' LIKE
     'storage://p6one-demo360-private/'||p_tenant::text||'/'||v.document_id::text||'/'||p_version::text||'/%'
   AND split_part(v.metadata->>'privateFileReference','/',7) ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$'
   AND cardinality(string_to_array(v.metadata->>'privateFileReference','/'))=7
$path$;
REVOKE ALL ON FUNCTION p6one_demo_ged.managed_version_path(uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_demo_ged.managed_version_veto(p_tenant uuid,p_version uuid,p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $veto$
 SELECT EXISTS (
  SELECT FROM public.canonical_access_grants g
  WHERE g.organization_id=p_tenant AND g.user_id=p_user AND g.module_key='documents'
    AND g.permission_key IN ('READ','EXPORT') AND g.effect='deny' AND g.revoked_at IS NULL
    AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
    AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
      OR (g.scope_key='document' AND (g.scope_id IS NULL OR g.scope_id=p_version OR EXISTS(
        SELECT FROM public.document_versions v WHERE v.organization_id=p_tenant
          AND v.id=p_version AND v.document_id=g.scope_id
      ))))
 ) OR EXISTS (
  SELECT FROM public.platform_access_grants g
  WHERE g.organization_id=p_tenant AND g.module_key='documents'
    AND (g.user_id=p_user OR EXISTS (
      SELECT FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.user_id=p_user AND e.id=g.employee_id
    ))
    AND g.effect='deny' AND g.status='active' AND g.archived_at IS NULL AND g.suspended_at IS NULL
    AND (g.starts_at IS NULL OR g.starts_at<=statement_timestamp()) AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
    AND (coalesce(cardinality(g.submodule_keys),0)=0 OR 'catalogue'=ANY(g.submodule_keys))
    AND CASE WHEN coalesce(cardinality(g.action_keys),0)>0 THEN g.action_keys && ARRAY['view','read','export']
      ELSE coalesce(g.can_export,false) OR lower(btrim(g.access_level)) IN ('view','edit','admin') END
 )
$veto$;
REVOKE ALL ON FUNCTION p6one_demo_ged.managed_version_veto(uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

-- Boolean-only Storage decision. Canonical administration provides the audience.
CREATE FUNCTION p6one_demo_ged.managed_version_download(p_tenant uuid,p_document uuid,p_version uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $download$
 SELECT coalesce(
  auth.uid() IS NOT NULL AND p_document IS NOT NULL
  AND (auth.jwt()->>'aal')='aal2'
  AND public.is_platform_superadmin() IS NOT TRUE
  AND public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS TRUE
  AND p6one_demo_ged.managed_version_path(p_tenant,p_document,p_version) IS NOT NULL
  AND p6one_admin_access_delegation.exact_authority(p_tenant,'documents','EXPORT','document',p_version)='exact_delegation'
  AND NOT p6one_demo_ged.managed_version_veto(p_tenant,p_version,auth.uid()),false)
$download$;
REVOKE ALL ON FUNCTION p6one_demo_ged.managed_version_download(uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_demo_ged.managed_version_download(uuid,uuid,uuid) TO authenticated;

DO $patch$
DECLARE c record; definition text;
BEGIN
 FOR c IN SELECT * FROM (VALUES
  (1,'p6one_admin_access_delegation.business_object_contracts()',$old$ARRAY['external','manager','member','user'])) c(scope_key,module_key,permission_key,object_type,lifetime,recipient_roles)$old$,$new$ARRAY['external','manager','member','user']),
       ('document','documents','EXPORT','private_ged_version',interval '2 hours',ARRAY['manager','member','user'])) c(scope_key,module_key,permission_key,object_type,lifetime,recipient_roles)$new$),
  (2,'p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)',$old$ WHEN p_type='published_sales_order' THEN EXISTS ($old$,$new$ WHEN p_type='private_ged_version' THEN p6one_demo_ged.managed_version_path(p_tenant,NULL,p_object) IS NOT NULL
 WHEN p_type='published_sales_order' THEN EXISTS ($new$),
  (3,'p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)',$old$ WHEN 'published_sales_order' THEN$old$,$new$ WHEN 'private_ged_version' THEN
  PERFORM FROM public.document_versions v JOIN public.platform_document_catalog d
    ON d.id=v.document_id AND d.organization_id=v.organization_id
  WHERE v.organization_id=p_tenant AND v.id=p_object
    AND p6one_demo_ged.managed_version_path(p_tenant,d.id,v.id) IS NOT NULL
  FOR SHARE OF v,d;
 WHEN 'published_sales_order' THEN$new$),
  (4,'p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)',$old$ SELECT CASE WHEN p_type IN ('published_sales_order'$old$,$new$ SELECT CASE WHEN p_type='private_ged_version' THEN p6one_demo_ged.managed_version_veto(p_tenant,NULL,p_user)
 WHEN p_type IN ('published_sales_order'$new$),
  (5,'p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)',$old$ IF public.is_platform_superadmin() IS NOT TRUE THEN
  SELECT min(proof.ends_at)$old$,$new$ IF v_contract.object_type='private_ged_version' AND (
   public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','SHARE','tenant',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','READ','document',p_scope_id) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','SHARE','document',p_scope_id) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','EXPORT','document',p_scope_id) IS NOT TRUE
   OR NOT EXISTS (SELECT FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements pe
     ON pe.plan_version_id=s.plan_version_id AND pe.entitlement_key='module.documents' AND pe.enabled
     WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('active','trialing'))
   OR p6one_demo_ged.managed_version_veto(p_tenant,p_scope_id,v_actor)
   OR p6one_demo_ged.managed_version_veto(p_tenant,p_scope_id,p_recipient)
   OR NOT EXISTS (SELECT FROM public.organization_members m JOIN public.canonical_role_permissions rp
     ON rp.role_key=CASE WHEN m.role='user' THEN 'member' ELSE m.role END
     WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND rp.module_key='documents' AND rp.permission_key='READ')
 ) THEN RETURN NULL; END IF;
 IF public.is_platform_superadmin() IS NOT TRUE THEN
  SELECT min(proof.ends_at)$new$),
  (6,'p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)',$old$  FROM (VALUES ('READ'),('SHARE')) required(permission_key)
  CROSS JOIN LATERAL ($old$,$new$  FROM (SELECT unnest(CASE WHEN v_contract.object_type='private_ged_version' THEN ARRAY['READ','SHARE','EXPORT']
                          ELSE ARRAY['READ','SHARE'] END)) required(permission_key)
  CROSS JOIN LATERAL ($new$),
  (7,'p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)',$old$) proof HAVING count(proof.ends_at)=2;$old$,$new$) proof HAVING count(proof.ends_at)=CASE WHEN v_contract.object_type='private_ged_version' THEN 3 ELSE 2 END;$new$),
  (8,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$old$    OR p_permission NOT IN ('READ','WRITE','APPROVE')$old$,$new$    OR (p_permission NOT IN ('READ','WRITE','APPROVE')
       AND (p_module,p_permission,p_scope) IS DISTINCT FROM ('documents','EXPORT','document'))$new$),
  (9,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$old$        ELSE p_permission='READ' END$old$,$new$        ELSE p_permission='READ' OR (p_module,p_permission,p_scope)=('documents','EXPORT','document') END$new$),
  (10,'p6one_demo_ged.object_allowed(text,boolean)',$old$  ELSIF export_allowed IS NOT TRUE THEN RETURN false; END IF;$old$,$new$  ELSIF export_allowed IS NOT TRUE THEN
    IF p_write OR cardinality(parts)<>4 OR NOT p6one_demo_ged.managed_version_download(tenant,document,parts[3]::uuid)
    THEN RETURN false; END IF;
  END IF;$new$),
  (11,'public.p6_ged_exact_version_export(uuid,uuid,uuid)',$old$restitution-orion-v2.pdf',false),false)$old$,$new$restitution-orion-v2.pdf',false),false)
 OR p6one_demo_ged.managed_version_download(p_tenant,p_document,p_version)$new$)
 ) edits(position,signature,before_text,after_text) ORDER BY position
 LOOP
   definition:=pg_get_functiondef(c.signature::regprocedure);
   IF cardinality(string_to_array(definition,c.before_text)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_GED_AUDIENCE_ANCHOR_DRIFT %',c.signature; END IF;
   EXECUTE replace(definition,c.before_text,c.after_text);
 END LOOP;
END $patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
