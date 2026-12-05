BEGIN;

-- Revoke the journal endpoint during application rollback. Keep its data and the
-- period trigger with its transaction fence so closed months remain closed.
-- The old period command continues to work for open months. Restoring journal
-- access requires the approved database change before a controlled reopen.
REVOKE EXECUTE ON FUNCTION public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text,uuid,integer,text)
  FROM authenticated;

COMMIT;