\set ON_ERROR_STOP on
\ir finance-purchase-author-provenance.test.pg.sql
CREATE SCHEMA IF NOT EXISTS p6one_admin_access_delegation;
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_membership(uuid,uuid,uuid,text,text,uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT current_setting('fixture.member_continuous',true) IS DISTINCT FROM 'lost' $$;
ALTER TABLE public.canonical_access_grants ADD COLUMN id uuid DEFAULT gen_random_uuid(), ADD COLUMN created_by uuid;
CREATE OR REPLACE FUNCTION p6one_finance_period.budget_project_allowed(p_org uuid, p_project uuid, p_action text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_actor uuid:=auth.uid();
 v_permission text:=CASE p_action WHEN 'view' THEN 'READ' WHEN 'create' THEN 'WRITE'
  WHEN 'edit' THEN 'WRITE' WHEN 'approve' THEN 'APPROVE' END;
BEGIN
 IF v_actor IS NULL OR v_permission IS NULL OR p_org IS NULL OR p_project IS NULL
    OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
    OR public.is_organization_member(p_org) IS NOT TRUE
    OR public.p6one_authorize(p_org,'finance','READ','tenant',NULL) IS NOT TRUE
    OR public.p6one_authorize(p_org,'finance',v_permission,'tenant',NULL) IS NOT TRUE
 THEN RETURN false; END IF;
 IF EXISTS (
   SELECT FROM public.canonical_access_grants d
   WHERE d.organization_id=p_org AND d.user_id=v_actor AND d.module_key='finance'
    AND d.effect='deny' AND d.permission_key IN ('READ',v_permission) AND d.revoked_at IS NULL
    AND d.starts_at<=statement_timestamp() AND (d.ends_at IS NULL OR d.ends_at>statement_timestamp())
    AND ((d.scope_key='tenant' AND (d.scope_id IS NULL OR d.scope_id=p_org))
      OR (d.scope_key IN ('project','finance.margins') AND (d.scope_id IS NULL OR d.scope_id=p_project)))
 ) OR EXISTS (
   SELECT FROM public.platform_access_grants d
   WHERE d.organization_id=p_org AND d.module_key='finance' AND d.effect='deny' AND d.status='active'
    AND (d.user_id=v_actor OR d.employee_id=public.current_hr_employee_id(p_org))
    AND d.suspended_at IS NULL AND d.archived_at IS NULL AND d.starts_at<=statement_timestamp()
    AND (d.ends_at IS NULL OR d.ends_at>statement_timestamp())
    AND (coalesce(cardinality(d.submodule_keys),0)=0 OR EXISTS (
       SELECT FROM unnest(d.submodule_keys) k WHERE lower(btrim(k))='finance.margins'))
    AND (coalesce(cardinality(d.action_keys),0)=0 OR EXISTS (
       SELECT FROM unnest(d.action_keys) k WHERE lower(btrim(k)) IN ('view',p_action)))
 ) THEN RETURN false; END IF;

 IF p6one_finance_period.scope_allowed(p_org,'finance.margins',CASE WHEN p_action='approve' THEN 'view' ELSE p_action END) IS TRUE
    AND public.p6one_authorize(p_org,'finance',v_permission,'project',p_project) IS TRUE
 THEN RETURN true; END IF;

 RETURN public.p6one_authorize(p_org,'projects','READ','project',p_project) IS TRUE
  AND public.p6one_authorize(p_org,'finance',v_permission,'finance.margins',p_project) IS TRUE
  AND EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_org AND g.user_id=v_actor AND g.created_by<>v_actor
    AND g.module_key='finance' AND g.permission_key=v_permission AND g.scope_key='finance.margins'
    AND g.scope_id=p_project AND g.effect='allow' AND g.revoked_at IS NULL AND g.ends_at>statement_timestamp()
    AND g.starts_at<=statement_timestamp()
    AND p6one_admin_access_delegation.project_submodule_membership(p_org,g.id,v_actor,g.module_key,g.scope_key,p_project)
  );
END
$function$;
CREATE OR REPLACE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_permission text,p_scope text DEFAULT 'tenant',p_object uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $fixture$
 SELECT public.is_organization_member(p_tenant) AND p_module IN ('finance','projects','commerce','documents')
   AND (p_scope<>'project' OR (p_module<>'finance' AND current_setting('fixture.project',true) IS DISTINCT FROM 'denied'))
   AND (p_scope<>'supplier' OR (p_object='00000000-0000-0000-0000-000000000311' AND current_setting('fixture.supplier',true) IS DISTINCT FROM 'denied'))
   AND (p_scope<>'finance.margins' OR (p_object='00000000-0000-0000-0000-000000000101' AND EXISTS (
    SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_tenant AND g.user_id=auth.uid()
        AND g.module_key=p_module AND g.permission_key=p_permission AND g.scope_key=p_scope AND g.scope_id=p_object
        AND g.effect='allow' AND g.revoked_at IS NULL AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
   )))
   AND (p_module<>'documents' OR p_scope<>'document' OR current_setting('fixture.author_object_read',true)='granted')
   AND (p_permission='READ' OR p_permission=current_setting('fixture.action',true) OR current_setting('fixture.action',true)='all')
$fixture$;

CREATE OR REPLACE FUNCTION p6one_finance_closure.purchase_author_reference_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;
CREATE OR REPLACE FUNCTION p6one_finance_closure.source_margins_authority_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;
\ir finance-purchase-project-authority.sql
SELECT set_config('fixture.finance_legacy','none',false),set_config('fixture.author_object_read','missing',false);
DO $proof$
DECLARE
 t uuid:='00000000-0000-0000-0000-000000000001'; p uuid:='00000000-0000-0000-0000-000000000101';
 s uuid:='00000000-0000-0000-0000-000000000311'; m date:='2026-04-01';
 a uuid:='00000000-0000-0000-0000-000000000011'; r uuid:='00000000-0000-0000-0000-000000000012';
 d uuid:=gen_random_uuid(); l uuid; v jsonb; x jsonb;
 receipt p6one_finance_closure.source_evidence%ROWTYPE; manifest p6one_finance_closure.source_evidence%ROWTYPE;
BEGIN
 INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,effect,scope_key,scope_id,starts_at,ends_at,created_by)
 SELECT t,g.actor,'finance',g.permission,'allow','finance.margins',p,now()-interval '1 minute',now()+interval '10 minutes',
   '00000000-0000-0000-0000-000000000099' FROM (VALUES(a,'READ'),(a,'WRITE'),(r,'READ'),(r,'APPROVE')) g(actor,permission);
 IF public.p6one_authorize(t,'finance','WRITE','project',p)
 OR p6one_finance_closure.source_margins_allowed(t,'WRITE')
 OR NOT p6one_finance_closure.purchase_intake_pair(t,p,s,'WRITE')
 OR p6one_finance_closure.purchase_intake_pair(t,p,s,'APPROVE')
 OR p6one_finance_closure.purchase_intake_pair(t,p,gen_random_uuid(),'WRITE')
 OR p6one_finance_closure.purchase_intake_pair(t,gen_random_uuid(),s,'WRITE')
 OR p6one_finance_closure.purchase_intake_pair(gen_random_uuid(),p,s,'WRITE')
 THEN RAISE EXCEPTION 'Exact offer did not preserve project, supplier, tenant or action'; END IF;
 IF public.p6one_finance_source_evidence(t,'list','purchase_extract',m)->>'canReserve' IS DISTINCT FROM 'true'
 OR public.p6one_finance_purchase_cutoff(t,m,'list')->>'canPrepare' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Project offer did not reach both F12 consumers'; END IF;

 v:=public.p6one_finance_source_evidence(t,'reserve','purchase_receipt',m,d,
   jsonb_build_object('projectId',p,'supplierId',s,'currency','EUR','reference','EXACT-PROJECT-RECEIPT','date','2026-04-20'));
 IF v->>'canUpload' IS DISTINCT FROM 'true'
 OR NOT p6one_demo_ged.object_allowed(v->>'path',true)
 OR p6one_demo_ged.object_allowed(v->>'path',false)
 THEN RAISE EXCEPTION 'Source reservation or private deposit does not use exact project authority'; END IF;
 BEGIN
  PERFORM public.p6one_finance_source_evidence(t,'list','operating_statement',m);
  RAISE EXCEPTION 'Exact project offer reached operating statement';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.supplier','denied',false);
 IF p6one_finance_closure.purchase_intake_pair(t,p,s,'WRITE') THEN RAISE EXCEPTION 'Supplier denial bypassed'; END IF;
 PERFORM set_config('fixture.supplier','allowed',false);
 PERFORM set_config('fixture.project','denied',false);
 IF p6one_finance_closure.purchase_intake_pair(t,p,s,'WRITE') THEN RAISE EXCEPTION 'Project denial bypassed'; END IF;
 PERFORM set_config('fixture.project','allowed',false);
 PERFORM set_config('fixture.member_continuous','lost',false);
 IF p6one_finance_closure.purchase_intake_pair(t,p,s,'WRITE') THEN RAISE EXCEPTION 'Broken membership continuity accepted'; END IF;
 PERFORM set_config('fixture.member_continuous','active',false);
 PERFORM set_config('fixture.aal','aal1',false);
 IF p6one_finance_closure.purchase_intake_pair(t,p,s,'WRITE') THEN RAISE EXCEPTION 'AAL1 accepted'; END IF;
 PERFORM set_config('fixture.aal','aal2',false);
 INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,effect,scope_key,scope_id,starts_at)
 VALUES(t,a,'finance','WRITE','deny','project',p,now()-interval '1 minute');
 IF p6one_finance_closure.purchase_intake_pair(t,p,s,'WRITE') THEN RAISE EXCEPTION 'Explicit Finance denial bypassed'; END IF;
 DELETE FROM public.canonical_access_grants WHERE effect='deny';
 SELECT * INTO receipt FROM p6one_finance_closure.source_evidence WHERE source_reference='RECEIPT-APR' AND category='purchase_receipt';
 SELECT * INTO manifest FROM p6one_finance_closure.source_evidence WHERE source_reference='EXTRACT-APR' AND category='purchase_extract';

 x:=jsonb_build_object('kind','FNP','projectId',p,'supplierId',s,'currency','EUR','reference','EXTRACT-APR',
  'lineNumber',3,'documentId',manifest.document_id,'versionId',manifest.version_id,
  'source',jsonb_build_object('coveredThrough','2026-04-30','serviceStart','2026-04-01','serviceEnd','2026-04-20',
   'evidence',jsonb_build_array(jsonb_build_object('kind','receipt','date','2026-04-20','reference','RECEIPT-APR','currency','EUR',
   'minorUnits',10000,'documentId',receipt.document_id,'versionId',receipt.version_id))));
 l:=(public.p6one_finance_purchase_cutoff(t,m,'prepare',x)->>'id')::uuid;
 IF NOT EXISTS (SELECT FROM p6one_finance_closure.purchase_lines WHERE id=l AND author_id=a AND attested_at IS NULL)
 OR p6one_demo_ged.object_allowed(receipt.path,false) THEN RAISE EXCEPTION 'Scoped prepare missing or extended document access'; END IF;
 PERFORM set_config('fixture.actor',r::text,false);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000024',false);
 BEGIN
  PERFORM public.p6one_finance_purchase_cutoff(t,m,'attest',NULL,l);
  RAISE EXCEPTION 'Missing GED authority accepted at attestation';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.author_object_read','granted',false);
 SELECT value INTO v FROM jsonb_array_elements(public.p6one_finance_purchase_cutoff(t,m,'list')->'lines')
 WHERE value->>'id'=l::text;
 IF v->>'canAttest' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Reviewer cannot see or attest the exact line'; END IF;
 PERFORM public.p6one_finance_purchase_cutoff(t,m,'attest',NULL,l);
 IF NOT EXISTS(SELECT FROM p6one_finance_closure.purchase_lines WHERE id=l AND attested_by=r)
 THEN RAISE EXCEPTION 'Second actor did not attest'; END IF;
 UPDATE public.canonical_access_grants SET revoked_at=now() WHERE module_key='finance' AND user_id=r;
 IF p6one_finance_closure.purchase_intake_pair(t,p,s,'APPROVE') THEN RAISE EXCEPTION 'Revoked project offer accepted'; END IF;
END
$proof$;
\ir finance-purchase-project-authority-disable.sql
DO $closed$
BEGIN
 IF p6one_finance_closure.purchase_project_offer_enabled()
 OR NOT EXISTS(SELECT FROM p6one_finance_closure.purchase_lines WHERE source_line=3 AND attested_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Rollback did not preserve the attested source'; END IF;
END
$closed$;
SELECT 'FINANCE_PURCHASE_INTAKE_EXACT_EXISTING_PROJECT_AND_SUPPLIER_OFFER_OK';
