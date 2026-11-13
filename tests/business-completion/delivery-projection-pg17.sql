BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub','5aa2ba65-467d-42c3-a1bf-bf36331d6afb','role','authenticated','aal','aal1')::text,true);
DO $test$
DECLARE model jsonb;row jsonb;
BEGIN
 model:=public.p6_business_read('a5700000-0000-4000-8000-000000000001','projects',0);
 SELECT value INTO row FROM jsonb_array_elements(model->'deliveries') WHERE value->>'id'='312b2863-fd21-4a59-a219-62a0da0a7de2';
 IF row->>'planned_date'<>'2027-03-12' OR row->>'replanned_date'<>'2027-02-26' OR row->'internalChecksComplete' IS DISTINCT FROM 'true'::jsonb OR row->>'status'<>'DRAFT' OR row->>'accepted_date' IS NOT NULL THEN RAISE EXCEPTION 'DELIVERY_PROJECTION_OR_HISTORY_CHANGED';END IF;
 BEGIN
  PERFORM public.p6_business_read('a5700000-0000-4000-8000-000000000002','projects',0);
  RAISE EXCEPTION 'CROSS_TENANT_READ_ALLOWED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
 END;
END $test$;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub','c49de496-b953-454e-bb4c-77bef464f2a2','role','authenticated','aal','aal1')::text,true);
DO $test$
BEGIN
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(public.p6_business_read('a5700000-0000-4000-8000-000000000001','projects',0)->'reviews')r WHERE r->>'id'='77368154-1503-4501-a52a-b99139b07f7d' AND (r->>'canApprove')::boolean) THEN RAISE EXCEPTION 'PRODUCER_CROSS_APPROVAL_ALLOWED';END IF;
END $test$;
RESET ROLE;
DO $test$
BEGIN
 IF has_function_privilege('anon','public.p6_business_read(uuid,text,integer)','EXECUTE') THEN RAISE EXCEPTION 'ANONYMOUS_READ_ALLOWED';END IF;
 IF NOT (SELECT prosecdef FROM pg_proc WHERE oid='p6one_delivery.read_model(uuid,text,integer)'::regprocedure) OR (SELECT prosecdef FROM pg_proc WHERE oid='public.p6_business_read(uuid,text,integer)'::regprocedure) THEN RAISE EXCEPTION 'SECURITY_MODE_CHANGED';END IF;
END $test$;
ROLLBACK;
