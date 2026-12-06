\set ON_ERROR_STOP on
\ir finance-billing-invoice-issue.test.pg.sql
RESET ROLE;
CREATE TABLE p6one_delivery.commands(organization_id uuid,actor_id uuid,request_id uuid,operation text,payload jsonb,result jsonb,
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),PRIMARY KEY(organization_id,actor_id,request_id));
CREATE TABLE public.finance_billing_document_drafts(organization_id uuid,id uuid,created_by uuid);
CREATE TABLE public.external_organizations(organization_id uuid,id uuid,roles text[]);
ALTER TABLE p6one_billing_drafts.issued_references ADD COLUMN draft_version integer NOT NULL DEFAULT 1,
 ADD COLUMN issued_at timestamptz NOT NULL DEFAULT statement_timestamp();
CREATE TABLE p6one_billing_drafts.bl_acceptances(organization_id uuid,bl_reference text,accepted_on date,
 evidence_document_id uuid,evidence_version_id uuid,evidence_binding jsonb);
CREATE TABLE p6one_billing_drafts.bdf_line_allocations(organization_id uuid,bdf_reference text,bdf_line_number integer,
 bl_reference text,bl_line_number integer,quantity numeric,total_cents bigint);
CREATE FUNCTION public.current_organization_role(uuid) RETURNS text LANGUAGE sql STABLE AS $$SELECT 'manager'::text$$;
CREATE FUNCTION public.p6_commerce_party_visible(uuid,uuid,text[]) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT true$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member($1) AND ($3<>'SHARE' OR current_setting('fixture.share',true)='yes')
$$;
CREATE OR REPLACE FUNCTION public.p6one_authorize(uuid,text,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member($1) AND ($3='READ' OR current_setting('fixture.approver',true)='yes')
$$;
CREATE OR REPLACE FUNCTION p6one_billing_drafts.billing_action_allowed(uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $2='view' OR current_setting('fixture.approver',true)='yes'
$$;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('fixture.actor',true),''),'30000000-0000-4000-8000-000000000001')::uuid
$$;
CREATE FUNCTION p6one_billing_drafts.valid_official_reference(text,text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT $1~'^BL-[0-9]{4}-[0-9]{3,10}$' AND $2='bl'
$$;
CREATE FUNCTION p6one_billing_drafts.review_object_allowed(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_billing_drafts.bl_evidence_binding(uuid,uuid,uuid,uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT '{"hash":"test"}'::jsonb$$;
CREATE OR REPLACE FUNCTION p6one_billing_drafts.bl_availability(p_tenant uuid, p_reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
AS $function$
DECLARE
 v_snapshot jsonb;
 v_acceptance p6one_billing_drafts.bl_acceptances%ROWTYPE;
 v_lines jsonb;
BEGIN
 v_snapshot:=p6one_billing_drafts.read_accepted_bl_source(p_tenant,p_reference,false);
 SELECT * INTO v_acceptance FROM p6one_billing_drafts.bl_acceptances
 WHERE organization_id=p_tenant AND bl_reference=p_reference;
 IF NOT FOUND THEN
   RETURN jsonb_build_object('reference',p_reference,'state','awaiting_acceptance','lines','[]'::jsonb);
 END IF;
 IF p6one_billing_drafts.bl_evidence_binding(p_tenant,(v_snapshot->>'id')::uuid,
   v_acceptance.evidence_document_id,v_acceptance.evidence_version_id) IS DISTINCT FROM v_acceptance.evidence_binding
 THEN RETURN jsonb_build_object('reference',p_reference,'state','evidence_changed','lines','[]'::jsonb); END IF;

 SELECT jsonb_agg(jsonb_build_object('lineNumber',ordinal,'unit',item->>'unit',
     'remainingQuantity',((item->>'quantity')::numeric-coalesce(allocated.quantity,0))::text,
     'remainingCents',(item->>'totalCents')::bigint-coalesce(allocated.cents,0)) ORDER BY ordinal)
 INTO v_lines
 FROM jsonb_array_elements(v_snapshot->'lines') WITH ORDINALITY AS line(item,ordinal)
 LEFT JOIN LATERAL (
   SELECT sum(a.quantity) AS quantity,sum(a.total_cents)::bigint AS cents
   FROM p6one_billing_drafts.bdf_line_allocations a
   WHERE a.organization_id=p_tenant AND a.bl_reference=p_reference AND a.bl_line_number=line.ordinal
 ) allocated ON true;
 RETURN jsonb_build_object('reference',p_reference,'state','accepted','currency',v_snapshot->>'currency',
    'acceptedOn',v_acceptance.accepted_on,'lines',coalesce(v_lines,'[]'::jsonb));
END
$function$;
CREATE OR REPLACE FUNCTION p6one_billing_drafts.read_accepted_bl_source_impl(p_tenant uuid, p_reference text, p_approve boolean, p_review_object boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_snapshot jsonb;
 v_billing_scope boolean;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR p_reference IS NULL OR NOT p6one_billing_drafts.valid_official_reference(p_reference,'bl')
   OR public.is_organization_member(p_tenant) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
 THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;

 v_billing_scope := CASE WHEN p_approve THEN
       public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE
       AND p6one_billing_drafts.billing_action_allowed(p_tenant,'approve') IS TRUE
      ELSE p6one_billing_drafts.billing_action_allowed(p_tenant,'view') IS TRUE END;
 IF v_billing_scope IS NOT TRUE AND (p_review_object IS NOT TRUE OR p_approve IS TRUE) THEN
   RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501';
 END IF;

 SELECT frozen.snapshot || jsonb_build_object('issuedAt',receipt.issued_at) INTO v_snapshot
 FROM p6one_billing_drafts.issued_references receipt
 JOIN p6one_billing_drafts.issued_snapshots frozen USING (organization_id,reference)
 WHERE receipt.organization_id=p_tenant AND receipt.reference=p_reference AND receipt.document_type='bl'
   AND (v_billing_scope IS TRUE OR p6one_billing_drafts.review_object_allowed(p_tenant,receipt.draft_id));
 IF v_snapshot IS NULL THEN
   IF v_billing_scope IS NOT TRUE THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;
   RAISE EXCEPTION 'BL_NOT_FOUND' USING ERRCODE='P0002';
 END IF;
 IF p6one_billing_drafts.is_founder_tenant_mode(p_tenant) AND NOT EXISTS (
   SELECT FROM p6one_billing_drafts.issued_references receipt
   WHERE receipt.organization_id=p_tenant AND receipt.reference=p_reference AND receipt.document_type='bl'
     AND p6one_billing_drafts.billing_objects_allowed(p_tenant,receipt.draft_id,CASE WHEN p_approve THEN 'APPROVE' ELSE 'READ' END)
 ) THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;

 IF NOT EXISTS (SELECT FROM public.external_organizations party
   WHERE party.organization_id=p_tenant AND party.id=(v_snapshot->>'clientId')::uuid
     AND public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin','manager','member')
     AND public.p6_commerce_party_visible(p_tenant,party.id,party.roles))
   OR EXISTS (SELECT FROM jsonb_array_elements(v_snapshot->'lines') item
     CROSS JOIN LATERAL (VALUES(coalesce(item->>'projectId',v_snapshot->>'projectId'))) project(id)
     WHERE project.id IS NOT NULL AND (
       public.p6one_authorize(p_tenant,'projects','READ','project',project.id::uuid) IS NOT TRUE
       OR public.p6one_authorize(p_tenant,'finance','READ','project',project.id::uuid) IS NOT TRUE
       OR (p_approve AND public.p6one_authorize(p_tenant,'finance','APPROVE','project',project.id::uuid) IS NOT TRUE)))
   OR EXISTS (SELECT FROM jsonb_array_elements(v_snapshot->'lines') line
       WHERE line ? 'orderId' AND public.p6one_authorize(p_tenant,'commerce','READ','contract',(line->>'orderId')::uuid) IS NOT TRUE)
 THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;
 RETURN v_snapshot;
END
$function$;
CREATE FUNCTION p6one_billing_drafts.read_accepted_bl_source(uuid,text,boolean) RETURNS jsonb
 LANGUAGE sql AS $$SELECT p6one_billing_drafts.read_accepted_bl_source_impl($1,$2,$3,false)$$;
\set bdf '40000000-0000-4000-8000-000000000012'
\set ready_bl '40000000-0000-4000-8000-000000000021'
\set opening_bl '40000000-0000-4000-8000-000000000022'
\set visa_key '30000000-0000-4000-8000-000000000013'
INSERT INTO public.external_organizations VALUES(:'org','50000000-0000-4000-8000-000000000001',ARRAY['client']);
INSERT INTO p6one_billing_drafts.issued_references(organization_id,reference,document_type,draft_id,draft_version) VALUES
 (:'org','BFA-2026-002','bdf',:'bdf',2),
 (:'org','BL-2026-001','bl',:'ready_bl',2),
 (:'org','BL-2026-002','bl',:'opening_bl',3);
INSERT INTO public.finance_billing_document_drafts VALUES
 (:'org',:'bdf','30000000-0000-4000-8000-000000000001'),
 (:'org',:'ready_bl','30000000-0000-4000-8000-000000000001'),
 (:'org',:'opening_bl','30000000-0000-4000-8000-000000000001');
INSERT INTO p6one_billing_drafts.issued_snapshots
SELECT r.organization_id,r.reference,s.snapshot||jsonb_build_object('id',r.draft_id,'periodStart',current_date,'periodEnd',current_date,
 'lines',jsonb_build_array(s.snapshot->'lines'->0||'{"unit":"unit","quantity":"1","unitPriceExcludingTax":"120"}'::jsonb))
FROM p6one_billing_drafts.issued_references r,p6one_billing_drafts.issued_snapshots s
WHERE r.reference IN ('BL-2026-001','BL-2026-002','BFA-2026-002') AND s.reference='BFA-2026-001';
INSERT INTO p6one_billing_drafts.bl_acceptances VALUES (:'org','BL-2026-001',current_date,gen_random_uuid(),gen_random_uuid(),'{"hash":"test"}');
INSERT INTO p6one_billing_drafts.bdf_line_allocations VALUES(:'org','BFA-2026-002',1,'BL-2026-001',1,0.25,3000);

CREATE OR REPLACE FUNCTION p6one_billing_drafts.read_register(p_tenant uuid, p_kind text, p_after uuid, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
AS $function$
DECLARE
 v_actor uuid;
 v_draft jsonb;
 v_issue jsonb;
 v_issue_route regprocedure;
 v_anchor timestamptz;
 v_row record;
 v_rows jsonb:='[]'::jsonb;
 v_total_cents text;
 v_bl_reference text;
 v_bl_references jsonb;
 v_after uuid;
 v_scanned integer:=0;
 v_has_more boolean:=false;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 v_actor:=auth.uid();
 IF v_actor IS NULL OR p_tenant IS NULL OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR NOT has_function_privilege('authenticated','public.p6one_billing_document_draft_get(uuid,uuid)','EXECUTE') THEN
   RAISE EXCEPTION 'BILLING_REGISTER_READ_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('bl','bdf') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN
   RAISE EXCEPTION 'BILLING_REGISTER_INVALID_REQUEST' USING ERRCODE='22023';
 END IF;

 -- Even the empty register requires the current canonical draft-read gate.
 -- A known absent ID gives no_data_found after that gate has run.
 BEGIN
   PERFORM public.p6one_billing_document_draft_get(p_tenant,'00000000-0000-0000-0000-000000000000');
 EXCEPTION WHEN no_data_found THEN NULL;
 END;
 IF p_after IS NOT NULL THEN
   BEGIN
     v_draft:=public.p6one_billing_document_draft_get(p_tenant,p_after);
   EXCEPTION WHEN no_data_found OR insufficient_privilege THEN
     RAISE EXCEPTION 'BILLING_REGISTER_INVALID_CURSOR' USING ERRCODE='22023';
   END;
   SELECT created_at INTO v_anchor FROM public.finance_billing_document_drafts
    WHERE organization_id=p_tenant AND id=p_after AND created_by=v_actor AND kind=p_kind;
   IF NOT FOUND OR v_draft->>'kind' IS DISTINCT FROM p_kind THEN
     RAISE EXCEPTION 'BILLING_REGISTER_INVALID_CURSOR' USING ERRCODE='22023';
   END IF;
 END IF;

 v_issue_route:=CASE p_kind
    WHEN 'bl' THEN to_regprocedure('public.p6one_billing_document_bl_issue_state(uuid,uuid)')
    ELSE to_regprocedure('public.p6one_billing_document_bdf_issue_state(uuid,uuid)')
 END;
 FOR v_row IN
   SELECT d.id,d.created_at FROM public.finance_billing_document_drafts d
    WHERE d.organization_id=p_tenant AND d.created_by=v_actor AND d.kind=p_kind
      AND (p_after IS NULL OR (d.created_at,d.id)<(v_anchor,p_after))
    ORDER BY d.created_at DESC,d.id DESC LIMIT 251
 LOOP
   v_scanned:=v_scanned+1;
   IF v_scanned>250 THEN
     -- Do not return an inaccessible row's cursor or a partial final page.
     RAISE EXCEPTION 'BILLING_REGISTER_SCAN_LIMIT' USING ERRCODE='54000';
   END IF;
   BEGIN
     v_draft:=public.p6one_billing_document_draft_get(p_tenant,v_row.id);
   EXCEPTION WHEN no_data_found OR insufficient_privilege THEN CONTINUE;
   END;
   IF jsonb_array_length(v_rows)=p_limit THEN
     v_has_more:=true;
     EXIT;
   END IF;

   v_issue:=NULL;
   IF v_issue_route IS NOT NULL
      AND has_function_privilege('authenticated',v_issue_route,'EXECUTE') THEN
     BEGIN
       IF p_kind='bl' THEN
         v_issue:=public.p6one_billing_document_bl_issue_state(p_tenant,v_row.id);
       ELSE
         -- The BdF state route may legitimately be absent until its own lot.
         EXECUTE 'SELECT public.p6one_billing_document_bdf_issue_state($1,$2)'
           INTO v_issue USING p_tenant,v_row.id;
       END IF;
     EXCEPTION WHEN no_data_found OR insufficient_privilege THEN v_issue:=NULL;
     END;
   END IF;

   v_bl_references:=NULL;
   IF p_kind='bdf' AND v_issue->>'reference' IS NOT NULL THEN
     v_bl_references:='[]'::jsonb;
     FOR v_bl_reference IN
       SELECT DISTINCT a.bl_reference
       FROM p6one_billing_drafts.bdf_line_allocations a
       WHERE a.organization_id=p_tenant AND a.bdf_reference=v_issue->>'reference'
       ORDER BY a.bl_reference
     LOOP
       BEGIN
         PERFORM p6one_billing_drafts.read_accepted_bl_source(p_tenant,v_bl_reference,false);
         v_bl_references:=v_bl_references||jsonb_build_array(v_bl_reference);
       EXCEPTION WHEN insufficient_privilege OR no_data_found THEN NULL;
       END;
     END LOOP;
     v_bl_references:=NULLIF(v_bl_references,'[]'::jsonb);
   END IF;

   SELECT sum((line->>'totalCents')::numeric)::text INTO v_total_cents
   FROM jsonb_array_elements(v_draft->'lines') line;
   v_rows:=v_rows||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
     'id',v_draft->'id','kind',v_draft->'kind','version',v_draft->'version','clientId',v_draft->'clientId',
     'projectId',v_draft->'projectId','currency',v_draft->'currency',
     'createdAt',v_row.created_at,'periodStart',v_draft->'periodStart','periodEnd',v_draft->'periodEnd',
     'observations',v_draft->'observations','totalCents',v_total_cents,
     'status',CASE WHEN v_issue->>'reference' IS NOT NULL THEN 'issued'
       WHEN v_issue IS NULL THEN 'unavailable' ELSE 'draft' END,
     'reference',v_issue->'reference','issuedAt',v_issue->'issuedAt',
     'relatedDeliveryReferences',v_bl_references,
     'lines',(SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
       'lineNumber',line->'lineNumber','projectId',line->'projectId','orderId',line->'orderId',
       'lotLabel',line->'lotLabel','totalCents',line->>'totalCents'
     )) ORDER BY (line->>'lineNumber')::integer),'[]'::jsonb) FROM jsonb_array_elements(v_draft->'lines') line)
   )));
   v_after:=v_row.id;
 END LOOP;
 RETURN jsonb_build_object('rows',v_rows,'nextCursor',CASE WHEN v_has_more THEN v_after END);
