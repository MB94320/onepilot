BEGIN;
-- Exact, read-only projection delta; preserve the live function, owner,
-- SECURITY DEFINER setting, search_path, grants and every authorization guard.
-- Verified QA metadata: read_model prosecdef=true; public wrapper=false.
DO $migration$
DECLARE source text;updated text;before_acl aclitem[];before_owner oid;
 needle constant text := 'd.code reference,d.planned_date,d.internal_validation_status status';
BEGIN
 SELECT pg_get_functiondef(p.oid),p.proacl,p.proowner INTO source,before_acl,before_owner
 FROM pg_proc p WHERE p.oid='p6one_delivery.read_model(uuid,text,integer)'::regprocedure;
 IF strpos(source,'d.code reference,d.planned_date,d.replanned_date,d.internal_validation_status status')>0 THEN RETURN;END IF;
 IF length(source)-length(replace(source,needle,''))<>length(needle) THEN
  RAISE EXCEPTION 'READ_MODEL_DATE_PROJECTION_DRIFT';
 END IF;
 updated:=replace(source,needle,'d.code reference,d.planned_date,d.replanned_date,d.internal_validation_status status');
 EXECUTE updated;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid='p6one_delivery.read_model(uuid,text,integer)'::regprocedure
  AND p.prosecdef AND p.proacl IS NOT DISTINCT FROM before_acl AND p.proowner=before_owner) THEN
  RAISE EXCEPTION 'READ_MODEL_SECURITY_METADATA_CHANGED';
 END IF;
END $migration$;
COMMIT;
