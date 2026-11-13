DO $$
DECLARE changed text[];
BEGIN
 IF (SELECT state FROM qa_numbering_before) IS DISTINCT FROM pg_temp.quality_numbering_state() THEN
  RAISE EXCEPTION 'MIGRATION_CHANGED_DATA_OR_SECURITY';
 END IF;
 SELECT array_agg(b.signature ORDER BY b.signature) INTO changed FROM qa_numbering_definitions b
 WHERE b.definition IS DISTINCT FROM pg_get_functiondef(b.oid);
 IF changed IS DISTINCT FROM ARRAY[
 'next_project_code(uuid,integer,text)',
 'p6one_delivery.command(uuid,text,uuid,uuid,jsonb,text)',
 'p6one_delivery.next_number(uuid,text)']::text[] THEN
  RAISE EXCEPTION 'UNEXPECTED_DEFINITION_DIFF: %',changed;
 END IF;
 RAISE NOTICE 'PASS: exact three-function diff; every public/delivery row, historical reference, NOVA, owner/ACL/RLS/role/membership unchanged';
END $$;
SELECT b.signature,md5(b.definition) before_hash,md5(pg_get_functiondef(b.oid)) after_hash
FROM qa_numbering_definitions b WHERE b.definition IS DISTINCT FROM pg_get_functiondef(b.oid) ORDER BY 1;
