BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $revoke$
BEGIN
 IF EXISTS (SELECT FROM public.canonical_access_grants g
  WHERE g.module_key='documents' AND g.permission_key='EXPORT' AND g.scope_key='document'
    AND g.effect='allow' AND g.revoked_at IS NULL AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
    AND p6one_admin_access_delegation.provenance(g.organization_id,g.id))
 THEN RAISE EXCEPTION 'ADM_GED_AUDIENCE_REVOKE_MANAGED_GRANTS_FIRST'; END IF;
END $revoke$;
DO $patch$
DECLARE c record; definition text;
BEGIN
 FOR c IN SELECT * FROM (VALUES
  (1,'public.p6_ged_exact_version_export(uuid,uuid,uuid)',$old$restitution-orion-v2.pdf',false),false)
 OR p6one_demo_ged.managed_version_download(p_tenant,p_document,p_version)$old$,$new$restitution-orion-v2.pdf',false),false)$new$),
  (2,'p6one_demo_ged.object_allowed(text,boolean)',$old$  ELSIF export_allowed IS NOT TRUE THEN
    IF p_write OR cardinality(parts)<>4 OR NOT p6one_demo_ged.managed_version_download(tenant,document,parts[3]::uuid)
    THEN RETURN false; END IF;
  END IF;$old$,$new$  ELSIF export_allowed IS NOT TRUE THEN RETURN false; END IF;$new$),
  (3,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$old$        ELSE p_permission='READ' OR (p_module,p_permission,p_scope)=('documents','EXPORT','document') END$old$,$new$        ELSE p_permission='READ' END$new$),
  (4,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$old$    OR (p_permission NOT IN ('READ','WRITE','APPROVE')
       AND (p_module,p_permission,p_scope) IS DISTINCT FROM ('documents','EXPORT','document'))$old$,$new$    OR p_permission NOT IN ('READ','WRITE','APPROVE')$new$),
  (5,'p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)',$old$) proof HAVING count(proof.ends_at)=CASE WHEN v_contract.object_type='private_ged_version' THEN 3 ELSE 2 END;$old$,$new$) proof HAVING count(proof.ends_at)=2;$new$),
  (6,'p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)',$old$  FROM (SELECT unnest(CASE WHEN v_contract.object_type='private_ged_version' THEN ARRAY['READ','SHARE','EXPORT']
                          ELSE ARRAY['READ','SHARE'] END)) required(permission_key)
  CROSS JOIN LATERAL ($old$,$new$  FROM (VALUES ('READ'),('SHARE')) required(permission_key)
  CROSS JOIN LATERAL ($new$),
  (7,'p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)',$old$ IF v_contract.object_type='private_ged_version' AND (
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
  SELECT min(proof.ends_at)$old$,$new$ IF public.is_platform_superadmin() IS NOT TRUE THEN
  SELECT min(proof.ends_at)$new$),
  (8,'p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)',$old$ SELECT CASE WHEN p_type='private_ged_version' THEN p6one_demo_ged.managed_version_veto(p_tenant,NULL,p_user)
 WHEN p_type IN ('published_sales_order'$old$,$new$ SELECT CASE WHEN p_type IN ('published_sales_order'$new$),
  (9,'p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)',$old$ WHEN 'private_ged_version' THEN
  PERFORM FROM public.document_versions v JOIN public.platform_document_catalog d
    ON d.id=v.document_id AND d.organization_id=v.organization_id
  WHERE v.organization_id=p_tenant AND v.id=p_object
    AND p6one_demo_ged.managed_version_path(p_tenant,d.id,v.id) IS NOT NULL
  FOR SHARE OF v,d;
 WHEN 'published_sales_order' THEN$old$,$new$ WHEN 'published_sales_order' THEN$new$),
  (10,'p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)',$old$ WHEN p_type='private_ged_version' THEN p6one_demo_ged.managed_version_path(p_tenant,NULL,p_object) IS NOT NULL
 WHEN p_type='published_sales_order' THEN EXISTS ($old$,$new$ WHEN p_type='published_sales_order' THEN EXISTS ($new$),
  (11,'p6one_admin_access_delegation.business_object_contracts()',$old$ARRAY['external','manager','member','user']),
       ('document','documents','EXPORT','private_ged_version',interval '2 hours',ARRAY['manager','member','user'])) c(scope_key,module_key,permission_key,object_type,lifetime,recipient_roles)$old$,$new$ARRAY['external','manager','member','user'])) c(scope_key,module_key,permission_key,object_type,lifetime,recipient_roles)$new$)
 ) edits(position,signature,before_text,after_text) ORDER BY position
 LOOP
   definition:=pg_get_functiondef(c.signature::regprocedure);
   IF cardinality(string_to_array(definition,c.before_text)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_GED_AUDIENCE_ANCHOR_DRIFT %',c.signature; END IF;
   EXECUTE replace(definition,c.before_text,c.after_text);
 END LOOP;
END $patch$;
DROP FUNCTION p6one_demo_ged.managed_version_download(uuid,uuid,uuid);
DROP FUNCTION p6one_demo_ged.managed_version_veto(uuid,uuid,uuid);
DROP FUNCTION p6one_demo_ged.managed_version_path(uuid,uuid,uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
