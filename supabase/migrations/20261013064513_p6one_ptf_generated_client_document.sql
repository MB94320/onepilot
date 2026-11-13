-- Narrow PTF document completion, canonical catalogue/versions and existing RPC rights only.
BEGIN;
CREATE FUNCTION p6one_delivery.freeze_ptf_generated_document() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE protected_old boolean:=false;protected_new boolean:=false;command_owner name;
BEGIN
 IF TG_TABLE_NAME='document_versions' THEN
  IF TG_OP<>'INSERT' THEN protected_old:=OLD.metadata->>'source'='P6ONE_PTF_GENERATED';END IF;
  IF TG_OP<>'DELETE' THEN protected_new:=NEW.metadata->>'source'='P6ONE_PTF_GENERATED';END IF;
 ELSE
  IF TG_OP<>'INSERT' THEN protected_old:=OLD.category='p6one_ptf_generated';END IF;
  IF TG_OP<>'DELETE' THEN protected_new:=NEW.category='p6one_ptf_generated';END IF;
 END IF;
 IF protected_old THEN RAISE EXCEPTION 'GENERATED_DOCUMENT_IMMUTABLE';END IF;
 IF protected_new THEN
  SELECT pg_get_userbyid(proowner) INTO command_owner FROM pg_proc WHERE oid='public.p6_ptf_command(uuid,text,uuid,uuid,jsonb,text)'::regprocedure;
  IF current_user<>command_owner THEN RAISE EXCEPTION 'USE_GOVERNED_PTF_DOCUMENT' USING ERRCODE='42501';END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.freeze_ptf_generated_document() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER ptf_generated_catalog_guard BEFORE INSERT OR UPDATE OR DELETE ON public.platform_document_catalog FOR EACH ROW EXECUTE FUNCTION p6one_delivery.freeze_ptf_generated_document();
CREATE TRIGGER ptf_generated_version_guard BEFORE INSERT OR UPDATE OR DELETE ON public.document_versions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.freeze_ptf_generated_document();
CREATE POLICY ptf_generated_version_read ON public.document_versions AS RESTRICTIVE FOR SELECT TO authenticated
 USING(metadata->>'source' IS DISTINCT FROM 'P6ONE_PTF_GENERATED' OR p6one_delivery.generated_access(organization_id,'CLIENT'));
CREATE UNIQUE INDEX ptf_generated_source ON public.document_versions(organization_id,(metadata->>'ptfVersionId'))
 WHERE metadata->>'source'='P6ONE_PTF_GENERATED';