END
$function$;
CREATE OR REPLACE FUNCTION p6one_billing_drafts.read_supervision_register(p_tenant uuid, p_kind text, p_after uuid, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
AS $function$
DECLARE
 v_actor uuid:=auth.uid();
 v_temporary boolean;
 v_founder_mode boolean;
 v_anchor timestamptz;
 v_row record;
 v_rows jsonb:='[]';
 v_after uuid;
 v_more boolean:=false;
 v_scanned integer:=0;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF v_actor IS NULL OR p_tenant IS NULL OR public.is_organization_member(p_tenant) IS NOT TRUE
 THEN RAISE EXCEPTION 'BILLING_SUPERVISION_DENIED' USING ERRCODE='42501'; END IF;
 v_founder_mode:=p6one_billing_drafts.is_founder_tenant_mode(p_tenant) IS TRUE;
 IF (CASE WHEN v_founder_mode THEN p6one_billing_drafts.billing_action_allowed(p_tenant,'view') IS TRUE
        ELSE public.is_platform_superadmin() IS FALSE
          AND public.p6one_authorize(p_tenant,'finance','READ') IS TRUE
          AND p6one_finance_period.scope_allowed(p_tenant,'finance.billing','view') IS TRUE END) IS NOT TRUE
 THEN RAISE EXCEPTION 'BILLING_SUPERVISION_DENIED' USING ERRCODE='42501'; END IF;
 IF to_regprocedure('p6one_billing_drafts.billing_temporary_grant_active(uuid)') IS NOT NULL THEN
   EXECUTE 'SELECT p6one_billing_drafts.billing_temporary_grant_active($1)' INTO v_temporary USING p_tenant;
   IF v_temporary IS DISTINCT FROM false THEN
     RAISE EXCEPTION 'BILLING_SUPERVISION_DENIED' USING ERRCODE='42501';
   END IF;
 END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('bl','bdf') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 25 THEN
   RAISE EXCEPTION 'BILLING_SUPERVISION_INVALID_REQUEST' USING ERRCODE='22023';
 END IF;

 IF p_after IS NOT NULL THEN
   SELECT receipt.issued_at INTO v_anchor
   FROM p6one_billing_drafts.issued_references receipt
   JOIN p6one_billing_drafts.issued_snapshots frozen USING (organization_id,reference)
   WHERE receipt.organization_id=p_tenant AND receipt.document_type=p_kind AND receipt.draft_id=p_after
     AND p6one_billing_drafts.supervision_document_allowed(p_tenant,receipt.draft_id,frozen.snapshot,v_founder_mode);
   IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_SUPERVISION_INVALID_CURSOR' USING ERRCODE='22023'; END IF;
 END IF;

 FOR v_row IN
   WITH eligible AS MATERIALIZED (
     SELECT DISTINCT g.scope_id FROM public.canonical_access_grants g
     WHERE NOT v_founder_mode AND g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='finance'
       AND g.permission_key='READ' AND g.scope_key='document' AND g.scope_id IS NOT NULL AND g.effect='allow'
       AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
       AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
   )
   SELECT receipt.draft_id,receipt.reference,receipt.issued_at,receipt.draft_version,frozen.snapshot
   FROM p6one_billing_drafts.issued_references receipt
   JOIN p6one_billing_drafts.issued_snapshots frozen USING (organization_id,reference)
   LEFT JOIN eligible ON receipt.draft_id=eligible.scope_id
   WHERE receipt.organization_id=p_tenant AND receipt.document_type=p_kind
     AND (v_founder_mode OR eligible.scope_id IS NOT NULL)
     AND (p_after IS NULL OR (receipt.issued_at,receipt.draft_id)<(v_anchor,p_after))
   ORDER BY receipt.issued_at DESC,receipt.draft_id DESC LIMIT 251
 LOOP
   v_scanned:=v_scanned+1;
   IF v_scanned>250 THEN RAISE EXCEPTION 'BILLING_SUPERVISION_SCAN_LIMIT' USING ERRCODE='54000'; END IF;
   IF p6one_billing_drafts.supervision_document_allowed(p_tenant,v_row.draft_id,v_row.snapshot,v_founder_mode) IS NOT TRUE
   THEN CONTINUE; END IF;
   IF jsonb_array_length(v_rows)=p_limit THEN
     v_more:=true;
     EXIT;
   END IF;

   -- Deliberate summary only. The existing editor, source proofs and formal PDF
   -- remain governed by their own exact read/export and author checks.
   v_rows:=v_rows||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
     'id',v_row.draft_id,'version',v_row.draft_version,'kind',p_kind,'status','issued',
     'reference',v_row.reference,'issuedAt',v_row.issued_at,
     'clientId',v_row.snapshot->'clientId','projectId',v_row.snapshot->'projectId','currency',v_row.snapshot->'currency',
     'periodStart',v_row.snapshot->'periodStart','periodEnd',v_row.snapshot->'periodEnd',
     'totalCents',(SELECT sum((line->>'totalCents')::numeric)::text FROM jsonb_array_elements(v_row.snapshot->'lines') line)
   )));
   v_after:=v_row.draft_id;
 END LOOP;
 RETURN jsonb_build_object('rows',v_rows,'nextCursor',CASE WHEN v_more THEN v_after END);
