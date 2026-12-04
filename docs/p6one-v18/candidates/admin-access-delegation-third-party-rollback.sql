-- Revoke all managed client/supplier delegations before rollback. No data or audit is removed.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
LOCK TABLE public.canonical_access_grants IN SHARE ROW EXCLUSIVE MODE;
DO $precondition$
BEGIN
 IF EXISTS(SELECT FROM public.canonical_access_grants g
  WHERE g.module_key='commerce' AND g.permission_key='READ' AND g.scope_key IN ('client','supplier')
    AND g.revoked_at IS NULL AND p6one_admin_access_delegation.provenance(g.organization_id,g.id))
 THEN RAISE EXCEPTION 'ADM_THIRD_PARTY_REVOKE_MANAGED_GRANTS_FIRST'; END IF;
END
$precondition$;
DROP FUNCTION public.p6_commerce_party_summary(uuid,text,uuid);
DROP FUNCTION p6one_delivery.third_party_summary(uuid,text,uuid);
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
   IF cardinality(string_to_array(definition,c.after_text)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_THIRD_PARTY_ROLLBACK_ANCHOR_DRIFT %',c.signature; END IF;
   EXECUTE replace(definition,c.after_text,c.before_text);
 END LOOP;
END
$patch$;
DROP FUNCTION p6one_admin_access_delegation.lock_business_object(uuid,text,uuid);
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
 OR (SELECT count(*) FROM public.canonical_scope_registry
     WHERE scope_key IN ('client','supplier') AND resource_bound)<>2
 OR (SELECT count(*) FROM pg_class WHERE oid IN (
       'public.external_organizations'::regclass,'public.contacts'::regclass
     ) AND relrowsecurity)<>2
 THEN RAISE EXCEPTION 'ADM_THIRD_PARTY_BASELINE_DRIFT'; END IF;
END
$verify$;

NOTIFY pgrst,'reload schema';
COMMIT;
