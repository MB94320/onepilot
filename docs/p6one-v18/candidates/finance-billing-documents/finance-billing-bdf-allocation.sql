-- Local candidate for availability and a private allocation contract.
-- The future BdF issue command must write its frozen snapshot and call reserve
-- in the same transaction. This file exposes no allocation or issuance endpoint.
BEGIN;

CREATE TABLE p6one_billing_drafts.bdf_line_allocations (
  organization_id uuid NOT NULL,
  bdf_reference text NOT NULL,
  bdf_line_number integer NOT NULL CHECK (bdf_line_number BETWEEN 1 AND 200),
  bl_reference text NOT NULL,
  bl_line_number integer NOT NULL CHECK (bl_line_number BETWEEN 1 AND 200),
  quantity numeric(18,6) NOT NULL CHECK (quantity>0),
  total_cents bigint NOT NULL CHECK (total_cents>=0),
  PRIMARY KEY (organization_id,bdf_reference,bdf_line_number),
  FOREIGN KEY (organization_id,bdf_reference)
    REFERENCES p6one_billing_drafts.issued_references(organization_id,reference),
  FOREIGN KEY (organization_id,bl_reference)
    REFERENCES p6one_billing_drafts.bl_acceptances(organization_id,bl_reference)
);
CREATE INDEX p6one_bl_allocated_line ON p6one_billing_drafts.bdf_line_allocations(organization_id,bl_reference,bl_line_number);
ALTER TABLE p6one_billing_drafts.bdf_line_allocations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_billing_drafts.bdf_line_allocations FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER p6one_keep_bdf_allocation
BEFORE UPDATE OR DELETE ON p6one_billing_drafts.bdf_line_allocations
FOR EACH ROW EXECUTE FUNCTION p6one_billing_drafts.keep_issued_reference();