END
$function$;

CREATE OR REPLACE FUNCTION p6one_billing_drafts.attest_bl_acceptance(p_tenant uuid, p_reference text, p_document uuid, p_version uuid, p_accepted_on date, p_customer_signer text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
AS $function$
DECLARE
 v_snapshot jsonb;
 v_evidence jsonb;
 v_acceptance p6one_billing_drafts.bl_acceptances%ROWTYPE;
 v_signer text:=btrim(p_customer_signer);
BEGIN
 v_snapshot:=p6one_billing_drafts.read_accepted_bl_source(p_tenant,p_reference,true);
 IF p_document IS NULL OR p_version IS NULL OR p_accepted_on IS NULL OR NOT isfinite(p_accepted_on)
   OR p_accepted_on<((v_snapshot->>'issuedAt')::timestamptz AT TIME ZONE 'UTC')::date
   OR p_accepted_on>(statement_timestamp() AT TIME ZONE 'UTC')::date
   OR v_signer IS NULL OR length(v_signer) NOT BETWEEN 1 AND 160
 THEN RAISE EXCEPTION 'BL_ACCEPTANCE_INVALID' USING ERRCODE='22023'; END IF;
 IF public.p6one_authorize(p_tenant,'documents','READ','document',p_document) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','READ','document',p_version) IS NOT TRUE
 THEN RAISE EXCEPTION 'BL_ACCEPTANCE_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;

 PERFORM 1 FROM p6one_billing_drafts.issued_references WHERE organization_id=p_tenant AND reference=p_reference FOR UPDATE;
 v_evidence:=p6one_billing_drafts.bl_evidence_binding(p_tenant,(v_snapshot->>'id')::uuid,p_document,p_version);
 IF v_evidence IS NULL THEN RAISE EXCEPTION 'BL_ACCEPTANCE_EVIDENCE_UNCONFIRMED' USING ERRCODE='22023'; END IF;

 SELECT * INTO v_acceptance FROM p6one_billing_drafts.bl_acceptances
 WHERE organization_id=p_tenant AND bl_reference=p_reference;
 IF FOUND THEN
   IF (v_acceptance.evidence_document_id,v_acceptance.evidence_version_id,v_acceptance.evidence_binding,
       v_acceptance.accepted_on,v_acceptance.customer_signer) IS DISTINCT FROM
      (p_document,p_version,v_evidence,p_accepted_on,v_signer)
   THEN RAISE EXCEPTION 'BL_ACCEPTANCE_IMMUTABLE' USING ERRCODE='PT409'; END IF;
 ELSE
   INSERT INTO p6one_billing_drafts.bl_acceptances(organization_id,bl_reference,evidence_document_id,
      evidence_version_id,evidence_binding,accepted_on,customer_signer,recorded_by)
    VALUES(p_tenant,p_reference,p_document,p_version,v_evidence,p_accepted_on,v_signer,auth.uid())
    RETURNING * INTO v_acceptance;
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
    VALUES(auth.uid(),p_tenant,'billing_bl.attest_acceptance','finance_billing_document_draft',(v_snapshot->>'id')::uuid,'success',
      jsonb_build_object('reference',p_reference,'documentId',p_document,'versionId',p_version,
        'acceptedOn',p_accepted_on,'proofKind','client_document_attested'));
 END IF;
 RETURN jsonb_build_object('reference',p_reference,'acceptedOn',v_acceptance.accepted_on,
   'recordedAt',v_acceptance.recorded_at,'proofKind','client_document_attested');
END
$function$;
\ir finance-billing-document-lifecycle.sql
GRANT EXECUTE ON FUNCTION public.p6one_billing_invoice(uuid,text,text,text,uuid,jsonb,integer,text,date,text,jsonb),
 p6one_billing_drafts.invoice_command(uuid,text,text,text,uuid,jsonb,integer,text,date,text,jsonb) TO authenticated;
SET ROLE authenticated;
SET fixture.aal='aal2';
SET fixture.scope='yes';
SET fixture.approver='yes';
SET fixture.share='no';
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_document_lifecycle(%L,%L,%L,%L,%L,%L)',
 :'org',:'bdf','visa',:'visa_key','GED-proof','Visa test'),'42501'),'independent reviewer required');
