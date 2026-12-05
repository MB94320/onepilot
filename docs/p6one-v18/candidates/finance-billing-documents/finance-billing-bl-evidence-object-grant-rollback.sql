BEGIN;
-- Revoke live managed Finance document grants through Administration first so
-- the rollback never leaves an active delegation that has lost its manager.
DO $guard$
BEGIN
 IF EXISTS (
  SELECT FROM public.canonical_access_grants g JOIN public.canonical_audit_events a
    ON a.organization_id=g.organization_id AND a.target_id=g.id
  WHERE g.module_key='finance' AND g.permission_key='READ' AND g.scope_key='document'
    AND g.revoked_at IS NULL AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
    AND a.action_key='admin.access_delegation.create' AND a.result='success'
 ) THEN RAISE EXCEPTION 'BILLING_BL_GRANT_REVOKE_BEFORE_ROLLBACK'; END IF;
END
$guard$;
DO $patch$
DECLARE change record; definition text; target regprocedure;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'p6one_admin_access_delegation.business_object_contracts()','3cb82bb65152fb51ccb1c64aa7f19590',$old$ARRAY['manager','member','user'])) c(scope_key$old$,$new$ARRAY['manager','member','user']),
       ('document','finance','READ','issued_billing_bl',interval '2 hours',ARRAY['manager','member','user'])) c(scope_key$new$),
  (2,'p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)','389ace512525f4333a999b2eccd3578a',$old$ WHEN p_type='published_sales_order' THEN EXISTS ($old$,$new$ WHEN p_type='issued_billing_bl' THEN EXISTS (
  SELECT FROM p6one_billing_drafts.issued_references r
  JOIN p6one_billing_drafts.issued_snapshots s USING (organization_id,reference)
  WHERE r.organization_id=p_tenant AND r.draft_id=p_object AND r.document_type='bl'
    AND EXISTS (SELECT FROM jsonb_array_elements(s.snapshot->'lines') l
      WHERE coalesce(l->>'projectId',s.snapshot->>'projectId') IS NOT NULL)
 )
 WHEN p_type='published_sales_order' THEN EXISTS ($new$),
  (3,'p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)','b90856df6758bda2aae97c745bd9d7b5',$old$ WHEN 'published_sales_order' THEN$old$,$new$ WHEN 'issued_billing_bl' THEN
  PERFORM FROM p6one_billing_drafts.issued_references r JOIN p6one_billing_drafts.issued_snapshots s USING (organization_id,reference)
    WHERE r.organization_id=p_tenant AND r.draft_id=p_object AND r.document_type='bl' FOR SHARE OF r,s;
 WHEN 'published_sales_order' THEN$new$),
  (4,'p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)','718d1e26986bdc4aa2995999d9799797',$old$ WHEN p_type IN ('published_sales_order'$old$,$new$ WHEN p_type='issued_billing_bl' THEN p6one_admin_access_delegation.billing_bl_review_finance_veto(p_tenant,p_user)
 WHEN p_type IN ('published_sales_order'$new$),
  (5,'p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)','cf08b43479b18ba219e99f1bf80b1cc5',$old$c WHERE c.scope_key=p_scope;$old$,$new$c WHERE c.scope_key=p_scope
   AND p6one_admin_access_delegation.business_object_exists(p_tenant,c.object_type,p_scope_id)
   AND NOT EXISTS (SELECT FROM p6one_admin_access_delegation.business_object_contracts() other
     WHERE other.scope_key=p_scope AND other.object_type<>c.object_type
       AND p6one_admin_access_delegation.business_object_exists(p_tenant,other.object_type,p_scope_id));$new$),
  (6,'p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)','cf08b43479b18ba219e99f1bf80b1cc5',$old$ IF public.is_platform_superadmin() IS NOT TRUE THEN$old$,$new$ IF v_contract.object_type='issued_billing_bl' THEN
  IF (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR
     p6one_admin_access_delegation.billing_bl_review_offer_allowed(p_tenant,p_recipient,p_scope_id) IS NOT TRUE
  THEN RETURN NULL; END IF;
 END IF;
 IF public.is_platform_superadmin() IS NOT TRUE THEN$new$),
  (7,'p6one_admin_access_delegation.business_object_offer(uuid,uuid,text,uuid)','cea73cdc6b7f8815348c625108fdb766',$old$FROM p6one_admin_access_delegation.business_object_contracts() c WHERE c.scope_key=p_scope;$old$,$new$FROM p6one_admin_access_delegation.business_object_contracts() c WHERE c.scope_key=p_scope
    AND p6one_admin_access_delegation.business_object_exists(p_tenant,c.object_type,p_scope_id);$new$)
 ) AS patches(sequence_no,signature,predecessor,old_anchor,new_anchor)
 ORDER BY sequence_no DESC
 LOOP
  target:=to_regprocedure(change.signature);
  IF target IS NULL THEN RAISE EXCEPTION 'BILLING_BL_GRANT_OPERATOR_MISSING: %',change.signature; END IF;
  definition:=pg_get_functiondef(target);
  IF strpos(definition,change.new_anchor)=0
  THEN RAISE EXCEPTION 'BILLING_BL_GRANT_ROLLBACK_CONTRACT_CHANGED: %',change.signature; END IF;
  EXECUTE replace(definition,change.new_anchor,change.old_anchor);
 END LOOP;
 IF EXISTS (
  SELECT FROM (VALUES ('p6one_admin_access_delegation.business_object_contracts()','3cb82bb65152fb51ccb1c64aa7f19590'),('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)','389ace512525f4333a999b2eccd3578a'),('p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)','b90856df6758bda2aae97c745bd9d7b5'),('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)','718d1e26986bdc4aa2995999d9799797'),('p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)','cf08b43479b18ba219e99f1bf80b1cc5'),('p6one_admin_access_delegation.business_object_offer(uuid,uuid,text,uuid)','cea73cdc6b7f8815348c625108fdb766')) wanted(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(wanted.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM wanted.body_hash
 ) THEN RAISE EXCEPTION 'BILLING_BL_GRANT_ROLLBACK_FAILED'; END IF;
END
$patch$;
DROP FUNCTION p6one_admin_access_delegation.billing_bl_review_offer_allowed(uuid,uuid,uuid);
DROP FUNCTION p6one_admin_access_delegation.billing_bl_review_finance_veto(uuid,uuid);
COMMIT;
