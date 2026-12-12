BEGIN;
SET LOCAL lock_timeout='3s';

ALTER TABLE public.project_skill_requirements
  ADD COLUMN IF NOT EXISTS planned_start_date date,
  ADD COLUMN IF NOT EXISTS planned_end_date date;

DO $period_table$
BEGIN
 IF (SELECT count(*) FROM pg_attribute WHERE attrelid='public.project_skill_requirements'::regclass
     AND attname IN ('planned_start_date','planned_end_date') AND NOT attisdropped AND NOT attnotnull
     AND atttypid='date'::regtype AND NOT atthasdef)<>2 THEN
  RAISE EXCEPTION 'AVV_PERIOD_COLUMN_DRIFT';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.project_skill_requirements'::regclass
     AND conname='project_skill_requirements_avv_period_check') THEN
  ALTER TABLE public.project_skill_requirements ADD CONSTRAINT project_skill_requirements_avv_period_check
   CHECK ((planned_start_date IS NULL AND planned_end_date IS NULL)
    OR (source_opportunity_id IS NOT NULL AND planned_start_date IS NOT NULL
       AND planned_end_date IS NOT NULL AND planned_start_date<=planned_end_date));
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.project_skill_requirements'::regclass
     AND conname='project_skill_requirements_avv_period_check' AND contype='c' AND convalidated
     AND md5(pg_get_expr(conbin,conrelid))='2a335d3a2fd42fd1b6b927d5b44fbe2f') THEN
  RAISE EXCEPTION 'AVV_PERIOD_CONSTRAINT_DRIFT';
 END IF;
END
$period_table$;

DO $patch_avv_command$
DECLARE
 target regprocedure:= 'p6one_delivery.avv_command(uuid,text,uuid,uuid,jsonb,text)'::regprocedure;
 definition text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT definition FROM pg_proc WHERE oid=target
   AND prosecdef AND pg_get_userbyid(proowner)='postgres' AND proconfig=ARRAY['search_path=pg_catalog']
   AND pronargdefaults=0 AND md5(btrim(replace(prosrc,E'\r\n',E'\n'), E'\n'))='9b0a9f4818e1aa5fe1b70f928990c0e7';
 definition:=replace(definition,$prior$'plannedHours','justification'))$prior$,$next$'plannedHours','justification','plannedStartDate','plannedEndDate'))$next$);
 definition:=replace(definition,$prior$  SELECT * INTO skill FROM public.hr_skill_catalog$prior$,$next$  IF p_payload ? 'plannedStartDate' OR p_payload ? 'plannedEndDate' THEN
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
  SELECT * INTO skill FROM public.hr_skill_catalog$next$);
 definition:=replace(definition,$prior$planned_hours=(p_payload->>'plannedHours')::numeric,justification=$prior$,$next$planned_hours=(p_payload->>'plannedHours')::numeric,
      planned_start_date=CASE WHEN p_payload ? 'plannedStartDate' THEN nullif(p_payload->>'plannedStartDate','')::date ELSE planned_start_date END,
      planned_end_date=CASE WHEN p_payload ? 'plannedEndDate' THEN nullif(p_payload->>'plannedEndDate','')::date ELSE planned_end_date END,
      justification=$next$);
 definition:=replace(definition,$prior$minimum_people,planned_hours,justification)$prior$,$next$minimum_people,planned_hours,planned_start_date,planned_end_date,justification)$next$);
 definition:=replace(definition,$prior$(p_payload->>'plannedHours')::numeric,coalesce(p_payload->>'justification',''))$prior$,$next$(p_payload->>'plannedHours')::numeric,
      nullif(p_payload->>'plannedStartDate','')::date,nullif(p_payload->>'plannedEndDate','')::date,
      coalesce(p_payload->>'justification',''))$next$);
 EXECUTE definition;
 IF (SELECT md5(btrim(replace(prosrc,E'\r\n',E'\n'), E'\n')) FROM pg_proc WHERE oid=target)<>'bd657cde4d9cc8038615e464614c7110' THEN
  RAISE EXCEPTION 'AVV_PERIOD_PATCH_DRIFT';
 END IF;
END
$patch_avv_command$;

DO $patch_avv_detail$
DECLARE
 target regprocedure:= 'p6one_delivery.avv_detail(uuid,uuid)'::regprocedure;
 definition text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT definition FROM pg_proc WHERE oid=target
   AND prosecdef AND pg_get_userbyid(proowner)='postgres' AND proconfig=ARRAY['search_path=pg_catalog']
   AND pronargdefaults=0 AND md5(btrim(replace(prosrc,E'\r\n',E'\n'), E'\n'))='cf2f0c012046917bdca06dd03f98ce72';
 definition:=replace(definition,$prior$'canWrite',can_write,$prior$,$next$'canWrite',can_write,'needPeriodV1',true,$next$);
 definition:=replace(definition,$prior$'planned_hours',n.planned_hours,'justification'$prior$,$next$'planned_hours',n.planned_hours,'planned_start_date',n.planned_start_date,'planned_end_date',n.planned_end_date,'justification'$next$);
 EXECUTE definition;
 IF (SELECT md5(btrim(replace(prosrc,E'\r\n',E'\n'), E'\n')) FROM pg_proc WHERE oid=target)<>'22821891f0dfa3743f2611d786909688' THEN
  RAISE EXCEPTION 'AVV_PERIOD_PATCH_DRIFT';
 END IF;
END
$patch_avv_detail$;

NOTIFY pgrst,'reload schema';
COMMIT;