CREATE OR REPLACE FUNCTION p6one_delivery.generate_ptf_client_document(p_tenant uuid,p_request uuid,p_version uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE ptf p6one_delivery.ptf_versions%ROWTYPE;cv p6one_delivery.costing_versions%ROWTYPE;q public.commercial_documents%ROWTYPE;
 dv public.document_versions%ROWTYPE;prior p6one_delivery.commands%ROWTYPE;body jsonb;data jsonb;items jsonb;content jsonb;result jsonb;doc_id uuid;stamp timestamptz;client_event p6one_delivery.ptf_client_events%ROWTYPE;
BEGIN
 IF p_request IS NULL OR p_version IS NULL OR p_payload IS DISTINCT FROM '{}'::jsonb OR btrim(coalesce(p_reason,''))='' OR length(p_reason)>2000 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 PERFORM p6one_delivery.guard(p_tenant,'documents','READ');PERFORM p6one_delivery.guard(p_tenant,'documents','WRITE');PERFORM p6one_delivery.guard(p_tenant,'commerce','WRITE');
 SELECT * INTO ptf FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND id=p_version;
 IF ptf.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.target_guard(p_tenant,'quote',ptf.quote_id,'WRITE');PERFORM p6one_delivery.lock_target(p_tenant,'quote',ptf.quote_id);
 body:=jsonb_build_object('ptfVersionId',p_version,'kind','PTF_CLIENT_PROPOSAL','reason',btrim(p_reason));
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 SELECT * INTO prior FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF prior.operation<>'GENERATE_PTF_CLIENT_DOCUMENT' OR prior.payload<>body THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';END IF;RETURN prior.result;END IF;
 IF ptf.status<>'APPROVED' OR ptf.version<>(SELECT max(version) FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND quote_id=ptf.quote_id) THEN RAISE EXCEPTION 'PTF_DOCUMENT_APPROVED_CURRENT_REQUIRED';END IF;
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=ptf.costing_version_id AND organization_id=p_tenant;
 IF cv.id IS NULL OR cv.status<>'PUBLISHED' THEN RAISE EXCEPTION 'COSTING_NOT_PUBLISHED';END IF;
 PERFORM p6one_delivery.economic_snapshot(p_tenant,'quote',ptf.quote_id,cv.id);
 SELECT * INTO q FROM public.commercial_documents WHERE id=ptf.quote_id AND organization_id=p_tenant;
 SELECT * INTO client_event FROM p6one_delivery.ptf_client_events WHERE organization_id=p_tenant AND ptf_version_id=ptf.id ORDER BY event_sequence DESC LIMIT 1;
 SELECT * INTO dv FROM public.document_versions WHERE organization_id=p_tenant AND metadata->>'source'='P6ONE_PTF_GENERATED' AND metadata->>'ptfVersionId'=ptf.id::text;
 IF dv.id IS NOT NULL THEN result:=jsonb_build_object('documentId',dv.document_id,'pdfData',dv.metadata->'pdfData');
 ELSE
  stamp:=clock_timestamp();doc_id:=gen_random_uuid();
  -- Whitelist client-authored proposal fields; never project internal cost/risk/comment masters.
  SELECT coalesce(jsonb_object_agg(key,value),'{}') INTO content FROM jsonb_each(ptf.content) WHERE key=ANY(ARRAY[
   'object','context','customer_need','objectives','scope','applicable_documents','customer_documents','reference_documents','standards','document_assumptions',
   'understanding','solution','detailed_scope','work_packages','activities','inputs','work','deliverables','volume','technical_assumptions','technical_exclusions',
   'project_organization','roles','p6one_contacts','customer_contacts','responsibilities','governance','communication','profiles','skills','load','means','subcontracting',
   'start','duration','phases','milestones','deliveries','dependencies','controls','validation','acceptance_criteria','quality_arrangements','reviews','traceability',
   'steering','reporting','management_planning','actions','management_risks','meetings','escalation','changes','price_type','financial_items','quantities','discounts','payment_schedule','payment_terms',
   'limits','exclusions','warranties','customer_risks','confidentiality','intellectual_property','clauses']);
  SELECT jsonb_agg(jsonb_build_object('lot',l->>'lot','designation',l->>'designation','quantity',l->>'quantity','unit',l->>'unit','unitSalePrice',l->>'unitSalePrice') ORDER BY n) INTO items FROM jsonb_array_elements(cv.lines) WITH ORDINALITY x(l,n);
  data:=jsonb_build_object('kind','PTF_CLIENT_PROPOSAL','reference',q.reference,'version',ptf.version,'generatedAt',stamp,'client',(SELECT legal_name FROM public.external_organizations WHERE id=q.third_party_id AND organization_id=p_tenant),'opportunity',coalesce((SELECT code FROM public.commercial_opportunities WHERE id=q.opportunity_id AND organization_id=p_tenant),'Non rattachée'),'author',coalesce((SELECT full_name FROM public.profiles WHERE id=auth.uid()),'Utilisateur autorisé'),'currency',cv.currency,'validUntil',q.valid_until,'scope',cv.scope,'planning',cv.planning,'terms',cv.commercial_terms,'lines',items,'saleMinor',cv.totals->'saleMinor',
   'ptf',jsonb_build_object('id',ptf.id,'content',content,'createdAt',ptf.created_at,'createdBy',ptf.created_by,'validatedBy',ptf.validated_by,'approvedBy',ptf.approved_by,'approvedAt',ptf.approved_at,'sourceVersionId',ptf.source_version_id,'clientEventId',client_event.id,'clientEventType',client_event.event_type,'isFixture',client_event.is_fixture,'status',ptf.status));
  INSERT INTO public.platform_document_catalog(id,organization_id,code,title,module_key,phase,category,file_format,version,status,owner_name,source_reference,download_url,tags)
  VALUES(doc_id,p_tenant,p6one_delivery.next_number(p_tenant,'document'),'PTF client · '||q.reference||' · V'||ptf.version,'commerce','avv','p6one_ptf_generated','PDF',ptf.version::text,'approved',data->>'author',q.id::text,'/api/organizations/'||p_tenant::text||'/generated-documents?documentId='||doc_id::text,ARRAY['PTF_CLIENT_PROPOSAL','CLIENT',ptf.id::text]);
  INSERT INTO public.document_versions(organization_id,document_id,version_number,classification,status,metadata)
  VALUES(p_tenant,doc_id,1,'CLIENT','ACTIVE',jsonb_build_object('source','P6ONE_PTF_GENERATED','ptfVersionId',ptf.id,'costingVersionId',cv.id,'quoteId',q.id,'opportunityId',q.opportunity_id,'kind','PTF_CLIENT_PROPOSAL','creatorId',auth.uid(),'generatedAt',stamp,'pdfData',data));
  result:=jsonb_build_object('documentId',doc_id,'pdfData',data);
 END IF;
 PERFORM p6one_delivery.audit(p_tenant,'GENERATE_PTF_CLIENT_DOCUMENT','document',(result->>'documentId')::uuid,jsonb_build_object('ptf_version_id',ptf.id,'quote_id',q.id,'reason',btrim(p_reason),'classification','CLIENT'));
 INSERT INTO p6one_delivery.commands(organization_id,actor_id,request_id,operation,payload,result) VALUES(p_tenant,auth.uid(),p_request,'GENERATE_PTF_CLIENT_DOCUMENT',body,result);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.generate_ptf_client_document(uuid,uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.p6_ptf_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF p_operation='GENERATE_PTF_CLIENT_DOCUMENT' THEN RETURN p6one_delivery.generate_ptf_client_document(p_tenant,p_request,p_target,p_payload,p_reason);END IF;
 IF p_operation='RECORD_PTF_CLIENT_EVENT' THEN RETURN p6one_delivery.ptf_client_command($1,$2,$3,$4,$5,$6);END IF;
 RETURN p6one_delivery.ptf_command($1,$2,$3,$4,$5,$6);
END $$;
CREATE OR REPLACE FUNCTION p6one_delivery.generated_document(p_tenant uuid, p_document uuid, p_costing uuid, p_kind text, p_request uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE cv p6one_delivery.costing_versions%ROWTYPE;q public.commercial_documents%ROWTYPE;dv public.document_versions%ROWTYPE;
 previous p6one_delivery.commands%ROWTYPE;body jsonb;result jsonb;data jsonb;items jsonb;doc_id uuid;class text;stamp timestamptz;code text;
BEGIN
 PERFORM p6one_delivery.guard(p_tenant,'documents','READ');PERFORM p6one_delivery.guard(p_tenant,'commerce','READ');
 IF p_document IS NOT NULL THEN
  SELECT * INTO dv FROM public.document_versions WHERE document_id=p_document AND organization_id=p_tenant AND metadata->>'source' IN ('LOT6B_GENERATED','P6ONE_PTF_GENERATED') ORDER BY version_number DESC LIMIT 1;
  IF dv.id IS NULL OR NOT p6one_delivery.generated_access(p_tenant,dv.classification) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
  PERFORM p6one_delivery.audit(p_tenant,'READ_GENERATED_DOCUMENT','document',p_document,jsonb_build_object('version',dv.version_number));
  RETURN jsonb_build_object('documentId',p_document,'pdfData',dv.metadata->'pdfData');
 END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('TECHNICAL_SHEET','CLIENT_PROPOSAL') OR p_request IS NULL OR p_costing IS NULL OR coalesce(btrim(p_reason),'')='' OR length(p_reason)>2000 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 class:=CASE WHEN p_kind='TECHNICAL_SHEET' THEN 'INTERNAL' ELSE 'CLIENT' END;
 PERFORM p6one_delivery.guard(p_tenant,'documents','WRITE');PERFORM p6one_delivery.guard(p_tenant,'commerce',CASE WHEN class='INTERNAL' THEN 'APPROVE' ELSE 'WRITE' END);
 body:=jsonb_build_object('costingId',p_costing,'kind',p_kind,'reason',btrim(p_reason));
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 SELECT * INTO previous FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF previous.operation<>'GENERATE_DOCUMENT' OR previous.payload<>body THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';END IF;RETURN previous.result;END IF;
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=p_costing AND organization_id=p_tenant;
 IF cv.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'quote',cv.quote_id);
 IF cv.status<>'PUBLISHED' THEN RAISE EXCEPTION 'COSTING_NOT_PUBLISHED';END IF;
 PERFORM p6one_delivery.economic_snapshot(p_tenant,'quote',cv.quote_id,cv.id);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||p_costing::text||p_kind,0));
 SELECT * INTO dv FROM public.document_versions WHERE organization_id=p_tenant AND metadata->>'source'='LOT6B_GENERATED' AND metadata->>'costingVersionId'=p_costing::text AND metadata->>'kind'=p_kind;
 IF dv.id IS NOT NULL THEN result:=jsonb_build_object('documentId',dv.document_id,'pdfData',dv.metadata->'pdfData');
 ELSE
  SELECT * INTO q FROM public.commercial_documents WHERE id=cv.quote_id AND organization_id=p_tenant;
  stamp:=statement_timestamp();doc_id:=gen_random_uuid();code:=p6one_delivery.next_number(p_tenant,'document');
  SELECT jsonb_agg(jsonb_build_object('lot',l->>'lot','designation',l->>'designation','quantity',l->>'quantity','unit',l->>'unit','unitSalePrice',l->>'unitSalePrice')||CASE WHEN class='INTERNAL' THEN jsonb_build_object('unitCost',l->>'unitCost') ELSE '{}'::jsonb END ORDER BY n) INTO items FROM jsonb_array_elements(cv.lines) WITH ORDINALITY x(l,n);
  data:=jsonb_build_object('kind',p_kind,'reference',q.reference,'version',cv.version,'generatedAt',stamp,'client',(SELECT legal_name FROM public.external_organizations WHERE id=q.third_party_id AND organization_id=p_tenant),'opportunity',coalesce((SELECT o.code FROM public.commercial_opportunities o WHERE id=q.opportunity_id AND organization_id=p_tenant),'Non rattachée'),'author',coalesce((SELECT full_name FROM public.profiles WHERE id=auth.uid()),'Utilisateur autorisé'),'currency',cv.currency,'validUntil',q.valid_until,'scope',cv.scope,'planning',cv.planning,'terms',cv.commercial_terms,'lines',items,'saleMinor',cv.totals->'saleMinor');
  IF class='INTERNAL' THEN data:=data||jsonb_build_object('costMinor',cv.totals->'costMinor','marginMinor',cv.totals->'marginMinor','risks',cv.risks,'assumptions',cv.assumptions);END IF;
  INSERT INTO public.platform_document_catalog(id,organization_id,code,title,module_key,phase,category,file_format,version,status,owner_name,source_reference,download_url,tags)
  VALUES(doc_id,p_tenant,code,CASE WHEN class='INTERNAL' THEN 'Fiche technique interne' ELSE 'Proposition client' END||' · '||q.reference,'commerce','avv','lot6b_generated','PDF',cv.version::text,'approved',data->>'author',q.id::text,'/api/organizations/'||p_tenant::text||'/generated-documents?documentId='||doc_id::text,ARRAY[p_kind,class]);
  INSERT INTO public.document_versions(organization_id,document_id,version_number,classification,status,metadata)
  VALUES(p_tenant,doc_id,1,class,'ACTIVE',jsonb_build_object('source','LOT6B_GENERATED','costingVersionId',cv.id,'quoteId',q.id,'opportunityId',q.opportunity_id,'kind',p_kind,'templateKey',p_kind,'templateVersion',2,'creatorId',auth.uid(),'generatedAt',stamp,'fileReference','/api/organizations/'||p_tenant::text||'/generated-documents?documentId='||doc_id::text,'pdfData',data));
  result:=jsonb_build_object('documentId',doc_id,'pdfData',data);
 END IF;
 PERFORM p6one_delivery.audit(p_tenant,'GENERATE_DOCUMENT','document',(result->>'documentId')::uuid,jsonb_build_object('reason',btrim(p_reason),'costing_version_id',cv.id,'kind',p_kind,'classification',class,'template_version',coalesce((dv.metadata->>'templateVersion')::integer,2)));
 INSERT INTO p6one_delivery.commands VALUES(p_tenant,auth.uid(),p_request,'GENERATE_DOCUMENT',body,result,statement_timestamp());RETURN result;
