-- Retain all recorded descriptions, audit events and reference constraints.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $rollback$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('public.p6one_hr_save_function_description(uuid,uuid,timestamptz,jsonb)','a8c07bc8615b12c003bf350401b2ffbe'),
   ('public.p6one_hr_function_description_capability(uuid)','54f566f071a53b9f386120688f758f28')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(btrim(replace(f.prosrc,E'\r\n',E'\n'),E'\n')) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'RH_FUNCTION_DESCRIPTION_ROLLBACK_DRIFT'; END IF;
END
$rollback$;
DROP FUNCTION public.p6one_hr_save_function_description(uuid,uuid,timestamptz,jsonb);
DROP FUNCTION public.p6one_hr_function_description_capability(uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
