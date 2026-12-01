BEGIN;
-- Disable access to the candidate while retaining any revisions and audit.
REVOKE EXECUTE ON FUNCTION public.p6one_finance_closure_review(uuid,text,date,text,integer,text,text,date,text)
  FROM authenticated;
REVOKE EXECUTE ON FUNCTION p6one_finance_closure.review(uuid,text,date,text,integer,text,text,date,text)
  FROM authenticated;
REVOKE USAGE ON SCHEMA p6one_finance_closure FROM authenticated;
COMMIT;
