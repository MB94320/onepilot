-- Live function definitions preserved verbatim except the conservative decision predicate.
-- Same permissions, thresholds, critical blockers, waivers and delivery segregation.
-- A newer conditional/no-go LAUNCH cannot be bypassed by an older GO with more edits.
BEGIN;
CREATE OR REPLACE FUNCTION p6one_delivery.command(p_tenant uuid, p_operation text, p_request uuid, p_target uuid, p_payload jsonb, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE result jsonb;previous p6one_delivery.commands%ROWTYPE;g p6one_delivery.gate_reviews%ROWTYPE;t p6one_delivery.gate_templates%ROWTYPE;e jsonb;
 o public.commercial_opportunities%ROWTYPE;doc public.commercial_documents%ROWTYPE;order_doc public.commercial_documents%ROWTYPE;pj public.project_projects%ROWTYPE;delivery public.project_deliverables%ROWTYPE;client_date date;dp p6one_delivery.delivery_policies%ROWTYPE;cv p6one_delivery.costing_versions%ROWTYPE;ov p6one_delivery.order_versions%ROWTYPE;costing_totals jsonb;snapshot jsonb;number text;new_id uuid;mod text;import_check jsonb;import_links jsonb;import_result jsonb;import_index integer;
BEGIN
 mod:=CASE WHEN p_operation IN ('CREATE_PROJECT','DELIVERY_POLICY','SEND_DELIVERABLE','RECORD_DELIVERABLE_DECISION') THEN 'projects' ELSE 'commerce' END;
 IF p_operation IN ('SAVE_GATE','DECIDE_GATE') THEN
 SELECT * INTO g FROM p6one_delivery.gate_reviews WHERE id=p_target AND organization_id=p_tenant;
 IF g.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_delivery.target_guard(p_tenant,g.target_type,g.target_id,CASE WHEN p_operation='DECIDE_GATE' AND (SELECT kind FROM p6one_delivery.gate_templates WHERE id=g.template_id)<>'SELF_CHECK' THEN 'APPROVE' ELSE 'WRITE' END);
 PERFORM p6one_delivery.lock_target(p_tenant,g.target_type,g.target_id);
 SELECT * INTO g FROM p6one_delivery.gate_reviews WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 ELSIF p_operation='START_GATE' THEN PERFORM p6one_delivery.target_guard(p_tenant,p_payload->>'targetType',p_target,'WRITE');PERFORM p6one_delivery.lock_target(p_tenant,p_payload->>'targetType',p_target);
 ELSIF p_operation IN ('CONFIGURE_NUMBERING','PUBLISH_GATE_TEMPLATE','CONFIGURE_MARGIN_POLICY') THEN PERFORM p6one_delivery.guard(p_tenant,'admin','ADMIN');
 ELSE PERFORM p6one_delivery.guard(p_tenant,mod,CASE WHEN p_operation IN ('ACCEPT_QUOTE','PUBLISH_COSTING_VERSION','PUBLISH_ORDER_VERSION','RECORD_DELIVERABLE_DECISION') THEN 'APPROVE' ELSE 'WRITE' END); END IF;
 IF p_request IS NULL OR p_operation IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR length(p_payload::text)>100000 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 SELECT * INTO previous FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF previous.operation<>p_operation OR previous.payload<>jsonb_build_object('target',p_target,'body',p_payload,'reason',p_reason) THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT'; END IF;RETURN previous.result;END IF;
 IF btrim(coalesce(p_reason,''))='' THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
 CASE p_operation
 WHEN 'CONFIRM_IMPORT' THEN
 IF p_target IS NOT NULL THEN RAISE EXCEPTION 'IMPORT_INVALID';END IF;
 -- One lock serializes import identity checks; nested canonical commands retain all own guards.
 PERFORM pg_advisory_xact_lock(hashtextextended('import:'||p_tenant::text,0));
 IF EXISTS(SELECT 1 FROM p6one_delivery.import_batches WHERE organization_id=p_tenant AND source_hash=p_payload->>'sourceHash' AND template_key=p_payload->>'templateKey' AND mapping_fingerprint=md5((p_payload->'mapping')::text)) THEN RAISE EXCEPTION 'IMPORT_ALREADY_CONFIRMED';END IF;
 import_check:=p6one_delivery.validate_import(p_tenant,p_payload);new_id:=gen_random_uuid();import_links:='[]';import_index:=0;
 FOR e IN SELECT value FROM jsonb_array_elements(import_check->'planned') LOOP
 import_result:=p6one_delivery.command(p_tenant,e->>'operation',md5(p_request::text||':'||import_index::text)::uuid,NULL,e->'body',p_reason||' [Import '||new_id::text||']');
 import_links:=import_links||jsonb_build_array(jsonb_build_object('sourceRow',p_payload->'sourceRows'->import_index,'operation',e->>'operation','id',import_result->'id','number',import_result->'number'));import_index:=import_index+1;
 END LOOP;
 INSERT INTO p6one_delivery.import_batches(id,organization_id,actor_id,source_file,source_hash,template_key,template_version,rows_total,rows_accepted,mapping,source_rows,linked_objects,mapping_fingerprint)
 VALUES(new_id,p_tenant,auth.uid(),p_payload->>'sourceFile',p_payload->>'sourceHash',p_payload->>'templateKey',1,import_index,import_index,p_payload->'mapping',p_payload->'sourceRows',import_links,md5((p_payload->'mapping')::text));
 result:=jsonb_build_object('id',new_id,'rowsTotal',import_index,'rowsAccepted',import_index,'rowsRejected',0,'linkedObjects',import_links);
 WHEN 'CONFIGURE_MARGIN_POLICY' THEN
 IF (p_payload->>'greenFrom') IS NULL OR (p_payload->>'amberFrom') IS NULL OR (p_payload->>'greenFrom')::numeric>100 OR (p_payload->>'greenFrom')::numeric<=(p_payload->>'amberFrom')::numeric OR (p_payload->>'amberFrom')::numeric<0 OR (p_payload->>'greenFrom') !~ '^\d{1,3}(\.\d{1,2})?$' OR (p_payload->>'amberFrom') !~ '^\d{1,3}(\.\d{1,2})?$' THEN RAISE EXCEPTION 'INVALID_MARGIN_POLICY';END IF;
 PERFORM 1 FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 INSERT INTO p6one_delivery.margin_policies(organization_id,version,green_from,amber_from,created_by)
 SELECT p_tenant,coalesce(max(version),1)+1,(p_payload->>'greenFrom')::numeric,(p_payload->>'amberFrom')::numeric,auth.uid() FROM p6one_delivery.margin_policies WHERE organization_id=p_tenant;
 result:=p6one_delivery.margin_policy(p_tenant);new_id:=p_tenant;
 WHEN 'CREATE_ORGANIZATION','UPDATE_ORGANIZATION' THEN
 IF btrim(coalesce(p_payload->>'legalName',''))='' OR jsonb_typeof(p_payload->'roles') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_payload->'roles')v WHERE v NOT IN ('prospect','client','supplier','partner','subcontractor','provider')) OR coalesce(p_payload->>'status','ACTIVE') NOT IN ('ACTIVE','PENDING','SUSPENDED','ARCHIVED') OR jsonb_typeof(p_payload->'address') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_operation='CREATE_ORGANIZATION' THEN
 INSERT INTO public.external_organizations(organization_id,legal_name,trade_name,roles,registration_identifier,vat_number,email,phone,address,status)
 VALUES(p_tenant,btrim(p_payload->>'legalName'),nullif(btrim(p_payload->>'tradeName'),''),ARRAY(SELECT DISTINCT jsonb_array_elements_text(p_payload->'roles')),nullif(btrim(p_payload->>'registrationIdentifier'),''),nullif(btrim(p_payload->>'vatNumber'),''),nullif(btrim(p_payload->>'email'),''),nullif(btrim(p_payload->>'phone'),''),p_payload->'address',coalesce(p_payload->>'status','ACTIVE')) RETURNING id INTO new_id;
 ELSE
 PERFORM 1 FROM public.external_organizations WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 UPDATE public.external_organizations SET legal_name=btrim(p_payload->>'legalName'),trade_name=nullif(btrim(p_payload->>'tradeName'),''),roles=ARRAY(SELECT DISTINCT jsonb_array_elements_text(p_payload->'roles')),registration_identifier=nullif(btrim(p_payload->>'registrationIdentifier'),''),vat_number=nullif(btrim(p_payload->>'vatNumber'),''),email=nullif(btrim(p_payload->>'email'),''),phone=nullif(btrim(p_payload->>'phone'),''),address=coalesce(address,'{}')||p_payload->'address',status=coalesce(p_payload->>'status','ACTIVE'),updated_at=statement_timestamp() WHERE id=p_target AND organization_id=p_tenant;
 new_id:=p_target;END IF;result:=jsonb_build_object('id',new_id);
 WHEN 'CREATE_CONTACT','UPDATE_CONTACT' THEN
 IF btrim(coalesce(p_payload->>'displayName',''))='' OR coalesce(p_payload->>'status','ACTIVE') NOT IN ('ACTIVE','PENDING','SUSPENDED','ARCHIVED') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_payload->>'organizationId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.external_organizations WHERE id=(p_payload->>'organizationId')::uuid AND organization_id=p_tenant AND status='ACTIVE') THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF p_operation='CREATE_CONTACT' THEN
 INSERT INTO public.contacts(organization_id,external_organization_id,display_name,job_title,email,phone,status) VALUES(p_tenant,(p_payload->>'organizationId')::uuid,btrim(p_payload->>'displayName'),nullif(btrim(p_payload->>'jobTitle'),''),nullif(btrim(p_payload->>'email'),''),nullif(btrim(p_payload->>'phone'),''),coalesce(p_payload->>'status','ACTIVE')) RETURNING id INTO new_id;
 ELSE
 PERFORM 1 FROM public.contacts WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 UPDATE public.contacts SET external_organization_id=(p_payload->>'organizationId')::uuid,display_name=btrim(p_payload->>'displayName'),job_title=nullif(btrim(p_payload->>'jobTitle'),''),email=nullif(btrim(p_payload->>'email'),''),phone=nullif(btrim(p_payload->>'phone'),''),status=coalesce(p_payload->>'status','ACTIVE'),updated_at=statement_timestamp() WHERE id=p_target AND organization_id=p_tenant;
 new_id:=p_target;END IF;result:=jsonb_build_object('id',new_id);
 WHEN 'CONFIGURE_NUMBERING' THEN
 PERFORM p6one_delivery.guard(p_tenant,'admin','ADMIN');
 IF EXISTS(SELECT 1 FROM p6one_delivery.counters WHERE organization_id=p_tenant AND entity_type=p_payload->>'entity') THEN RAISE EXCEPTION 'NUMBERING_ALREADY_STARTED';END IF;
 INSERT INTO p6one_delivery.number_policies(organization_id,entity_type,prefix,padding,reset_policy)VALUES(p_tenant,p_payload->>'entity',p_payload->>'prefix',coalesce((p_payload->>'padding')::integer,6),coalesce(p_payload->>'reset','ANNUAL'))
 ON CONFLICT(organization_id,entity_type)DO UPDATE SET prefix=EXCLUDED.prefix,padding=EXCLUDED.padding,reset_policy=EXCLUDED.reset_policy;
 result:=jsonb_build_object('configured',true,'entity',p_payload->>'entity');
 WHEN 'PUBLISH_GATE_TEMPLATE' THEN
 IF NOT public.is_platform_superadmin() THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';END IF;
 IF btrim(coalesce(p_payload->>'title',''))='' OR coalesce((p_payload->>'go')::numeric,80)>100 OR coalesce((p_payload->>'conditional')::numeric,60)<0 OR coalesce((p_payload->>'go')::numeric,80)<=coalesce((p_payload->>'conditional')::numeric,60) THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 PERFORM p6one_delivery.evaluate(p_payload->'criteria','[]',coalesce((p_payload->>'go')::numeric,80),coalesce((p_payload->>'conditional')::numeric,60));
 PERFORM pg_advisory_xact_lock(hashtextextended('gate-template:'||(p_payload->>'kind'),0));
 INSERT INTO p6one_delivery.gate_templates(kind,version,title,criteria,go_threshold,conditional_threshold,allow_waiver)
 SELECT p_payload->>'kind',coalesce(max(version),0)+1,btrim(p_payload->>'title'),p_payload->'criteria',coalesce((p_payload->>'go')::numeric,80),coalesce((p_payload->>'conditional')::numeric,60),coalesce((p_payload->>'allowWaiver')::boolean,false) FROM p6one_delivery.gate_templates WHERE kind=p_payload->>'kind' RETURNING id INTO new_id;
 result:=jsonb_build_object('id',new_id);
 WHEN 'CREATE_OPPORTUNITY' THEN
 IF btrim(coalesce(p_payload->>'title',''))='' OR coalesce((p_payload->>'probability')::integer,0) NOT BETWEEN 0 AND 100 OR coalesce((p_payload->>'amount')::numeric,0)<0 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 IF p_payload->>'clientId' IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.external_organizations WHERE id=(p_payload->>'clientId')::uuid AND organization_id=p_tenant) THEN RAISE EXCEPTION 'TENANT_DENIED'; END IF;
 number:=NULL;
 INSERT INTO public.commercial_opportunities(organization_id,title,third_party_id,probability_percent,estimated_revenue,status,stage,code,estimated_cost,currency,target_date,description)
 VALUES(p_tenant,btrim(p_payload->>'title'),(p_payload->>'clientId')::uuid,coalesce((p_payload->>'probability')::integer,0),coalesce((p_payload->>'amount')::numeric,0),'ACTIVE','qualification',number,(p_payload->>'estimatedCost')::numeric,coalesce(p_payload->>'currency','EUR'),(p_payload->>'closeDate')::date,p_payload->>'description') RETURNING id,code INTO new_id,number;
 result:=jsonb_build_object('id',new_id,'number',number);
 WHEN 'UPDATE_OPPORTUNITY' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_target,'WRITE');
 IF btrim(coalesce(p_payload->>'title',''))='' OR coalesce((p_payload->>'probability')::integer,0) NOT BETWEEN 0 AND 100 OR coalesce((p_payload->>'amount')::numeric,0)<0 THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 UPDATE public.commercial_opportunities SET title=btrim(p_payload->>'title'),probability_percent=CASE WHEN p_payload?'probability' THEN (p_payload->>'probability')::integer ELSE probability_percent END,estimated_revenue=CASE WHEN p_payload?'amount' THEN coalesce((p_payload->>'amount')::numeric,0) ELSE estimated_revenue END,estimated_cost=CASE WHEN p_payload?'estimatedCost' THEN (p_payload->>'estimatedCost')::numeric ELSE estimated_cost END,target_date=CASE WHEN p_payload?'closeDate' THEN (p_payload->>'closeDate')::date ELSE target_date END,description=CASE WHEN p_payload?'description' THEN p_payload->>'description' ELSE description END,updated_at=statement_timestamp() WHERE id=p_target AND organization_id=p_tenant;
 new_id:=p_target;result:=jsonb_build_object('id',new_id);
 WHEN 'CREATE_COMMERCIAL_DOCUMENT' THEN
 IF coalesce(p_payload->>'type','') NOT IN ('quote','order','contract') OR btrim(coalesce(p_payload->>'title',''))='' OR p_payload->>'clientId' IS NULL OR p_payload->>'issuedOn' IS NULL OR p_payload->>'amount' IS NULL OR (p_payload->>'amount')::numeric<0 OR ((p_payload->>'validUntil')::date<(p_payload->>'issuedOn')::date) THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.external_organizations WHERE id=(p_payload->>'clientId')::uuid AND organization_id=p_tenant AND status='ACTIVE') THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF p_payload->>'opportunityId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.commercial_opportunities WHERE id=(p_payload->>'opportunityId')::uuid AND organization_id=p_tenant AND third_party_id=(p_payload->>'clientId')::uuid) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 INSERT INTO public.commercial_documents(organization_id,third_party_id,opportunity_id,document_type,reference,title,amount,issued_on,valid_until,status)
 VALUES(p_tenant,(p_payload->>'clientId')::uuid,(p_payload->>'opportunityId')::uuid,p_payload->>'type',NULL,btrim(p_payload->>'title'),(p_payload->>'amount')::numeric,(p_payload->>'issuedOn')::date,(p_payload->>'validUntil')::date,'PENDING') RETURNING id,reference INTO new_id,number;
 result:=jsonb_build_object('id',new_id,'number',number);
 WHEN 'UPDATE_COMMERCIAL_DOCUMENT','ACCEPT_QUOTE' THEN
 SELECT * INTO doc FROM public.commercial_documents WHERE id=p_target AND organization_id=p_tenant;
 IF doc.id IS NULL OR (p_operation='ACCEPT_QUOTE' AND doc.document_type<>'quote') THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,doc.document_type,doc.id);
 SELECT * INTO doc FROM public.commercial_documents WHERE id=p_target AND organization_id=p_tenant;
 IF doc.client_accepted_at IS NOT NULL THEN RAISE EXCEPTION 'ACCEPTED_DOCUMENT_IMMUTABLE';END IF;
 IF p_operation='UPDATE_COMMERCIAL_DOCUMENT' THEN
 IF btrim(coalesce(p_payload->>'title',''))='' OR p_payload->>'amount' IS NULL OR (p_payload->>'amount')::numeric<0 OR p_payload->>'issuedOn' IS NULL OR ((p_payload->>'validUntil')::date<(p_payload->>'issuedOn')::date) THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews WHERE organization_id=p_tenant AND target_id=doc.id AND target_type=doc.document_type AND decision IS NOT NULL) THEN RAISE EXCEPTION 'REVIEWED_DOCUMENT_IMMUTABLE';END IF;
 UPDATE public.commercial_documents SET title=btrim(p_payload->>'title'),amount=(p_payload->>'amount')::numeric,issued_on=(p_payload->>'issuedOn')::date,valid_until=(p_payload->>'validUntil')::date WHERE id=doc.id AND organization_id=p_tenant;
 ELSE
 IF btrim(coalesce(p_payload->>'evidenceReference',''))='' THEN RAISE EXCEPTION 'CLIENT_EVIDENCE_REQUIRED';END IF;
 IF doc.opportunity_id IS NULL OR doc.status IN ('ARCHIVED','REVOKED','SUSPENDED') OR (doc.valid_until IS NOT NULL AND doc.valid_until<current_date) THEN RAISE EXCEPTION 'QUOTE_NOT_ELIGIBLE';END IF;
 IF NOT p6one_delivery.gate_approved(p_tenant,'quote',doc.id,'QUOTE') THEN RAISE EXCEPTION 'QUOTE_REVIEW_REQUIRED';END IF;
 UPDATE public.commercial_documents SET client_accepted_at=statement_timestamp(),client_acceptance_reference=btrim(p_payload->>'evidenceReference'),status='ACTIVE' WHERE id=doc.id AND organization_id=p_tenant;
 END IF;
 new_id:=doc.id;result:=jsonb_build_object('id',new_id,'number',doc.reference,'clientAccepted',p_operation='ACCEPT_QUOTE');
 WHEN 'CREATE_PROJECT','CONVERT_OPPORTUNITY' THEN
 IF p_operation='CONVERT_OPPORTUNITY' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_target,'WRITE');PERFORM p6one_delivery.guard(p_tenant,'projects','WRITE');
 SELECT * INTO o FROM public.commercial_opportunities WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 SELECT * INTO pj FROM public.project_projects WHERE organization_id=p_tenant AND opportunity_id=o.id AND source_type='opportunity';
 IF FOUND THEN result:=jsonb_build_object('id',pj.id,'number',pj.code,'alreadyCreated',true); ELSE
 SELECT * INTO doc FROM public.commercial_documents c WHERE c.organization_id=p_tenant AND c.opportunity_id=o.id AND c.document_type='quote' AND c.client_accepted_at IS NOT NULL AND c.status='ACTIVE' AND (c.valid_until IS NULL OR c.valid_until>=current_date) AND p6one_delivery.gate_approved(p_tenant,'quote',c.id,'QUOTE') ORDER BY c.client_accepted_at DESC,c.id LIMIT 1 FOR UPDATE;
 -- Recheck after acquiring the quote lock: a concurrent newer review invalidates it.
 IF doc.id IS NOT NULL AND NOT p6one_delivery.gate_approved(p_tenant,'quote',doc.id,'QUOTE') THEN RAISE EXCEPTION 'AVV_NOT_READY';END IF;
 IF doc.id IS NULL OR NOT p6one_delivery.gate_approved(p_tenant,'opportunity',o.id,'AVV') THEN RAISE EXCEPTION 'AVV_NOT_READY'; END IF;
 SELECT r.economic_snapshot INTO snapshot FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates ht ON ht.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='opportunity' AND r.target_id=o.id AND ht.kind='HANDOVER' ORDER BY r.revision DESC LIMIT 1;
 IF NOT p6one_delivery.gate_approved(p_tenant,'opportunity',o.id,'HANDOVER') OR snapshot->>'quote_id' IS DISTINCT FROM doc.id::text THEN RAISE EXCEPTION 'HANDOVER_NOT_READY';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'order',(snapshot->>'order_id')::uuid);
 IF NOT p6one_delivery.handover_fresh(p_tenant,snapshot) THEN RAISE EXCEPTION 'HANDOVER_NOT_READY';END IF;
 number:=NULL;
 INSERT INTO public.project_projects(organization_id,code,name,description,project_origin,opportunity_id,opportunity_number,source_type,source_id,source_reference,source_snapshot,sold_amount,budget_amount,currency,start_date,end_date,client_name)
 VALUES(p_tenant,number,o.title,o.description,'COMMERCIAL',o.id,o.code,'opportunity',o.id,o.code,jsonb_build_object('opportunity_id',o.id,'opportunity_number',o.code,'third_party_id',o.third_party_id,'accepted_quote',to_jsonb(doc),'estimated_cost',o.estimated_cost,'estimated_revenue',o.estimated_revenue,'selling_price',doc.amount,'currency',o.currency,'margin',CASE WHEN o.estimated_cost IS NOT NULL THEN doc.amount-o.estimated_cost END,'linked_documents',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.created_at,c.id) FROM public.commercial_documents c WHERE c.organization_id=p_tenant AND c.opportunity_id=o.id AND c.document_type IN ('order','contract')),'[]'),'captured_at',statement_timestamp()),doc.amount,o.estimated_cost,o.currency,(p_payload->>'startDate')::date,(p_payload->>'endDate')::date,(SELECT legal_name FROM public.external_organizations WHERE id=o.third_party_id AND organization_id=p_tenant)) RETURNING id,code INTO new_id,number;
 UPDATE public.project_projects SET budget_amount=(snapshot->'totals'->>'costMinor')::numeric/100,
 sold_amount=(snapshot->'order_totals'->>'saleMinor')::numeric/100,
 source_snapshot=source_snapshot||jsonb_build_object('handover',snapshot,'costing_version_id',snapshot->'costing_version_id','quote_version_id',snapshot->'quote_version_id','order_version_id',snapshot->'order_version_id','selling_price',(snapshot->'order_totals'->>'saleMinor')::numeric/100,'estimated_cost',(snapshot->'totals'->>'costMinor')::numeric/100,'margin',((snapshot->'order_totals'->>'saleMinor')::numeric-(snapshot->'totals'->>'costMinor')::numeric)/100,'cost_basis','REVIEWED_QUOTE_COSTING','scope',snapshot->'order_scope','commercial_terms',snapshot->'order_terms','order_variance',snapshot->'order_variance','planning',snapshot->'planning','assumptions',snapshot->'assumptions','risks',snapshot->'risks') WHERE id=new_id AND organization_id=p_tenant;
 result:=jsonb_build_object('id',new_id,'number',number,'sourceOpportunityId',o.id);END IF;
 ELSE
 IF btrim(coalesce(p_payload->>'title',''))='' OR coalesce(p_payload->>'origin','INTERNAL') NOT IN ('INTERNAL','R_AND_D','QUALITY','STRATEGIC','OTHER') THEN RAISE EXCEPTION 'VALIDATION_ERROR'; END IF;
 number:=NULL;
 INSERT INTO public.project_projects(organization_id,code,name,description,project_origin,currency,start_date,end_date) VALUES(p_tenant,number,btrim(p_payload->>'title'),p_payload->>'description',coalesce(p_payload->>'origin','INTERNAL'),coalesce(p_payload->>'currency','EUR'),(p_payload->>'startDate')::date,(p_payload->>'endDate')::date) RETURNING id,code INTO new_id,number;
 result:=jsonb_build_object('id',new_id,'number',number);END IF;
 WHEN 'CREATE_COSTING_VERSION' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'quote',p_target,'WRITE');PERFORM p6one_delivery.lock_target(p_tenant,'quote',p_target);
 SELECT * INTO doc FROM public.commercial_documents WHERE id=p_target AND organization_id=p_tenant;
 IF doc.client_accepted_at IS NOT NULL OR doc.status IN ('ARCHIVED','REVOKED','SUSPENDED') THEN RAISE EXCEPTION 'ACCEPTED_DOCUMENT_IMMUTABLE';END IF;
 IF btrim(coalesce(p_payload->>'scope',''))='' OR btrim(coalesce(p_payload->>'planning',''))='' OR jsonb_typeof(p_payload->'assumptions') IS DISTINCT FROM 'array' OR jsonb_typeof(p_payload->'risks') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM jsonb_array_elements((p_payload->'assumptions')||(p_payload->'risks'))v WHERE jsonb_typeof(v)<>'string' OR btrim(v#>>'{}')='') THEN RAISE EXCEPTION 'INVALID_COSTING_VERSION';END IF;
 SELECT * INTO o FROM public.commercial_opportunities WHERE id=doc.opportunity_id AND organization_id=p_tenant;
 IF o.id IS NOT NULL AND NOT p6one_delivery.gate_approved(p_tenant,'opportunity',o.id,'QUALIFICATION') THEN RAISE EXCEPTION 'QUALIFICATION_REQUIRED';END IF;
 IF coalesce(p_payload->>'currency','') IS DISTINCT FROM coalesce(o.currency,'EUR') THEN RAISE EXCEPTION 'COSTING_CURRENCY_MISMATCH';END IF;
 costing_totals:=p6one_delivery.calculate_costing(p_tenant,p_payload->'lines',p_payload->>'currency');
 PERFORM p6one_delivery.validate_terms(coalesce(p_payload->'commercialTerms','{}'));
 INSERT INTO p6one_delivery.costing_versions(organization_id,quote_id,quote_version_id,version,currency,lines,scope,planning,assumptions,risks,totals,margin_policy,commercial_terms,created_by)
 SELECT p_tenant,doc.id,(SELECT id FROM p6one_delivery.quote_versions WHERE organization_id=p_tenant AND quote_id=doc.id ORDER BY version DESC LIMIT 1),coalesce(max(version),0)+1,p_payload->>'currency',p_payload->'lines',btrim(p_payload->>'scope'),btrim(p_payload->>'planning'),p_payload->'assumptions',p_payload->'risks',costing_totals,p6one_delivery.margin_policy(p_tenant),coalesce(p_payload->'commercialTerms','{}'),auth.uid() FROM p6one_delivery.costing_versions WHERE organization_id=p_tenant AND quote_id=doc.id RETURNING * INTO cv;
 new_id:=cv.id;result:=jsonb_build_object('id',cv.id,'quoteId',cv.quote_id,'version',cv.version,'status',cv.status,'totals',cv.totals);
 WHEN 'PUBLISH_COSTING_VERSION' THEN
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=p_target AND organization_id=p_tenant;
 IF cv.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.target_guard(p_tenant,'quote',cv.quote_id,'APPROVE');PERFORM p6one_delivery.lock_target(p_tenant,'quote',cv.quote_id);
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 SELECT * INTO doc FROM public.commercial_documents WHERE id=cv.quote_id AND organization_id=p_tenant;
 IF cv.status<>'DRAFT' THEN RAISE EXCEPTION 'IMMUTABLE_COSTING_CREATE_NEW_VERSION';END IF;
 IF doc.client_accepted_at IS NOT NULL OR doc.status IN ('ARCHIVED','REVOKED','SUSPENDED') THEN RAISE EXCEPTION 'ACCEPTED_DOCUMENT_IMMUTABLE';END IF;
 IF cv.version<>(SELECT max(version) FROM p6one_delivery.costing_versions WHERE organization_id=p_tenant AND quote_id=cv.quote_id) THEN RAISE EXCEPTION 'STALE_COSTING_VERSION';END IF;
 IF doc.opportunity_id IS NOT NULL AND NOT p6one_delivery.gate_approved(p_tenant,'opportunity',doc.opportunity_id,'QUALIFICATION') THEN RAISE EXCEPTION 'QUALIFICATION_REQUIRED';END IF;
 costing_totals:=p6one_delivery.calculate_costing(p_tenant,cv.lines,cv.currency);
 IF cv.totals IS DISTINCT FROM costing_totals THEN RAISE EXCEPTION 'INVALID_COSTING_VERSION';END IF;
 IF doc.amount*100<>(cv.totals->>'saleMinor')::numeric THEN RAISE EXCEPTION 'COSTING_QUOTE_AMOUNT_MISMATCH';END IF;
 IF cv.quote_version_id IS DISTINCT FROM (SELECT id FROM p6one_delivery.quote_versions WHERE organization_id=p_tenant AND quote_id=cv.quote_id ORDER BY version DESC LIMIT 1) THEN RAISE EXCEPTION 'STALE_ECONOMIC_DOSSIER';END IF;
 UPDATE p6one_delivery.costing_versions SET status='PUBLISHED',published_by=auth.uid(),published_at=statement_timestamp() WHERE id=cv.id;
 new_id:=cv.id;result:=jsonb_build_object('id',cv.id,'quoteId',cv.quote_id,'version',cv.version,'status','PUBLISHED','totals',cv.totals);
 WHEN 'CREATE_ORDER_VERSION' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'order',p_target,'WRITE');
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=(p_payload->>'costingVersionId')::uuid AND organization_id=p_tenant;
 IF cv.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'quote',cv.quote_id);PERFORM p6one_delivery.lock_target(p_tenant,'order',p_target);
 SELECT * INTO order_doc FROM public.commercial_documents WHERE id=p_target AND organization_id=p_tenant AND document_type='order';
 SELECT * INTO doc FROM public.commercial_documents WHERE id=cv.quote_id AND organization_id=p_tenant;
 IF order_doc.opportunity_id IS DISTINCT FROM doc.opportunity_id OR order_doc.third_party_id IS DISTINCT FROM doc.third_party_id THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 snapshot:=p6one_delivery.economic_snapshot(p_tenant,'quote',doc.id,cv.id);
 IF order_doc.status IN ('ARCHIVED','REVOKED','SUSPENDED') THEN RAISE EXCEPTION 'ORDER_NOT_ELIGIBLE';END IF;
 costing_totals:=p6one_delivery.calculate_order(cv.id,p_payload->'lines',p_payload->>'scope',p_payload->'commercialTerms');
 IF order_doc.amount*100<>(costing_totals->'totals'->>'saleMinor')::numeric THEN RAISE EXCEPTION 'ORDER_AMOUNT_MISMATCH';END IF;
 INSERT INTO p6one_delivery.order_versions(organization_id,order_id,costing_version_id,version,lines,scope,commercial_terms,totals,variance,created_by)
 SELECT p_tenant,order_doc.id,cv.id,coalesce(max(version),0)+1,p_payload->'lines',btrim(p_payload->>'scope'),p_payload->'commercialTerms',costing_totals->'totals',costing_totals->'variance',auth.uid() FROM p6one_delivery.order_versions WHERE organization_id=p_tenant AND order_id=order_doc.id RETURNING * INTO ov;
 new_id:=ov.id;result:=jsonb_build_object('id',ov.id,'orderId',ov.order_id,'version',ov.version,'status',ov.status,'totals',ov.totals,'variance',ov.variance);
 WHEN 'PUBLISH_ORDER_VERSION' THEN
 SELECT * INTO ov FROM p6one_delivery.order_versions WHERE id=p_target AND organization_id=p_tenant;
 IF ov.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE id=ov.costing_version_id AND organization_id=p_tenant;
 PERFORM p6one_delivery.lock_target(p_tenant,'quote',cv.quote_id);PERFORM p6one_delivery.lock_target(p_tenant,'order',ov.order_id);
 SELECT * INTO ov FROM p6one_delivery.order_versions WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 snapshot:=p6one_delivery.economic_snapshot(p_tenant,'quote',cv.quote_id,cv.id);
 SELECT * INTO order_doc FROM public.commercial_documents WHERE id=ov.order_id AND organization_id=p_tenant;
 IF ov.status<>'DRAFT' OR ov.version<>(SELECT max(version) FROM p6one_delivery.order_versions WHERE organization_id=p_tenant AND order_id=ov.order_id) THEN RAISE EXCEPTION 'STALE_ORDER_VERSION';END IF;
 costing_totals:=p6one_delivery.calculate_order(cv.id,ov.lines,ov.scope,ov.commercial_terms);
 IF order_doc.status IN ('ARCHIVED','REVOKED','SUSPENDED') OR order_doc.amount*100<>(costing_totals->'totals'->>'saleMinor')::numeric OR ov.totals<>costing_totals->'totals' OR ov.variance<>costing_totals->'variance' THEN RAISE EXCEPTION 'ORDER_AMOUNT_MISMATCH';END IF;
 UPDATE p6one_delivery.order_versions SET status='PUBLISHED',published_at=statement_timestamp(),published_by=auth.uid() WHERE id=ov.id;
 new_id:=ov.id;result:=jsonb_build_object('id',ov.id,'orderId',ov.order_id,'version',ov.version,'status','PUBLISHED','variance',ov.variance);
 WHEN 'START_GATE' THEN
 SELECT * INTO t FROM p6one_delivery.gate_templates WHERE id=(p_payload->>'templateId')::uuid;
 IF t.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF NOT ((p_payload->>'targetType'='opportunity' AND t.kind IN ('QUALIFICATION','AVV','HANDOVER')) OR (p_payload->>'targetType'='quote' AND t.kind='QUOTE') OR (p_payload->>'targetType'='order' AND t.kind='ORDER') OR (p_payload->>'targetType'='project' AND t.kind IN ('LAUNCH','DESIGN','READY_FOR_DELIVERY','CLOSURE')) OR (p_payload->>'targetType'='deliverable' AND t.kind IN ('SELF_CHECK','CROSS_CHECK','MANAGER_APPROVAL','QUALITY_APPROVAL'))) THEN RAISE EXCEPTION 'GATE_TARGET_MISMATCH'; END IF;
 IF t.kind IN ('DESIGN','READY_FOR_DELIVERY','CLOSURE') THEN snapshot:=p6one_delivery.project_gate_snapshot(p_tenant,p_target,t.kind);END IF;
 IF t.kind IN ('AVV','QUOTE','HANDOVER') THEN snapshot:=p6one_delivery.economic_snapshot(p_tenant,p_payload->>'targetType',p_target,(p_payload->>'costingVersionId')::uuid);END IF;
 IF t.kind='ORDER' THEN snapshot:=p6one_delivery.order_snapshot(p_tenant,p_target);END IF;
 IF t.kind='HANDOVER' THEN
 SELECT * INTO order_doc FROM public.commercial_documents WHERE id=(p_payload->>'orderId')::uuid AND organization_id=p_tenant AND document_type='order' AND opportunity_id=p_target;
 IF order_doc.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'order',order_doc.id);
 SELECT * INTO order_doc FROM public.commercial_documents WHERE id=order_doc.id AND organization_id=p_tenant;
 snapshot:=p6one_delivery.order_snapshot(p_tenant,order_doc.id);
 IF snapshot->>'costing_version_id' IS DISTINCT FROM p_payload->>'costingVersionId' THEN RAISE EXCEPTION 'STALE_ECONOMIC_DOSSIER';END IF;
 IF NOT p6one_delivery.handover_fresh(p_tenant,snapshot) THEN RAISE EXCEPTION 'HANDOVER_NOT_READY';END IF;
 END IF;
 INSERT INTO p6one_delivery.gate_reviews(organization_id,template_id,target_type,target_id,owner_id,criteria,economic_snapshot) VALUES(p_tenant,t.id,p_payload->>'targetType',p_target,auth.uid(),t.criteria,snapshot) RETURNING id INTO new_id;
 result:=jsonb_build_object('id',new_id);
 WHEN 'SAVE_GATE','DECIDE_GATE' THEN
 IF g.decision IS NOT NULL THEN RAISE EXCEPTION 'IMMUTABLE_DECISION_START_NEW_REVIEW'; END IF;
 SELECT * INTO t FROM p6one_delivery.gate_templates WHERE id=g.template_id;
 IF p_operation='SAVE_GATE' THEN
 e:=p6one_delivery.evaluate(g.criteria,p_payload->'answers',t.go_threshold,t.conditional_threshold);
 UPDATE p6one_delivery.gate_reviews SET answers=p_payload->'answers',score=(e->>'score')::numeric,recommendation=e->>'recommendation',updated_at=statement_timestamp() WHERE id=g.id;
 ELSE
 IF t.kind IN ('DESIGN','READY_FOR_DELIVERY','CLOSURE') THEN
 IF g.economic_snapshot IS DISTINCT FROM p6one_delivery.project_gate_snapshot(p_tenant,g.target_id,t.kind) THEN RAISE EXCEPTION 'STALE_PROJECT_DOSSIER';END IF;
 IF p_payload->>'decision'<>'NO_GO' AND NOT p6one_delivery.project_gate_ready(p_tenant,g.target_id,t.kind) THEN RAISE EXCEPTION 'PROJECT_GATE_NOT_READY';END IF;
 END IF;
 IF t.kind IN ('AVV','QUOTE','ORDER','HANDOVER') THEN
 PERFORM p6one_delivery.lock_target(p_tenant,'quote',(g.economic_snapshot->>'quote_id')::uuid);
 IF NOT p6one_delivery.economic_fresh(p_tenant,g.economic_snapshot) THEN RAISE EXCEPTION 'STALE_ECONOMIC_DOSSIER';END IF;
 IF t.kind='ORDER' THEN
 PERFORM p6one_delivery.lock_target(p_tenant,'order',g.target_id);
 IF NOT p6one_delivery.order_fresh(p_tenant,g.economic_snapshot) THEN RAISE EXCEPTION 'STALE_ORDER_VERSION';END IF;
 IF g.economic_snapshot->'order_variance'->>'status'='CRITICAL_VARIANCE' AND p_payload->>'decision'<>'NO_GO' AND NOT(t.allow_waiver AND coalesce((p_payload->>'override')::boolean,false)) THEN RAISE EXCEPTION 'CRITICAL_ORDER_VARIANCE';END IF;
 END IF;
 IF t.kind='HANDOVER' THEN
 PERFORM p6one_delivery.lock_target(p_tenant,'order',(g.economic_snapshot->>'order_id')::uuid);
 IF NOT p6one_delivery.handover_fresh(p_tenant,g.economic_snapshot) THEN RAISE EXCEPTION 'HANDOVER_NOT_READY';END IF;
 END IF;
 END IF;
 IF coalesce((p_payload->>'override')::boolean,false) AND NOT t.allow_waiver THEN RAISE EXCEPTION 'WAIVER_NOT_ALLOWED';END IF;
 e:=p6one_delivery.evaluate(g.criteria,g.answers,t.go_threshold,t.conditional_threshold);
 IF p_payload->>'decision' NOT IN ('GO','CONDITIONAL_GO','NO_GO') OR p_payload->>'decision' IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF (e->>'missing')::integer>0 OR (e->>'score' IS NULL AND p_payload->>'decision'<>'NO_GO') THEN RAISE EXCEPTION 'GATE_INCOMPLETE'; END IF;
 IF (e->>'blockers')::integer>0 AND p_payload->>'decision'<>'NO_GO' AND NOT(t.allow_waiver AND coalesce((p_payload->>'override')::boolean,false)) THEN RAISE EXCEPTION 'CRITICAL_BLOCKER'; END IF;
 IF p_payload->>'decision'<>(CASE e->>'recommendation' WHEN 'GO_RECOMMENDED' THEN 'GO' WHEN 'CONDITIONAL_GO' THEN 'CONDITIONAL_GO' ELSE 'NO_GO' END) AND NOT (p_payload->>'decision'='NO_GO' OR (p_payload->>'decision'='CONDITIONAL_GO' AND e->>'recommendation'='GO_RECOMMENDED')) AND NOT coalesce((p_payload->>'override')::boolean,false) THEN RAISE EXCEPTION 'OVERRIDE_REQUIRED'; END IF;
 IF g.target_type='deliverable' THEN
 SELECT * INTO dp FROM p6one_delivery.delivery_policies WHERE deliverable_id=g.target_id AND organization_id=p_tenant;
 IF dp.deliverable_id IS NULL THEN RAISE EXCEPTION 'DELIVERY_POLICY_REQUIRED'; END IF;
 IF (t.kind='SELF_CHECK' AND auth.uid()<>dp.producer_id) OR (t.kind='CROSS_CHECK' AND dp.segregated AND auth.uid()=dp.producer_id) THEN RAISE EXCEPTION 'SEGREGATION_DENIED' USING ERRCODE='42501'; END IF;
 IF p_payload->>'decision'='GO' AND EXISTS(SELECT 1 FROM jsonb_array_elements(g.answers) a WHERE a->>'result'='KO') THEN RAISE EXCEPTION 'CORRECTION_REQUIRED'; END IF;
 END IF;
 UPDATE p6one_delivery.gate_reviews SET decision=p_payload->>'decision',reviewer_id=auth.uid(),reason=btrim(p_reason),waiver=coalesce((p_payload->>'override')::boolean,false),decided_at=statement_timestamp(),updated_at=statement_timestamp() WHERE id=g.id;
 END IF;new_id:=g.id;result:=e||jsonb_build_object('id',g.id);
 WHEN 'DELIVERY_POLICY' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'deliverable',p_target,'ADMIN');
 IF NOT EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id=p_tenant AND user_id=(p_payload->>'producerId')::uuid AND status='active') THEN RAISE EXCEPTION 'TENANT_DENIED'; END IF;
 IF EXISTS(SELECT 1 FROM p6one_delivery.delivery_policies WHERE deliverable_id=p_target) THEN RAISE EXCEPTION 'IMMUTABLE_DELIVERY_POLICY'; END IF;
 INSERT INTO p6one_delivery.delivery_policies(deliverable_id,organization_id,producer_id,required_levels,segregated) VALUES(p_target,p_tenant,(p_payload->>'producerId')::uuid,ARRAY(SELECT jsonb_array_elements_text(p_payload->'requiredLevels')),coalesce((p_payload->>'segregated')::boolean,true));
 new_id:=p_target;result:=jsonb_build_object('id',new_id);
 WHEN 'RECORD_DELIVERABLE_DECISION' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'deliverable',p_target,'APPROVE');PERFORM p6one_delivery.lock_target(p_tenant,'deliverable',p_target);
 SELECT * INTO delivery FROM public.project_deliverables WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 IF delivery.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF delivery.internal_validation_status<>'SENT_TO_CLIENT' OR delivery.archived_at IS NOT NULL THEN RAISE EXCEPTION 'DELIVERY_NOT_TRANSMITTED';END IF;
 IF delivery.accepted_date IS NOT NULL OR coalesce(btrim(delivery.acceptance_decision),'')<>'' THEN RAISE EXCEPTION 'IMMUTABLE_CLIENT_DECISION';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('decision','decidedOn','evidenceReference','approverName','comment','rejectionReason')) OR coalesce(p_payload->>'decision','') NOT IN ('accepted','rejected') OR EXISTS(SELECT 1 FROM jsonb_each(p_payload) kv WHERE kv.key IN ('comment','rejectionReason') AND jsonb_typeof(kv.value) IS DISTINCT FROM 'string') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF jsonb_typeof(p_payload->'evidenceReference') IS DISTINCT FROM 'string' OR btrim(coalesce(p_payload->>'evidenceReference',''))='' OR length(p_payload->>'evidenceReference')>2000 THEN RAISE EXCEPTION 'CLIENT_EVIDENCE_REQUIRED';END IF;
 IF jsonb_typeof(p_payload->'approverName') IS DISTINCT FROM 'string' OR btrim(coalesce(p_payload->>'approverName',''))='' OR length(p_payload->>'approverName')>160 OR coalesce(p_payload->>'decidedOn','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 BEGIN client_date:=(p_payload->>'decidedOn')::date;EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN RAISE EXCEPTION 'VALIDATION_ERROR';END;
 IF client_date>current_date OR (delivery.actual_delivery_date IS NOT NULL AND client_date<delivery.actual_delivery_date) OR (p_payload->>'decision'='rejected' AND btrim(coalesce(p_payload->>'rejectionReason',''))='') OR length(coalesce(p_payload->>'comment',''))>2000 OR length(coalesce(p_payload->>'rejectionReason',''))>2000 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 UPDATE public.project_deliverables SET acceptance_decision=p_payload->>'decision',accepted_date=CASE WHEN p_payload->>'decision'='accepted' THEN client_date END,approver_name=btrim(p_payload->>'approverName'),acceptance_comment='Preuve : '||btrim(p_payload->>'evidenceReference')||chr(10)||coalesce(p_payload->>'comment',''),rejection_reason=CASE WHEN p_payload->>'decision'='rejected' THEN btrim(p_payload->>'rejectionReason') END WHERE id=delivery.id;
 new_id:=delivery.id;result:=jsonb_build_object('id',new_id,'decision',p_payload->>'decision','decidedOn',client_date);
 WHEN 'SEND_DELIVERABLE' THEN
 PERFORM p6one_delivery.target_guard(p_tenant,'deliverable',p_target,'SHARE');
 UPDATE public.project_deliverables SET internal_validation_status='SENT_TO_CLIENT',actual_delivery_date=current_date WHERE id=p_target AND organization_id=p_tenant;
 IF btrim(coalesce(p_payload->>'evidenceReference',''))='' THEN RAISE EXCEPTION 'CLIENT_TRANSMISSION_EVIDENCE_REQUIRED';END IF;
 new_id:=p_target;result:=jsonb_build_object('id',new_id,'status','SENT_TO_CLIENT');
 ELSE RAISE EXCEPTION 'UNSUPPORTED_OPERATION'; END CASE;
 PERFORM p6one_delivery.audit(p_tenant,p_operation,CASE WHEN g.id IS NOT NULL THEN 'gate_review' WHEN ov.id IS NOT NULL THEN 'order_version' WHEN cv.id IS NOT NULL THEN 'costing_version' WHEN p_operation IN ('CREATE_ORGANIZATION','UPDATE_ORGANIZATION') THEN 'external_organization' WHEN p_operation IN ('CREATE_CONTACT','UPDATE_CONTACT') THEN 'contact' WHEN p_operation IN ('CREATE_COMMERCIAL_DOCUMENT','UPDATE_COMMERCIAL_DOCUMENT','ACCEPT_QUOTE') THEN 'commercial_document' ELSE lower(p_operation) END,coalesce(new_id,(result->>'id')::uuid),jsonb_build_object('reason',btrim(p_reason),'target',p_target,'result',result,'before_answers',g.answers,'after_answers',p_payload->'answers','template_id',g.template_id,'client_evidence_reference',CASE WHEN p_operation IN ('ACCEPT_QUOTE','SEND_DELIVERABLE','RECORD_DELIVERABLE_DECISION') THEN btrim(p_payload->>'evidenceReference') END,'document_before',CASE WHEN doc.id IS NOT NULL THEN to_jsonb(doc) END,'costing_version',CASE WHEN cv.id IS NOT NULL THEN cv.version END,'margin_policy',CASE WHEN cv.id IS NOT NULL THEN cv.margin_policy END));
 INSERT INTO p6one_delivery.commands VALUES(p_tenant,auth.uid(),p_request,p_operation,jsonb_build_object('target',p_target,'body',p_payload,'reason',p_reason),result,statement_timestamp());
 RETURN result;END $function$;
CREATE OR REPLACE FUNCTION p6one_delivery.gate_approved(p_tenant uuid, p_type text, p_id uuid, p_kind text, p_producer uuid DEFAULT NULL::uuid, p_segregated boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT coalesce((SELECT r.decision='GO' AND (p_kind<>'SELF_CHECK' OR p_producer IS NULL OR r.reviewer_id=p_producer)
 AND (p_kind<>'CROSS_CHECK' OR NOT p_segregated OR r.reviewer_id<>p_producer)
 AND (p_kind NOT IN ('AVV','QUOTE','ORDER','HANDOVER') OR p6one_delivery.economic_fresh(p_tenant,r.economic_snapshot))
 AND (p_kind<>'ORDER' OR p6one_delivery.order_fresh(p_tenant,r.economic_snapshot))
 AND (p_kind<>'HANDOVER' OR p6one_delivery.handover_fresh(p_tenant,r.economic_snapshot))
 AND (p_kind NOT IN ('DESIGN','READY_FOR_DELIVERY','CLOSURE') OR r.economic_snapshot=p6one_delivery.project_gate_snapshot(p_tenant,p_id,p_kind))
 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id
 WHERE r.organization_id=p_tenant AND r.target_type=p_type AND r.target_id=p_id AND t.kind=p_kind
 ORDER BY CASE WHEN p_kind='LAUNCH' THEN r.created_at END DESC,r.revision DESC,r.created_at DESC,r.id DESC LIMIT 1),false);
 $function$;
COMMIT;
