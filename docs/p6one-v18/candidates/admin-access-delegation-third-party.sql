-- Read one active client or supplier identity through the existing exact delegation contract.
-- Directory, contacts, Finance, and all tenant-wide policies retain their existing gates.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $verify$
BEGIN
 IF EXISTS(SELECT FROM (VALUES
   ('p6one_admin_access_delegation.business_object_contracts()','69c5091845cfb242c1d797f7e8bf93f1'),
   ('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)','b3e5fcdf4f41966d1cf8a8239978ed45'),
   ('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)','1dec58278bf8d805d590cc3631a91246')
 ) e(signature,body_hash) LEFT JOIN pg_proc f ON f.oid=to_regprocedure(e.signature)
 WHERE md5(f.prosrc) IS DISTINCT FROM e.body_hash OR f.proowner<>'postgres'::regrole OR f.prosecdef)
 OR NOT EXISTS(SELECT FROM pg_proc f WHERE
   f.oid=to_regprocedure('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)')
   AND md5(f.prosrc)='644c54979c05d448020b2cda456a961c' AND f.proowner='postgres'::regrole AND f.prosecdef)
 OR to_regprocedure('public.p6_commerce_party_summary(uuid,text,uuid)') IS NOT NULL
 OR to_regprocedure('p6one_delivery.third_party_summary(uuid,text,uuid)') IS NOT NULL
 OR (SELECT count(*) FROM public.canonical_scope_registry
     WHERE scope_key IN ('client','supplier') AND resource_bound)<>2
 OR (SELECT count(*) FROM pg_class WHERE oid IN (
       'public.external_organizations'::regclass,'public.contacts'::regclass
     ) AND relrowsecurity)<>2
 THEN RAISE EXCEPTION 'ADM_THIRD_PARTY_BASELINE_DRIFT'; END IF;
END
$verify$;

CREATE FUNCTION p6one_admin_access_delegation.lock_business_object(p_tenant uuid,p_type text,p_object uuid)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $lock$
BEGIN
 CASE p_type
 WHEN 'published_sales_order' THEN
  PERFORM FROM public.commercial_documents d WHERE d.id=p_object AND d.organization_id=p_tenant
    AND d.document_type='order' FOR SHARE;
 WHEN 'active_client','active_supplier' THEN
  PERFORM FROM public.external_organizations party WHERE party.id=p_object AND party.organization_id=p_tenant
    AND party.status='ACTIVE' AND CASE p_type WHEN 'active_client' THEN 'client' ELSE 'supplier' END=ANY(party.roles)
  FOR SHARE;
 ELSE
  RETURN false;
 END CASE;
 RETURN FOUND;
END
$lock$;
REVOKE ALL ON FUNCTION p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE c record; definition text;
BEGIN
 FOR c IN SELECT * FROM (VALUES
   ('p6one_admin_access_delegation.business_object_contracts()',
    $old$ARRAY['external','manager','member','user'])) c($old$,
    $new$ARRAY['external','manager','member','user']),
       ('client','commerce','READ','active_client',interval '2 hours',ARRAY['external','manager','member','user']),
       ('supplier','commerce','READ','active_supplier',interval '2 hours',ARRAY['external','manager','member','user'])) c($new$),
   ('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)',
    $old$ WHEN p_type='published_sales_order' THEN EXISTS ($old$,
    $new$ WHEN p_type IN ('active_client','active_supplier') THEN EXISTS (
  SELECT FROM public.external_organizations party
  WHERE party.organization_id=p_tenant AND party.id=p_object AND party.status='ACTIVE'
    AND CASE p_type WHEN 'active_client' THEN 'client' ELSE 'supplier' END=ANY(party.roles)
 )
 WHEN p_type='published_sales_order' THEN EXISTS ($new$),
   ('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)',
    $old$SELECT CASE p_type WHEN 'published_sales_order' THEN EXISTS ($old$,
    $new$SELECT CASE WHEN p_type IN ('published_sales_order','active_client','active_supplier') THEN EXISTS ($new$),
   ('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)',
    $old$lower(btrim(entry.key))='commandes'$old$,
    $new$lower(btrim(entry.key))=ANY(CASE p_type WHEN 'published_sales_order' THEN ARRAY['commandes']
     ELSE ARRAY['tiers','organisations & contacts','organizations & contacts'] END)$new$),
   ('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)',
    $old$lower(btrim(k))='commandes'$old$,
    $new$lower(btrim(k))=ANY(CASE p_type WHEN 'published_sales_order' THEN ARRAY['commandes']
     ELSE ARRAY['tiers','organisations & contacts','organizations & contacts'] END)$new$),
   ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',
    $old$PERFORM FROM public.commercial_documents d WHERE d.id=v_scope_id AND d.organization_id=p_tenant
       AND d.document_type='order' FOR SHARE;$old$,
    $new$PERFORM FROM p6one_admin_access_delegation.lock_business_object(p_tenant,v_business_contract.object_type,v_scope_id) locked(result)
       WHERE locked.result IS TRUE;$new$)
 ) edits(signature,before_text,after_text)
 LOOP
   definition:=pg_get_functiondef(c.signature::regprocedure);
   IF cardinality(string_to_array(definition,c.before_text)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_THIRD_PARTY_ANCHOR_DRIFT %',c.signature; END IF;
   EXECUTE replace(definition,c.before_text,c.after_text);
 END LOOP;
END
$patch$;

CREATE FUNCTION p6one_delivery.third_party_summary(p_tenant uuid,p_scope text,p_object uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $summary$
DECLARE
 v_type text;
 v_name text;
BEGIN
 IF p_scope NOT IN ('client','supplier') OR p_scope IS NULL THEN
  RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT c.object_type INTO v_type FROM p6one_admin_access_delegation.business_object_contracts() c
 WHERE c.scope_key=p_scope AND c.module_key='commerce' AND c.permission_key='READ';
 IF NOT FOUND OR auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  OR p6one_session_read.require_active(true) IS NULL
  OR p6one_admin_access_delegation.business_object_exists(p_tenant,v_type,p_object) IS NOT TRUE
  OR p6one_admin_access_delegation.business_object_veto(p_tenant,v_type,auth.uid())
  OR public.p6one_authorize(p_tenant,'commerce','READ',p_scope,p_object) IS NOT TRUE
  OR p6one_admin_access_delegation.exact_authority(p_tenant,'commerce','READ',p_scope,p_object)
     IS DISTINCT FROM 'exact_delegation'
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 SELECT party.legal_name INTO v_name FROM public.external_organizations party
 WHERE party.organization_id=p_tenant AND party.id=p_object AND party.status='ACTIVE'
   AND p_scope=ANY(party.roles);
 IF NOT FOUND OR nullif(btrim(v_name),'') IS NULL OR length(v_name)>500
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('organizationId',p_tenant,'id',p_object,'role',p_scope,'legalName',v_name);
END
$summary$;
REVOKE ALL ON FUNCTION p6one_delivery.third_party_summary(uuid,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_delivery.third_party_summary(uuid,text,uuid) TO authenticated;

CREATE FUNCTION public.p6_commerce_party_summary(p_tenant uuid,p_scope text,p_object uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $api$
 SELECT p6one_delivery.third_party_summary(p_tenant,p_scope,p_object)
$api$;
REVOKE ALL ON FUNCTION public.p6_commerce_party_summary(uuid,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_commerce_party_summary(uuid,text,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
