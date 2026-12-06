\set ON_ERROR_STOP on
\ir finance-source-margins-authority.test.pg.sql

CREATE TABLE public.canonical_access_grants (
 organization_id uuid,user_id uuid,module_key text,permission_key text,effect text,scope_key text,scope_id uuid,
 revoked_at timestamptz,starts_at timestamptz,ends_at timestamptz
);
CREATE TABLE public.hr_employees (organization_id uuid,id uuid,user_id uuid);
ALTER TABLE public.platform_access_grants ADD COLUMN can_export boolean, ADD COLUMN access_level text;
CREATE OR REPLACE FUNCTION p6one_demo_ged.managed_version_veto(p_tenant uuid, p_version uuid, p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_permission text,p_scope text DEFAULT 'tenant',p_object uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $fixture$
 SELECT public.is_organization_member(p_tenant) AND p_module IN ('finance','projects','commerce','documents')
   AND (p_scope<>'project' OR current_setting('fixture.project',true) IS DISTINCT FROM 'denied')
   AND (p_module<>'documents' OR p_scope<>'document' OR current_setting('fixture.author_object_read',true)='granted')
   AND (p_permission='READ' OR p_permission=current_setting('fixture.action',true) OR current_setting('fixture.action',true)='all')
$fixture$;

\ir finance-purchase-author-provenance.sql
SELECT set_config('fixture.actor','00000000-0000-0000-0000-000000000011',false),set_config('fixture.aal','aal2',false),
 set_config('fixture.session','00000000-0000-0000-0000-000000000022',false),set_config('fixture.action','all',false),
 set_config('fixture.finance_legacy','allowed',false),set_config('fixture.author_object_read','missing',false);
DO $proof$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; p uuid:='00000000-0000-0000-0000-000000000101';
 s uuid:='00000000-0000-0000-0000-000000000311'; m date:='2026-04-01'; k uuid; x jsonb; refs jsonb;
 receipt p6one_finance_closure.source_evidence%ROWTYPE; manifest p6one_finance_closure.source_evidence%ROWTYPE;
BEGIN
 SELECT * INTO receipt FROM p6one_finance_closure.source_evidence WHERE source_reference='RECEIPT-APR' AND category='purchase_receipt';
 SELECT * INTO manifest FROM p6one_finance_closure.source_evidence WHERE source_reference='EXTRACT-APR' AND category='purchase_extract';

 IF p6one_demo_ged.object_allowed(receipt.path,false) OR
  p6one_finance_closure.checklist_evidence_visible(t,receipt.document_id,receipt.version_id)
 THEN RAISE EXCEPTION 'Source path was readable without its existing authorization'; END IF;
 refs:=public.p6one_finance_purchase_cutoff(t,m,'list')->'authorReferences';
 IF jsonb_array_length(refs)<>2 OR NOT refs @> jsonb_build_array(jsonb_build_object(
   'documentId',receipt.document_id,'versionId',receipt.version_id,'reference','RECEIPT-APR'))
 OR EXISTS (SELECT FROM jsonb_array_elements(refs) r WHERE r ?| ARRAY['path','bucket','etag','url','privateFileReference'])
 THEN RAISE EXCEPTION 'Proof references missing, rejected, or exposed a file field: %',refs; END IF;
 x:=jsonb_build_object('kind','FNP','projectId',p,'supplierId',s,'currency','EUR','reference','EXTRACT-APR',
  'lineNumber',2,'documentId',manifest.document_id,'versionId',manifest.version_id,
  'source',jsonb_build_object('coveredThrough','2026-04-30','serviceStart','2026-04-01','serviceEnd','2026-04-20',
   'evidence',jsonb_build_array(jsonb_build_object('kind','receipt','date','2026-04-20','reference','RECEIPT-APR','currency','EUR',
    'minorUnits',10000,'documentId',receipt.document_id,'versionId',receipt.version_id))));

 INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,effect,scope_key,scope_id,starts_at)
 VALUES(t,auth.uid(),'documents','READ','deny','document',receipt.version_id,now()-interval '1 minute');
 IF p6one_finance_closure.purchase_author_reference_allowed(t,m,receipt.document_id,receipt.version_id,
   receipt.category,p,s,receipt.source_reference,'EUR') THEN RAISE EXCEPTION 'Explicit canonical document denial bypassed'; END IF;
 BEGIN
  PERFORM public.p6one_finance_purchase_cutoff(t,m,'prepare',x);
  RAISE EXCEPTION 'Prepared despite an explicit document denial';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 DELETE FROM public.canonical_access_grants;
 INSERT INTO public.platform_access_grants(organization_id,user_id,module_key,effect,status,starts_at,submodule_keys,action_keys)
 VALUES(t,auth.uid(),'documents','deny','active',now()-interval '1 minute',ARRAY['catalogue'],ARRAY['read']);
 IF public.p6one_finance_purchase_cutoff(t,m,'list')->'authorReferences' IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'Legacy read denial bypassed'; END IF;
 DELETE FROM public.platform_access_grants;

 UPDATE storage.objects SET metadata=jsonb_set(metadata,'{eTag}','"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"') WHERE name=receipt.path;
 BEGIN
  PERFORM public.p6one_finance_purchase_cutoff(t,m,'prepare',x);
  RAISE EXCEPTION 'Changed object still matched the review provenance';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE storage.objects SET metadata=jsonb_set(metadata,'{eTag}','"9c34d3c21d54095459f9630cf2eec845"') WHERE name=receipt.path;
 BEGIN
  PERFORM public.p6one_finance_purchase_cutoff(t,m,'prepare',jsonb_set(x,'{source,evidence,0,date}','"2026-04-21"'));
  RAISE EXCEPTION 'The reviewed source date was not enforced';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 k:=(public.p6one_finance_purchase_cutoff(t,m,'prepare',x)->>'id')::uuid;
 IF NOT EXISTS(SELECT FROM p6one_finance_closure.purchase_lines WHERE id=k AND author_id=auth.uid() AND attested_at IS NULL)
 OR (public.p6one_finance_purchase_cutoff(t,m,'list')->'lines'->0->>'id') IS DISTINCT FROM k::text
 OR (public.p6one_finance_purchase_cutoff(t,m,'list')->'lines'->0->>'canOpenEvidence') IS DISTINCT FROM 'false'
 OR p6one_demo_ged.object_allowed(receipt.path,false)
 THEN RAISE EXCEPTION 'The author did not persist or read their draft, or gained file access'; END IF;
 BEGIN
  PERFORM public.p6one_finance_purchase_cutoff(t,m,'attest',NULL,k);
  RAISE EXCEPTION 'Author attested own line';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000012',false);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000024',false);
 IF public.p6one_finance_purchase_cutoff(t,m,'list')->'authorReferences' IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'Another actor received the author projection'; END IF;
 BEGIN
  PERFORM public.p6one_finance_purchase_cutoff(t,m,'attest',NULL,k);
  RAISE EXCEPTION 'Reviewer attested without the ordinary GED authority';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.author_object_read','granted',false);
 PERFORM public.p6one_finance_purchase_cutoff(t,m,'attest',NULL,k);
 IF NOT EXISTS(SELECT FROM p6one_finance_closure.purchase_lines WHERE id=k AND attested_by=auth.uid())
 THEN RAISE EXCEPTION 'Independent attestation failed'; END IF;

 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',false);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000022',false);
 PERFORM set_config('fixture.author_object_read','missing',false);
 IF EXISTS(SELECT FROM p6one_finance_closure.purchase_lines l WHERE l.id=k AND p6one_finance_closure.purchase_line_visible(l,'READ'))
 THEN RAISE EXCEPTION 'Author exception leaked through the attested source read used by F23'; END IF;
END
$proof$;

\ir finance-purchase-author-provenance-disable.sql
DO $closed$
BEGIN
 IF public.p6one_finance_purchase_cutoff('00000000-0000-0000-0000-000000000001','2026-04-01','list')->'authorReferences'
 IS DISTINCT FROM '[]'::jsonb OR NOT EXISTS(SELECT FROM p6one_finance_closure.purchase_lines WHERE source_line=2 AND attested_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Disabling author references changed the audited record'; END IF;
END
$closed$;
SELECT 'FINANCE_PURCHASE_AUTHOR_APPROVED_REFERENCE_NO_FILE_ACCESS_OR_ATTESTATION_OK';
