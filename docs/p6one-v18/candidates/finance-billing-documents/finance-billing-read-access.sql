-- Allow ordinary viewing at the view level for the exact billing submodule.
-- Keep mutation levels, object decisions, explicit denials and function ACL unchanged.
BEGIN;
DO $migration$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_finance_period.scope_allowed(uuid,text,text)');
 v_from text:=$old$effect='allow' AND access_level IN ('edit','admin') AND cardinality(submodule_keys)>0$old$;
 v_to text:=$new$effect='allow' AND (access_level IN ('edit','admin')
      OR (p_scope='finance.billing' AND p_action='view' AND access_level='view'))
    AND cardinality(submodule_keys)>0$new$;
 v_definition text;
BEGIN
 IF v_target IS NULL OR NOT EXISTS (
   SELECT FROM pg_proc WHERE oid=v_target AND md5(prosrc)='b89e7584940d2d0ff496e774063d65a0'
 ) THEN RAISE EXCEPTION 'BILLING_READ_SCOPE_CONTRACT_CHANGED'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 EXECUTE replace(v_definition,v_from,v_to);
 IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=v_target AND md5(prosrc)='291bd8545a6371e3e66f372017668de4')
 THEN RAISE EXCEPTION 'BILLING_READ_SCOPE_PATCH_FAILED'; END IF;
END
$migration$;
COMMIT;
