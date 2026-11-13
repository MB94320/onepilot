BEGIN;
-- Project current control state from the canonical decisions, independently of
-- the viewer's SHARE permission. No transmission/acceptance/state is written.
DO $migration$
DECLARE source text;before_acl aclitem[];before_owner oid;
 needle constant text := 'p.segregated,p.deliverable_id IS NOT NULL "policyConfigured"';
 replacement constant text := 'p.segregated,(p.deliverable_id IS NOT NULL AND cardinality(p.required_levels)>0 AND NOT EXISTS(SELECT 1 FROM unnest(p.required_levels) level WHERE NOT p6one_delivery.gate_approved(p_tenant,''deliverable'',d.id,level,p.producer_id,p.segregated))) "internalChecksComplete",p.deliverable_id IS NOT NULL "policyConfigured"';
BEGIN
 SELECT pg_get_functiondef(p.oid),p.proacl,p.proowner INTO source,before_acl,before_owner
 FROM pg_proc p WHERE p.oid='p6one_delivery.read_model(uuid,text,integer)'::regprocedure;
 IF strpos(source,replacement)>0 THEN RETURN;END IF;
 IF length(source)-length(replace(source,needle,''))<>length(needle) THEN RAISE EXCEPTION 'DELIVERY_CONTROL_PROJECTION_DRIFT';END IF;
 EXECUTE replace(source,needle,replacement);
 IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid='p6one_delivery.read_model(uuid,text,integer)'::regprocedure
 AND p.prosecdef AND p.proacl IS NOT DISTINCT FROM before_acl AND p.proowner=before_owner) THEN RAISE EXCEPTION 'READ_MODEL_SECURITY_METADATA_CHANGED';END IF;
END $migration$;
COMMIT;
