BEGIN;
SET LOCAL lock_timeout='3s';

-- Restore the previous application contract while retaining recorded periods and their constraint.

DO $patch_avv_detail$
DECLARE
 target regprocedure:= 'p6one_delivery.avv_detail(uuid,uuid)'::regprocedure;
 definition text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT definition FROM pg_proc WHERE oid=target
   AND prosecdef AND pg_get_userbyid(proowner)='postgres' AND proconfig=ARRAY['search_path=pg_catalog']
   AND pronargdefaults=0 AND md5(btrim(replace(prosrc,E'\r\n',E'\n'), E'\n'))='22821891f0dfa3743f2611d786909688';
 definition:=replace(definition,$prior$'planned_hours',n.planned_hours,'planned_start_date',n.planned_start_date,'planned_end_date',n.planned_end_date,'justification'$prior$,$next$'planned_hours',n.planned_hours,'justification'$next$);
 definition:=replace(definition,$prior$'canWrite',can_write,'needPeriodV1',true,$prior$,$next$'canWrite',can_write,$next$);
 EXECUTE definition;
 IF (SELECT md5(btrim(replace(prosrc,E'\r\n',E'\n'), E'\n')) FROM pg_proc WHERE oid=target)<>'cf2f0c012046917bdca06dd03f98ce72' THEN
  RAISE EXCEPTION 'AVV_PERIOD_PATCH_DRIFT';
 END IF;
END
$patch_avv_detail$;

DO $patch_avv_command$
DECLARE
 target regprocedure:= 'p6one_delivery.avv_command(uuid,text,uuid,uuid,jsonb,text)'::regprocedure;
 definition text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT definition FROM pg_proc WHERE oid=target
   AND prosecdef AND pg_get_userbyid(proowner)='postgres' AND proconfig=ARRAY['search_path=pg_catalog']
   AND pronargdefaults=0 AND md5(btrim(replace(prosrc,E'\r\n',E'\n'), E'\n'))='bd657cde4d9cc8038615e464614c7110';
 definition:=replace(definition,$prior$(p_payload->>'plannedHours')::numeric,
      nullif(p_payload->>'plannedStartDate','')::date,nullif(p_payload->>'plannedEndDate','')::date,
      coalesce(p_payload->>'justification',''))$prior$,$next$(p_payload->>'plannedHours')::numeric,coalesce(p_payload->>'justification',''))$next$);
 definition:=replace(definition,$prior$minimum_people,planned_hours,planned_start_date,planned_end_date,justification)$prior$,$next$minimum_people,planned_hours,justification)$next$);
 definition:=replace(definition,$prior$planned_hours=(p_payload->>'plannedHours')::numeric,
      planned_start_date=CASE WHEN p_payload ? 'plannedStartDate' THEN nullif(p_payload->>'plannedStartDate','')::date ELSE planned_start_date END,
      planned_end_date=CASE WHEN p_payload ? 'plannedEndDate' THEN nullif(p_payload->>'plannedEndDate','')::date ELSE planned_end_date END,
      justification=$prior$,$next$planned_hours=(p_payload->>'plannedHours')::numeric,justification=$next$);
 definition:=replace(definition,$prior$  IF p_payload ? 'plannedStartDate' OR p_payload ? 'plannedEndDate' THEN
   IF jsonb_typeof(p_payload->'plannedStartDate') IS DISTINCT FROM 'string'
      OR jsonb_typeof(p_payload->'plannedEndDate') IS DISTINCT FROM 'string' THEN
    RAISE EXCEPTION 'VALIDATION_ERROR';
   END IF;
   IF p_payload->>'plannedStartDate'<>'' OR p_payload->>'plannedEndDate'<>'' THEN
    IF p_payload->>'plannedStartDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       OR p_payload->>'plannedEndDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       OR NOT pg_input_is_valid(p_payload->>'plannedStartDate','date')
       OR NOT pg_input_is_valid(p_payload->>'plannedEndDate','date')
       OR (p_payload->>'plannedStartDate') COLLATE "C">(p_payload->>'plannedEndDate') COLLATE "C" THEN
     RAISE EXCEPTION 'VALIDATION_ERROR';
    END IF;
   END IF;
  END IF;
  SELECT * INTO skill FROM public.hr_skill_catalog$prior$,$next$  SELECT * INTO skill FROM public.hr_skill_catalog$next$);
 definition:=replace(definition,$prior$'plannedHours','justification','plannedStartDate','plannedEndDate'))$prior$,$next$'plannedHours','justification'))$next$);
 EXECUTE definition;
 IF (SELECT md5(btrim(replace(prosrc,E'\r\n',E'\n'), E'\n')) FROM pg_proc WHERE oid=target)<>'9b0a9f4818e1aa5fe1b70f928990c0e7' THEN
  RAISE EXCEPTION 'AVV_PERIOD_PATCH_DRIFT';
 END IF;
END
$patch_avv_command$;

NOTIFY pgrst,'reload schema';
COMMIT;
