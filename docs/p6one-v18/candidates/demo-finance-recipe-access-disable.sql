BEGIN;
LOCK TABLE p6one_demo_finance_recipe.activation_window IN ACCESS EXCLUSIVE MODE;
DO $rollback$
BEGIN
  IF EXISTS (SELECT FROM p6one_demo_finance_recipe.grant_batches WHERE revoked_at IS NULL AND ends_at>statement_timestamp()) THEN
    RAISE EXCEPTION 'DEMO_FINANCE_RECIPE_ACTIVE_BATCHES_REQUIRE_REVOCATION' USING ERRCODE='55000';
  END IF;
END
$rollback$;
UPDATE p6one_demo_finance_recipe.activation_window SET ends_at='-infinity' WHERE singleton;
REVOKE EXECUTE ON FUNCTION public.p6_demo_finance_recipe_access(text,uuid,text),
  p6one_demo_finance_recipe.change_access(text,uuid,text) FROM authenticated;
-- The normal route revokes each batch before this disable command. Existing
-- grants still obey ends_at. Batches and audit remain for verification.
COMMIT;
