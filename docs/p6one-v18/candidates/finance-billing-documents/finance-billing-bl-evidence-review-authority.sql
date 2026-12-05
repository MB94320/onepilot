-- Add one canonical GED approval contract for an exact private BL evidence version.
-- No grant is installed. Approval still requires both the recipient's GED role and
-- the authorized frozen billing source; the pending file is only readable in review.
BEGIN;

CREATE FUNCTION p6one_billing_drafts.bl_evidence_review_version(p_tenant uuid,p_version uuid)
RETURNS TABLE(document_id uuid,bl_reference text,pending boolean)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $version$
 SELECT d.id,i.bl_reference,d.status='draft' AND v.status='PENDING'
 FROM p6one_billing_drafts.bl_evidence_intakes i
 JOIN public.platform_document_catalog d ON d.organization_id=i.organization_id AND d.id=i.document_id
 JOIN public.document_versions v ON v.organization_id=i.organization_id AND v.document_id=d.id AND v.id=i.version_id
 JOIN p6one_billing_drafts.issued_references bl ON bl.organization_id=i.organization_id
   AND bl.reference=i.bl_reference AND bl.document_type='bl' AND bl.draft_id::text=d.source_reference
 JOIN storage.objects f ON f.bucket_id='p6one-demo360-private' AND f.name=i.path AND f.owner_id::text=i.reserved_by::text
 JOIN storage.buckets b ON b.id=f.bucket_id AND b.public IS FALSE
 WHERE i.organization_id=p_tenant AND i.version_id=p_version
   AND d.archived_at IS NULL AND d.module_key='finance' AND d.category='bl_client_acceptance' AND d.file_format='PDF'
   AND v.classification='INTERNAL' AND v.metadata->>'privateFileReference'='storage://'||f.bucket_id||'/'||i.path
   AND f.metadata->>'mimetype'='application/pdf'
   AND CASE WHEN f.metadata->>'size' ~ '^[0-9]{1,8}$' THEN (f.metadata->>'size')::integer BETWEEN 8 AND 10485760 ELSE false END
   AND ((d.status='draft' AND v.status='PENDING') OR (d.status='approved' AND v.status='ACTIVE'))
$version$;

CREATE FUNCTION p6one_billing_drafts.bl_evidence_review_veto(p_tenant uuid,p_document uuid,p_version uuid,p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $veto$
 SELECT p6one_demo_ged.managed_version_veto(p_tenant,p_version,p_user) OR EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=p_user AND g.module_key='documents'
     AND g.permission_key='APPROVE' AND g.effect='deny' AND g.revoked_at IS NULL
     AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
     AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
        OR (g.scope_key='document' AND (g.scope_id IS NULL OR g.scope_id IN(p_document,p_version))))
 ) OR EXISTS (
   SELECT FROM public.platform_access_grants g
   WHERE g.organization_id=p_tenant AND g.module_key='documents'
     AND (g.user_id=p_user OR EXISTS(SELECT FROM public.hr_employees e
       WHERE e.organization_id=p_tenant AND e.user_id=p_user AND e.id=g.employee_id))
     AND g.effect='deny' AND g.status='active' AND g.archived_at IS NULL AND g.suspended_at IS NULL
     AND (g.starts_at IS NULL OR g.starts_at<=statement_timestamp()) AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
     AND (coalesce(cardinality(g.submodule_keys),0)=0 OR 'catalogue'=ANY(g.submodule_keys))
     AND CASE WHEN coalesce(cardinality(g.action_keys),0)>0 THEN g.action_keys && ARRAY['approve','issue']
       ELSE lower(btrim(g.access_level))='admin' END
 )
$veto$;

CREATE FUNCTION p6one_billing_drafts.bl_evidence_review_offer(p_tenant uuid,p_version uuid,p_recipient uuid)
RETURNS boolean LANGUAGE plpgsql SET search_path=pg_catalog AS $offer$
DECLARE v_actor uuid:=auth.uid(); v_document uuid; v_reference text; v_bl uuid;
BEGIN
 SELECT b.document_id,b.bl_reference INTO v_document,v_reference
 FROM p6one_billing_drafts.bl_evidence_review_version(p_tenant,p_version) b WHERE b.pending;
 IF NOT FOUND OR v_actor IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
   OR p6one_session_read.require_active(true) IS NULL
   OR NOT EXISTS (SELECT FROM p6one_billing_drafts.bl_evidence_intakes i
                  WHERE i.organization_id=p_tenant AND i.version_id=p_version AND i.reserved_by<>p_recipient)
   OR p6one_billing_drafts.bl_evidence_review_veto(p_tenant,v_document,p_version,v_actor) IS NOT FALSE
   OR p6one_billing_drafts.bl_evidence_review_veto(p_tenant,v_document,p_version,p_recipient) IS NOT FALSE
   OR public.p6one_authorize(p_tenant,'documents','APPROVE','tenant',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','APPROVE','document',p_version) IS NOT TRUE
   OR NOT EXISTS (SELECT FROM public.organization_members m JOIN public.canonical_role_permissions rp
     ON rp.role_key=CASE WHEN m.role='user' THEN 'member' ELSE m.role END
     WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND rp.module_key='documents' AND rp.permission_key='READ')
 THEN RETURN false; END IF;
 SELECT r.draft_id INTO STRICT v_bl FROM p6one_billing_drafts.issued_references r
 WHERE r.organization_id=p_tenant AND r.reference=v_reference AND r.document_type='bl';
 RETURN p6one_admin_access_delegation.billing_bl_review_offer_allowed(p_tenant,p_recipient,v_bl) IS TRUE;
EXCEPTION WHEN insufficient_privilege OR no_data_found THEN RETURN false;
END
$offer$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.bl_evidence_review_version(uuid,uuid),
 p6one_billing_drafts.bl_evidence_review_veto(uuid,uuid,uuid,uuid),
 p6one_billing_drafts.bl_evidence_review_offer(uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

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
 ORDER BY sequence_no ASC
 LOOP
  target:=to_regprocedure(change.signature);
  IF target IS NULL THEN RAISE EXCEPTION 'BL_EVIDENCE_REVIEW_CONTRACT_MISSING: %',change.signature; END IF;
  definition:=pg_get_functiondef(target);
  IF (change.predecessor IS NOT NULL AND NOT EXISTS (SELECT FROM pg_proc WHERE oid=target AND md5(prosrc)=change.predecessor)) OR strpos(definition,change.before_text)=0
  THEN RAISE EXCEPTION 'BL_EVIDENCE_REVIEW_CONTRACT_CHANGED: %',change.signature; END IF;
  EXECUTE replace(definition,change.before_text,change.after_text);
 END LOOP;
END
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