SET fixture.actor='30000000-0000-4000-8000-000000000002';
SELECT pg_temp.ok((p->>'version')::integer=2,'visa binds exact issued version')
 FROM public.p6one_billing_document_lifecycle(:'org',:'bdf','visa',:'visa_key','GED-proof','Visa test') p;
SELECT pg_temp.ok(p->>'action'='visa','canonical command idempotency')
 FROM public.p6one_billing_document_lifecycle(:'org',:'bdf','visa',:'visa_key','GED-proof','Visa test') p;
SELECT pg_temp.ok(p->>'action'='sign','signature attestation')
 FROM public.p6one_billing_document_lifecycle(:'org',:'bdf','sign',gen_random_uuid(),'Signed reference','Signed fixture') p;
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_document_lifecycle(%L,%L,%L,gen_random_uuid(),%L,%L)',
 :'org',:'bdf','transmit','dispatch reference','dispatch test'),'42501'),'transmission needs separate share right');
SET fixture.share='yes';
SELECT pg_temp.ok(p->>'action'='transmit','record transmission without sending')
 FROM public.p6one_billing_document_lifecycle(:'org',:'bdf','transmit',gen_random_uuid(),'Dispatch reference','Dispatch test') p;
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_document_lifecycle(%L,%L,%L,gen_random_uuid(),NULL,%L)',
 :'org',:'ready_bl','cancel','Cannot undo acceptance'),'PT409'),'accepted BL cannot be cancelled by this command');
