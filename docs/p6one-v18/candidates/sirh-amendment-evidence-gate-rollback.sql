BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION p6one_hr_amendment_evidence_private.approved(uuid,uuid,uuid,date,numeric,jsonb,uuid,uuid);
DROP SCHEMA p6one_hr_amendment_evidence_private;
COMMIT;
