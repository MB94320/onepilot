-- Withdraw active review grants through the canonical operator before rolling back.
BEGIN;
DO $guard$
BEGIN
 IF EXISTS (SELECT FROM public.canonical_access_grants g
   JOIN p6one_billing_drafts.bl_evidence_intakes i
     ON i.organization_id=g.organization_id AND i.version_id=g.scope_id
   WHERE g.module_key='documents' AND g.permission_key='APPROVE' AND g.scope_key='document'
     AND g.revoked_at IS NULL AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
     AND p6one_admin_access_delegation.provenance(g.organization_id,g.id))
 THEN RAISE EXCEPTION 'BL_EVIDENCE_REVIEW_GRANTS_MUST_BE_WITHDRAWN'; END IF;
END
$guard$;
DO $patch$
DECLARE change record; definition text; target regprocedure;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'p6one_admin_access_delegation.business_object_contracts()','4744330698177ef528fbdcaaafdf44c6',$before$('document','finance','READ','issued_billing_bl',interval '2 hours',ARRAY['manager','member','user'])) c(scope_key$before$,$after$('document','finance','READ','issued_billing_bl',interval '2 hours',ARRAY['manager','member','user']),
       ('document','documents','APPROVE','pending_billing_bl_evidence',interval '2 hours',ARRAY['manager','member','user'])) c(scope_key$after$),
  (2,'p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)','41a33bad70957342962213ff0b414e70',$before$ WHEN p_type='issued_billing_bl' THEN EXISTS ($before$,$after$ WHEN p_type='pending_billing_bl_evidence' THEN EXISTS (
  SELECT FROM p6one_billing_drafts.bl_evidence_review_version(p_tenant,p_object)
 )
 WHEN p_type='issued_billing_bl' THEN EXISTS ($after$),
  (3,'p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)','7007899c4a68a80b8e9f0d15587b0d00',$before$ WHEN 'issued_billing_bl' THEN$before$,$after$ WHEN 'pending_billing_bl_evidence' THEN
  PERFORM FROM p6one_billing_drafts.bl_evidence_review_version(p_tenant,p_object) b
   JOIN public.document_versions v ON v.organization_id=p_tenant AND v.id=p_object
   JOIN public.platform_document_catalog d ON d.organization_id=v.organization_id AND d.id=b.document_id
   WHERE b.pending FOR SHARE OF v,d;
 WHEN 'issued_billing_bl' THEN$after$),
  (4,'p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)','8194255bdc80c5d0a1d0eb73108973b1',$before$ WHEN p_type='issued_billing_bl' THEN$before$,$after$ WHEN p_type='pending_billing_bl_evidence' THEN p6one_demo_ged.managed_version_veto(p_tenant,NULL,p_user)
 WHEN p_type='issued_billing_bl' THEN$after$),
  (5,'p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)','24700ab02b1d9e9f663d6d3f7c12cbf7',$before$ IF v_contract.object_type='issued_billing_bl' THEN$before$,$after$ IF v_contract.object_type='pending_billing_bl_evidence' AND (
   (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR
   p6one_billing_drafts.bl_evidence_review_offer(p_tenant,p_scope_id,p_recipient) IS NOT TRUE
 ) THEN RETURN NULL; END IF;
 IF v_contract.object_type='issued_billing_bl' THEN$after$),
  (6,'p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)',NULL,$before$WHEN v_contract.object_type='private_ged_version' THEN ARRAY['READ','SHARE','EXPORT']
                          ELSE ARRAY['READ','SHARE'] END$before$,$after$WHEN v_contract.object_type='private_ged_version' THEN ARRAY['READ','SHARE','EXPORT']
                          WHEN v_contract.object_type='pending_billing_bl_evidence' THEN ARRAY['READ','SHARE','APPROVE']
                          ELSE ARRAY['READ','SHARE'] END$after$),
  (7,'p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)',NULL,$before$CASE WHEN v_contract.object_type='private_ged_version' THEN 3 ELSE 2 END;$before$,$after$CASE WHEN v_contract.object_type IN ('private_ged_version','pending_billing_bl_evidence') THEN 3 ELSE 2 END;$after$),
  (8,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','d446eda60b4efa563a0d9d7467d9170b',$before$AND v_permission='APPROVE'
         AND NOT p6one_admin_access_delegation.approval_membership$before$,$after$AND v_permission='APPROVE'
         AND NOT v_business_scope
         AND NOT p6one_admin_access_delegation.approval_membership$after$),
  (9,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','1a89c8f989423ad4d4d8a83ea6db3e8e',$before$           OR (p_module,p_permission,p_scope)=('documents','EXPORT','document')$before$,$after$           OR (p_module,p_permission,p_scope)=('documents','EXPORT','document')
           OR (v_business_scope AND v_business_contract.object_type='pending_billing_bl_evidence'
               AND (SELECT b.pending FROM p6one_billing_drafts.bl_evidence_review_version(p_tenant,p_object) b) IS TRUE
               AND public.p6one_authorize(p_tenant,'documents','APPROVE','tenant',NULL) IS TRUE
               AND public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS TRUE)$after$),
  (10,'public.p6one_authorization_decision(uuid,text,text,text,uuid)','a2b19f90b0ae012f012b56197109eac5',$before$    CASE p6one_admin_access_delegation.exact_authority(p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id)
    WHEN 'exact_delegation'$before$,$after$    IF (p_module_key,upper(p_permission_key),p_scope_key)=('documents','APPROVE','document') THEN
      RETURN jsonb_build_object('allowed',false,'code','ROLE_DENIED','source','role');
    END IF;
    CASE p6one_admin_access_delegation.exact_authority(p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id)
    WHEN 'exact_delegation'$after$),
  (11,'public.p6one_authorization_decision(uuid,text,text,text,uuid)',NULL,$before$      AND NOT (g.module_key='finance' AND g.permission_key='READ' AND g.scope_key='finance.overview'$before$,$after$      AND NOT (g.module_key='documents' AND g.permission_key='APPROVE' AND g.scope_key='document'
        AND p6one_admin_access_delegation.provenance(g.organization_id,g.id))
      AND NOT (g.module_key='finance' AND g.permission_key='READ' AND g.scope_key='finance.overview'$after$),
  (12,'p6one_billing_drafts.bl_evidence_review_sources(uuid,text)','aa2bfdefebfa43ae5672ed7985d351f3',$before$   AND public.p6one_authorize(p_tenant,'documents','READ','document',d.id) IS TRUE
   AND public.p6one_authorize(p_tenant,'documents','APPROVE','document',d.id) IS TRUE
   AND public.p6one_authorize(p_tenant,'documents','READ','document',v.id) IS TRUE
   AND public.p6one_authorize(p_tenant,'documents','APPROVE','document',v.id) IS TRUE;$before$,$after$   AND p6one_billing_drafts.bl_evidence_review_veto(p_tenant,d.id,v.id,v_actor) IS FALSE
   AND (
      (public.p6one_authorize(p_tenant,'documents','READ','document',d.id) IS TRUE
       AND public.p6one_authorize(p_tenant,'documents','APPROVE','document',d.id) IS TRUE
       AND public.p6one_authorize(p_tenant,'documents','READ','document',v.id) IS TRUE
       AND public.p6one_authorize(p_tenant,'documents','APPROVE','document',v.id) IS TRUE)
      OR (
       public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS TRUE
       AND p6one_admin_access_delegation.exact_authority(p_tenant,'documents','APPROVE','document',v.id)='exact_delegation'
      )
   );$after$)
 ) AS patches(sequence_no,signature,predecessor,before_text,after_text)
 ORDER BY sequence_no DESC
 LOOP
  target:=to_regprocedure(change.signature);
  IF target IS NULL THEN RAISE EXCEPTION 'BL_EVIDENCE_REVIEW_CONTRACT_MISSING: %',change.signature; END IF;
  definition:=pg_get_functiondef(target);
  IF strpos(definition,change.after_text)=0
  THEN RAISE EXCEPTION 'BL_EVIDENCE_REVIEW_CONTRACT_CHANGED: %',change.signature; END IF;
  EXECUTE replace(definition,change.after_text,change.before_text);
 END LOOP;
 IF EXISTS (SELECT FROM (VALUES ('p6one_admin_access_delegation.business_object_contracts()','4744330698177ef528fbdcaaafdf44c6'),('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)','41a33bad70957342962213ff0b414e70'),('p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)','7007899c4a68a80b8e9f0d15587b0d00'),('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)','8194255bdc80c5d0a1d0eb73108973b1'),('p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)','24700ab02b1d9e9f663d6d3f7c12cbf7'),('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','d446eda60b4efa563a0d9d7467d9170b'),('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','1a89c8f989423ad4d4d8a83ea6db3e8e'),('public.p6one_authorization_decision(uuid,text,text,text,uuid)','a2b19f90b0ae012f012b56197109eac5'),('p6one_billing_drafts.bl_evidence_review_sources(uuid,text)','aa2bfdefebfa43ae5672ed7985d351f3')) wanted(signature,body_hash)
   WHERE NOT EXISTS (SELECT FROM pg_proc WHERE oid=to_regprocedure(wanted.signature) AND md5(prosrc)=wanted.body_hash))
 THEN RAISE EXCEPTION 'BL_EVIDENCE_REVIEW_ROLLBACK_MISMATCH'; END IF;
END
$patch$;
DROP FUNCTION  p6one_billing_drafts.bl_evidence_review_offer(uuid,uuid,uuid),
 p6one_billing_drafts.bl_evidence_review_veto(uuid,uuid,uuid,uuid),
p6one_billing_drafts.bl_evidence_review_version(uuid,uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