RESET ROLE;
SELECT pg_temp.ok(p#>>'{lines,0,remainingCents}'='9000','allocation consumes 30 before cancellation')
 FROM p6one_billing_drafts.bl_availability(:'org','BL-2026-001') p;
SET ROLE authenticated;
SELECT pg_temp.ok(p->>'action'='cancel','cancel emitted request without removing the version')
 FROM public.p6one_billing_document_lifecycle(:'org',:'bdf','cancel',gen_random_uuid(),NULL,'Order changed') p;
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_invoice(%L,%L,%L)',:'org','BFA-2026-002','read'),'PT409'),
 'cancelled source unavailable to official invoice issuance');
SELECT pg_temp.ok(p->>'action'='archive','archive preserves historical snapshot')
 FROM public.p6one_billing_document_lifecycle(:'org',:'bdf','archive',gen_random_uuid(),NULL,'Evidence retained') p;
SELECT pg_temp.ok((p->'history')?'archive' AND (p->'history')?'transmit' AND p->'available'='[]','no mutation after archive')
 FROM public.p6one_billing_document_lifecycle(:'org',:'bdf') p;
SELECT pg_temp.ok(p->>'action'='cancel','unaccepted BL can be cancelled')
 FROM public.p6one_billing_document_lifecycle(:'org',:'opening_bl','cancel',gen_random_uuid(),NULL,'Duplicate source') p;