END $function$;
CREATE OR REPLACE FUNCTION public.p6_ptf_detail(p_tenant uuid, p_quote uuid, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE versions jsonb;events jsonb;generated_docs jsonb;can_write boolean:=false;can_approve boolean:=false;current_identity jsonb;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'quote',p_quote,'READ');
 IF p_offset IS NULL OR p_offset<0 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'quote',p_quote,'WRITE');can_write:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'quote',p_quote,'APPROVE');can_approve:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 current_identity:=p6one_delivery.ptf_identity(p_tenant,p_quote);
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]'::jsonb) INTO versions FROM (
 SELECT id,version,source_version_id,costing_version_id,content,identity_snapshot,status,revision,created_by,created_at,updated_by,updated_at,
 submitted_by,submitted_at,validated_by,validated_at,approved_by,approved_at,reason,identity_snapshot<>current_identity source_stale
 FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND quote_id=p_quote
 AND (can_write OR can_approve OR status='APPROVED') ORDER BY version DESC LIMIT 10 OFFSET p_offset)v;
 SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY event_sequence DESC),'[]'::jsonb) INTO events FROM p6one_delivery.ptf_client_events e
 WHERE organization_id=p_tenant AND quote_id=p_quote AND ptf_version_id IN (SELECT (v->>'id')::uuid FROM jsonb_array_elements(versions)v);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.document_id,'ptfVersionId',d.metadata->>'ptfVersionId','generatedAt',d.metadata->>'generatedAt') ORDER BY d.created_at DESC),'[]') INTO generated_docs FROM public.document_versions d WHERE d.organization_id=p_tenant AND d.metadata->>'source'='P6ONE_PTF_GENERATED' AND d.metadata->>'quoteId'=p_quote::text AND p6one_delivery.generated_access(p_tenant,'CLIENT');
 RETURN jsonb_build_object('ptfPdfV1',true,'canGeneratePdf',can_write AND public.p6one_authorize(p_tenant,'documents','WRITE') AND p6one_delivery.generated_access(p_tenant,'CLIENT'),'currentPtfId',(SELECT id FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND quote_id=p_quote ORDER BY version DESC LIMIT 1),'generatedDocuments',generated_docs,'ptfV1',true,'clientEventsV1',true,'clientEvents',events,'versions',versions,'canWrite',can_write,'canApprove',can_approve,'currentIdentity',current_identity,
 'total',(SELECT count(*) FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND quote_id=p_quote AND (can_write OR can_approve OR status='APPROVED')));
END $function$;
COMMIT;
