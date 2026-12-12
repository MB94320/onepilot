BEGIN;
SET LOCAL ROLE postgres;
DROP FUNCTION p6one_delivery.hr_audit_template_v1();
COMMIT;
