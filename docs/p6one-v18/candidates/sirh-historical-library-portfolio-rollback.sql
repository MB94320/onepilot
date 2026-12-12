BEGIN;
-- Revoke only the extra read path. Preserve the restored references and audit.
DROP POLICY rh_historical_library_read ON public.hr_skill_catalog;
COMMIT;