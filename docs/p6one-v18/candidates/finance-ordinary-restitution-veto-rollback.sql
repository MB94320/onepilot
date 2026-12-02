-- Local V4 candidate. RESTRICT requires removing a reviewed dependent reader first.
BEGIN;
DROP FUNCTION p6one_finance_period.ordinary_restitution_veto(uuid,text,jsonb) RESTRICT;
COMMIT;
