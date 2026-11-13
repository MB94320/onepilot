BEGIN;
SET LOCAL ROLE postgres;
DO $$ DECLARE body text; BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure) INTO body;
 IF position(' IF NEW.template_id IS NULL AND NEW.template_snapshot IS NOT NULL' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_SIGNED_REFERENCE_ANCHOR_MISSING';END IF;
 body:=replace(body,' IF NEW.template_id IS NULL AND NEW.template_snapshot IS NOT NULL',$guard$
 IF NEW.workflow_stage IN ('validated','closed') AND NEW.template_snapshot IS NULL THEN RAISE EXCEPTION 'AUDIT_TEMPLATE_REQUIRED';END IF;
 IF NEW.template_id IS NULL AND NEW.template_snapshot IS NOT NULL$guard$);
 EXECUTE body;
END $$;
COMMIT;
