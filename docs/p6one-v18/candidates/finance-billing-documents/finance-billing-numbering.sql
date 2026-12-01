-- LOCAL CANDIDATE. Requires the qualified BL/BdF draft migration and the annual
-- three-digit canonical allocator. Does not publish an issuance command.
BEGIN;

CREATE TABLE p6one_billing_drafts.issued_references (
  organization_id uuid NOT NULL,
  draft_id uuid NOT NULL,
  draft_version integer NOT NULL CHECK (draft_version > 0),
  document_type text NOT NULL CHECK (document_type IN ('bl','bdf')),
  reference text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (organization_id,reference),
  UNIQUE (organization_id,draft_id),
  FOREIGN KEY (organization_id,draft_id) REFERENCES public.finance_billing_document_drafts(organization_id,id),
  CHECK (reference ~ CASE document_type WHEN 'bl' THEN '^BL-[1-9][0-9]{3}-[0-9]{3}$' ELSE '^BFA-[1-9][0-9]{3}-[0-9]{3}$' END
    AND right(reference,3) <> '000')
);
ALTER TABLE p6one_billing_drafts.issued_references ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_billing_drafts.issued_references FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON TABLE p6one_billing_drafts.issued_references IS
  'Authoritative immutable reference of an issued BL/BdF. Write only in the same transaction as the gated issuance, frozen version and audit. Cancelled references remain reserved.';

CREATE FUNCTION p6one_billing_drafts.keep_issued_reference()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $immutable$
BEGIN
  IF TG_OP='INSERT' THEN
    PERFORM 1 FROM public.finance_billing_document_drafts AS draft
    WHERE draft.organization_id=NEW.organization_id AND draft.id=NEW.draft_id
      AND draft.kind=NEW.document_type AND draft.version=NEW.draft_version
    FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_ISSUED_REFERENCE_DRAFT_MISMATCH' USING ERRCODE='23514'; END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'BILLING_ISSUED_REFERENCE_IMMUTABLE' USING ERRCODE='23514';
END
$immutable$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.keep_issued_reference() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER p6one_keep_issued_billing_reference
BEFORE INSERT OR UPDATE OR DELETE ON p6one_billing_drafts.issued_references
FOR EACH ROW EXECUTE FUNCTION p6one_billing_drafts.keep_issued_reference();

DO $candidate$
DECLARE
  allocator regprocedure := 'p6one_delivery.next_number(uuid,text)'::regprocedure;
  original text := pg_get_functiondef(allocator);
  original_check text;
  entity_anchor constant text := $anchor$    WHEN 'document' THEN prefix := 'DOCUMENT'; source_relation := 'public.platform_document_catalog';$anchor$;
  branches constant text := $branch$    WHEN 'bl', 'bdf' THEN
      prefix := CASE p_entity WHEN 'bl' THEN 'BL' ELSE 'BFA' END;
      source_relation := 'p6one_billing_drafts.issued_references';
      source_column := 'reference';
      document_type := p_entity;
$branch$;
BEGIN
  IF original IS NULL
     OR position('NUMBERING_LIMIT_REACHED' IN original)=0
     OR position('quality-number:' IN original)=0
     OR position($check$lpad(issued::text,3,'0')$check$ IN original)=0
     OR position(entity_anchor IN original)=0
     OR has_function_privilege('anon',allocator,'EXECUTE')
     OR has_function_privilege('authenticated',allocator,'EXECUTE')
     OR has_function_privilege('service_role',allocator,'EXECUTE')
  THEN RAISE EXCEPTION 'BILLING_NUMBERING_ALLOCATOR_NOT_READY'; END IF;

  IF EXISTS (SELECT FROM p6one_delivery.counters WHERE prefix IN ('BL','BFA'))
     OR EXISTS (SELECT FROM p6one_delivery.number_policies WHERE prefix IN ('BL','BFA'))
  THEN RAISE EXCEPTION 'BILLING_NUMBERING_PREFIX_ALREADY_RESERVED'; END IF;

  SELECT pg_get_expr(conbin,conrelid) INTO original_check
  FROM pg_constraint
  WHERE conrelid='p6one_delivery.counters'::regclass
    AND conname='counters_entity_type_check' AND contype='c' AND convalidated;
  IF original_check IS NULL THEN RAISE EXCEPTION 'BILLING_NUMBERING_COUNTER_CONSTRAINT_NOT_READY'; END IF;
  ALTER TABLE p6one_delivery.counters DROP CONSTRAINT counters_entity_type_check;
  EXECUTE format('ALTER TABLE p6one_delivery.counters ADD CONSTRAINT counters_entity_type_check CHECK (entity_type IN (%L,%L) OR (%s))',
    'bl','bdf',original_check);

  -- BL and BFA are fixed Finance prefixes. Other configurable entities retain
  -- their policies and cannot begin a conflicting series after installation.
  ALTER TABLE p6one_delivery.counters ADD CONSTRAINT p6one_billing_counter_prefix_scope
    CHECK (CASE entity_type WHEN 'bl' THEN prefix='BL' AND year>0 AND padding=3 AND counter BETWEEN 1 AND 999
       WHEN 'bdf' THEN prefix='BFA' AND year>0 AND padding=3 AND counter BETWEEN 1 AND 999
       ELSE prefix NOT IN ('BL','BFA') END);
  ALTER TABLE p6one_delivery.number_policies ADD CONSTRAINT p6one_billing_prefix_reserved
    CHECK (prefix NOT IN ('BL','BFA') AND entity_type NOT IN ('bl','bdf'));

  EXECUTE replace(original,entity_anchor,branches||entity_anchor);
END
$candidate$;

COMMIT;