RESET ROLE;
SELECT pg_temp.ok(p6one_billing_drafts.billing_lifecycle_status(:'org',:'bdf')='archived' AND p6one_billing_drafts.billing_lifecycle_status(:'org',:'opening_bl')='cancelled', 'canonical registry projects both terminal statuses');
SELECT pg_temp.ok(p#>>'{lines,0,remainingCents}'='12000','cancellation frees 30 without deleting the allocation')
 FROM p6one_billing_drafts.bl_availability(:'org','BL-2026-001') p;
SELECT pg_temp.ok(pg_temp.denied(format('SELECT p6one_billing_drafts.read_accepted_bl_source(%L,%L,false)',
 :'org','BL-2026-002'),'PT409'),'cancelled unaccepted BL is not a later acceptance source');
SELECT pg_temp.ok((SELECT count(*)=1 FROM p6one_billing_drafts.bdf_line_allocations)
 AND (SELECT count(*)=4 FROM p6one_billing_drafts.issued_snapshots)
 AND (SELECT count(*)=6 FROM public.canonical_audit_events WHERE action_key LIKE 'billing_document.%'),
 'canonical audit, frozen old versions and allocation remain');
\ir finance-billing-document-lifecycle-rollback.sql
SET ROLE authenticated;
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_document_lifecycle(%L,%L)',:'org',:'bdf'),'42501'),
 'rollback suspends the public lifecycle');
RESET ROLE;
SELECT pg_temp.ok(p#>>'{lines,0,remainingCents}'='12000','rollback preserves the historical cancellation')
 FROM p6one_billing_drafts.bl_availability(:'org','BL-2026-001') p;
\echo P6ONE_TEST_PASS invoice lifecycle, exact issued version, refund-safe availability and rollback
