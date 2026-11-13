BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- The existing canonical update command remains the only mutation engine.
-- Its row lock, expected versions, tenant/WRITE decision and audit are retained.
-- An absent bound preserves history. A general update cannot silently erase an
-- already recorded bound: any future correction workflow must be explicit.
DO $port$
DECLARE original text;patched text;anchor text:='  selected_site_id :=';
 guard_sql text:=$guard$
  IF (
   current_employee.arrival_date IS NOT NULL AND (
    changes ? 'arrival_date' AND nullif(btrim(changes->>'arrival_date'),'') IS NULL OR
    coalesce(changes->'employee_patch','{}'::jsonb) ? 'arrival_date' AND nullif(btrim(changes->'employee_patch'->>'arrival_date'),'') IS NULL
   ) OR current_employee.departure_date IS NOT NULL AND (
    changes ? 'departure_date' AND nullif(btrim(changes->>'departure_date'),'') IS NULL OR
    coalesce(changes->'employee_patch','{}'::jsonb) ? 'departure_date' AND nullif(btrim(changes->'employee_patch'->>'departure_date'),'') IS NULL
   )
  ) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='RH_EMPLOYMENT_DATE_CLEAR_REQUIRES_WORKFLOW'; END IF;
$guard$;
BEGIN
 original:=replace(pg_get_functiondef('public.update_hr_employee_with_contract(uuid,jsonb)'::regprocedure),chr(13),'');
 IF position('RH_EMPLOYMENT_DATE_CLEAR_REQUIRES_WORKFLOW' IN original)>0 THEN RAISE EXCEPTION 'RH_EMPLOYMENT_DATE_GUARD_ALREADY_INSTALLED'; END IF;
 IF position('RH_STALE_RESOURCE' IN original)=0 OR position('p6one_hr_apply_resource_patch' IN original)=0 OR position(anchor IN original)=0 THEN RAISE EXCEPTION 'RH_EMPLOYMENT_DATE_UPDATE_CONTRACT_DRIFT'; END IF;
 patched:=replace(original,anchor,guard_sql||anchor);
 IF patched=original THEN RAISE EXCEPTION 'RH_EMPLOYMENT_DATE_GUARD_PORT_INCOMPLETE'; END IF;
 EXECUTE patched;
END $port$;
NOTIFY pgrst,'reload schema';
COMMIT;
