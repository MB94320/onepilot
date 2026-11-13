BEGIN;
SET LOCAL ROLE postgres;
DO $$ DECLARE body text;BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_response_guard()'::regprocedure) INTO body;
 IF position('e.archived_at IS NULL' IN body)>0 THEN
  body:=replace(body,' AND e.archived_at IS NULL','');EXECUTE body;
 ELSIF position('AUDIT_OWNER_SCOPE_DENIED' IN body)=0 THEN
  RAISE EXCEPTION 'AUDIT_GUARD_ANCHOR_MISSING';
 END IF;
END $$;
COMMIT;