CREATE FUNCTION p6one_billing_drafts.bl_availability(p_tenant uuid,p_reference text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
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
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.bl_availability(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.bl_availability(uuid,text) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_bl_availability(p_tenant uuid,p_reference text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.bl_availability(p_tenant,p_reference)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_bl_availability(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_bl_availability(uuid,text) TO authenticated;

-- Private helper for a future, independently guarded BdF issue command.
-- Source rows are serialized per BL, and an issued BdF line is charged at
-- most once. Called in a transaction issuing several BLs, lock BL references
-- in ascending order before invoking this function for those lines.
CREATE FUNCTION p6one_billing_drafts.reserve_bdf_line(p_tenant uuid,p_bl text,p_bl_line integer,p_bdf text,p_bdf_line integer)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $body$
DECLARE
 v_ready jsonb;
 v_bl jsonb;
 v_bdf jsonb;
 v_source_line jsonb;
 v_target_line jsonb;
 v_remaining jsonb;
 v_quantity numeric;
 v_remaining_quantity numeric;
 v_total_cents bigint;
 v_remaining_cents bigint;
 v_existing p6one_billing_drafts.bdf_line_allocations%ROWTYPE;
BEGIN
 -- Under repeatable read the lock alone cannot refresh the ledger snapshot.
 IF current_setting('transaction_isolation')='repeatable read'
 THEN RAISE EXCEPTION 'BDF_ALLOCATION_REQUIRES_CURRENT_BALANCE' USING ERRCODE='0A000'; END IF;
 IF p_bl_line IS NULL OR p_bdf_line IS NULL OR p_bl_line NOT BETWEEN 1 AND 200 OR p_bdf_line NOT BETWEEN 1 AND 200
 THEN RAISE EXCEPTION 'BDF_ALLOCATION_LINE_INVALID' USING ERRCODE='22023'; END IF;

 v_bl:=p6one_billing_drafts.read_accepted_bl_source(p_tenant,p_bl,true);
 PERFORM 1 FROM p6one_billing_drafts.issued_references WHERE organization_id=p_tenant AND reference=p_bl FOR UPDATE;
 SELECT frozen.snapshot INTO v_bdf
 FROM p6one_billing_drafts.issued_references receipt
 JOIN p6one_billing_drafts.issued_snapshots frozen USING (organization_id,reference)
 WHERE receipt.organization_id=p_tenant AND receipt.reference=p_bdf AND receipt.document_type='bdf'
 FOR UPDATE OF receipt;
 IF v_bdf IS NULL THEN RAISE EXCEPTION 'BDF_ISSUED_SNAPSHOT_REQUIRED' USING ERRCODE='22023'; END IF;

 SELECT * INTO v_existing FROM p6one_billing_drafts.bdf_line_allocations
 WHERE organization_id=p_tenant AND bdf_reference=p_bdf AND bdf_line_number=p_bdf_line;
 IF FOUND THEN
   IF (v_existing.bl_reference,v_existing.bl_line_number) IS DISTINCT FROM (p_bl,p_bl_line)
   THEN RAISE EXCEPTION 'BDF_LINE_ALREADY_ALLOCATED' USING ERRCODE='PT409'; END IF;
   RETURN;
 END IF;

 v_ready:=p6one_billing_drafts.bl_availability(p_tenant,p_bl);
 IF v_ready->>'state'<>'accepted' THEN RAISE EXCEPTION 'BDF_ACCEPTED_BL_REQUIRED' USING ERRCODE='PT409'; END IF;
 v_source_line:=v_bl->'lines'->(p_bl_line-1);
 v_target_line:=v_bdf->'lines'->(p_bdf_line-1);
 v_remaining:=v_ready->'lines'->(p_bl_line-1);
 IF v_source_line IS NULL OR v_target_line IS NULL OR v_remaining IS NULL
   OR (v_bl->>'clientId',v_bl->>'currency') IS DISTINCT FROM (v_bdf->>'clientId',v_bdf->>'currency')
   OR (v_source_line->>'unit',coalesce(v_source_line->>'projectId',
        CASE WHEN v_bl->>'lineProjectsStored' IS DISTINCT FROM 'true' THEN v_bl->>'projectId' END),
      v_source_line->>'orderId',v_source_line->>'orderLineId',v_source_line->>'lotLabel',
      (v_source_line->>'unitPriceExcludingTax')::numeric)
      IS DISTINCT FROM
      (v_target_line->>'unit',coalesce(v_target_line->>'projectId',
        CASE WHEN v_bdf->>'lineProjectsStored' IS DISTINCT FROM 'true' THEN v_bdf->>'projectId' END),
      v_target_line->>'orderId',v_target_line->>'orderLineId',v_target_line->>'lotLabel',
      (v_target_line->>'unitPriceExcludingTax')::numeric)
 THEN RAISE EXCEPTION 'BDF_LINE_CONTRACT_MISMATCH' USING ERRCODE='22023'; END IF;

 v_quantity:=(v_target_line->>'quantity')::numeric;
 v_total_cents:=(v_target_line->>'totalCents')::bigint;
 v_remaining_quantity:=(v_remaining->>'remainingQuantity')::numeric;
 v_remaining_cents:=(v_remaining->>'remainingCents')::bigint;
 IF v_quantity IS NULL OR v_quantity<=0 OR v_quantity>v_remaining_quantity
   OR v_total_cents IS NULL OR v_total_cents<0 OR v_total_cents>v_remaining_cents
 THEN RAISE EXCEPTION 'BDF_EXCEEDS_BL_AVAILABILITY' USING ERRCODE='PT409'; END IF;
 IF v_quantity=v_remaining_quantity AND v_total_cents<>v_remaining_cents
 THEN RAISE EXCEPTION 'BDF_FINAL_LINE_ROUNDING_DIFFERENCE' USING ERRCODE='PT409'; END IF;

 INSERT INTO p6one_billing_drafts.bdf_line_allocations
  (organization_id,bdf_reference,bdf_line_number,bl_reference,bl_line_number,quantity,total_cents)
 VALUES(p_tenant,p_bdf,p_bdf_line,p_bl,p_bl_line,v_quantity,v_total_cents);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.reserve_bdf_line(uuid,text,integer,text,integer) FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
