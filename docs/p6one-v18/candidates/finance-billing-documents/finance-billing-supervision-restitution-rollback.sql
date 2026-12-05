BEGIN;
DROP FUNCTION public.p6one_billing_document_ordinary_restitution(uuid,text,uuid,jsonb,text);
DROP FUNCTION p6one_billing_drafts.check_supervision_restitution(uuid,text,uuid,jsonb);
COMMIT;
