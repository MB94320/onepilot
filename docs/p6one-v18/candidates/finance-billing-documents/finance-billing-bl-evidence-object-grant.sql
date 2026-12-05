-- Make the existing operator aware of the precise frozen Finance delivery note.
-- This does not assign access on installation. Its existing CREATE and REVOKE
-- commands retain their authority, expiry and provenance checks.
BEGIN;

CREATE FUNCTION p6one_admin_access_delegation.billing_bl_review_finance_veto(p_tenant uuid,p_user uuid)
RETURNS boolean LANGUAGE sql SET search_path=pg_catalog AS $veto$
 SELECT EXISTS (
   SELECT FROM public.platform_access_grants g
   WHERE g.organization_id=p_tenant AND g.module_key='finance'
     AND (g.user_id=p_user OR EXISTS (SELECT FROM public.hr_employees e
       WHERE e.organization_id=p_tenant AND e.user_id=p_user AND e.id=g.employee_id))
     AND g.effect='deny' AND g.status='active' AND g.suspended_at IS NULL AND g.archived_at IS NULL
     AND (g.starts_at IS NULL OR g.starts_at<=statement_timestamp())
     AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
     AND (coalesce(cardinality(g.submodule_keys),0)=0 OR EXISTS (
       SELECT FROM unnest(g.submodule_keys) AS submodule(key)
       WHERE lower(regexp_replace(key,'^[[:space:]]+|[[:space:]]+$','','g'))='finance.billing'
     ))
     AND (coalesce(cardinality(g.action_keys),0)=0 OR EXISTS (
       SELECT FROM unnest(g.action_keys) AS action(key) WHERE lower(btrim(key))='view'
     ))
 )
$veto$;
REVOKE ALL ON FUNCTION p6one_admin_access_delegation.billing_bl_review_finance_veto(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_admin_access_delegation.billing_bl_review_offer_allowed(p_tenant uuid,p_recipient uuid,p_draft uuid)
RETURNS boolean LANGUAGE plpgsql SET search_path=pg_catalog AS $offer$
DECLARE v_reference text;
BEGIN
 SELECT r.reference INTO v_reference FROM p6one_billing_drafts.issued_references r
 WHERE r.organization_id=p_tenant AND r.draft_id=p_draft AND r.document_type='bl';
 IF v_reference IS NULL OR p6one_commercial.feature_entitled(p_tenant,'module.documents') IS NOT TRUE
 OR p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,'documents')
 OR p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,'projects')
 OR p6one_demo_ged.managed_version_veto(p_tenant,NULL,p_recipient) IS NOT FALSE
 OR NOT EXISTS (
   SELECT FROM public.organization_members m JOIN public.canonical_role_permissions rp
     ON rp.role_key=CASE WHEN m.role='user' THEN 'member' ELSE m.role END
   WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND rp.module_key='documents' AND rp.permission_key='APPROVE'
 ) THEN RETURN false; END IF;
 -- The delegator must already be able to consult the exact BL and all of its
 -- predecessor objects. The recipient's effective privileges are rechecked
 -- by the GED review consumer on every access using their real session.
 PERFORM p6one_billing_drafts.read_accepted_bl_source(p_tenant,v_reference,false);
 RETURN true;
EXCEPTION WHEN insufficient_privilege OR no_data_found THEN RETURN false;
END
$offer$;
REVOKE ALL ON FUNCTION p6one_admin_access_delegation.billing_bl_review_offer_allowed(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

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
 ORDER BY sequence_no
 LOOP
  target:=to_regprocedure(change.signature);
  IF target IS NULL THEN RAISE EXCEPTION 'BILLING_BL_GRANT_OPERATOR_MISSING: %',change.signature; END IF;
  definition:=pg_get_functiondef(target);
  IF (change.signature<>'p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)' OR change.sequence_no=5)
     AND NOT EXISTS (SELECT FROM pg_proc WHERE oid=target AND md5(prosrc)=change.predecessor)
     OR strpos(definition,change.old_anchor)=0
  THEN RAISE EXCEPTION 'BILLING_BL_GRANT_OPERATOR_CONTRACT_CHANGED: %',change.signature; END IF;
  EXECUTE replace(definition,change.old_anchor,change.new_anchor);
 END LOOP;

END
$patch$;
COMMIT;
