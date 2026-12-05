BEGIN;

-- Keep all validated entries, idempotency receipts, period locks and audit events.
REVOKE EXECUTE ON FUNCTION public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text)
  FROM authenticated;

COMMIT;