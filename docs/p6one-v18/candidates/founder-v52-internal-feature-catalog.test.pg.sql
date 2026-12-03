-- Invoked by the V5.1 authority fixture with a valid synthetic Founder session.
INSERT INTO public.canonical_module_registry(module_key,active) VALUES ('quality',true);
INSERT INTO public.canonical_entitlement_registry(module_key,entitlement_key)
 VALUES ('quality','feature.quality_advanced'),('quality','feature.unavailable');
INSERT INTO p6one_commercial.feature_catalog VALUES
 ('quality.capa','feature.quality_advanced','AVAILABLE'),
 ('quality.pending','feature.unavailable','PLANNED');
\ir founder-v52-internal-feature-catalog.sql
DO $test$
DECLARE demo uuid:='d3600000-0000-4000-8003-000000000000';
        outside uuid:='d3600000-0000-4000-8004-000000000000';
BEGIN
 IF NOT p6one_commercial.feature_entitled(demo,'feature.quality_advanced')
    OR p6one_commercial.feature_entitled(demo,'feature.unavailable')
    OR p6one_commercial.feature_entitled(demo,'feature.unregistered')
    OR p6one_commercial.feature_entitled(outside,'feature.quality_advanced')
 THEN RAISE EXCEPTION 'Founder feature catalog scope'; END IF;
END
$test$;
SET fixture.uid = '20000000-0000-4000-8000-000000000002';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
DO $test$ BEGIN
 IF p6one_commercial.feature_entitled('d3600000-0000-4000-8002-000000000000','feature.quality_advanced')
 THEN RAISE EXCEPTION 'Ordinary role entitlement changed'; END IF;
END $test$;
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal = 'aal1';
DO $test$ BEGIN
 IF p6one_commercial.feature_entitled('d3600000-0000-4000-8003-000000000000','feature.quality_advanced')
 THEN RAISE EXCEPTION 'Founder AAL1 allowed'; END IF;
END $test$;
SET fixture.aal = 'aal2';
\ir founder-v52-internal-feature-catalog-rollback.sql
DO $test$ BEGIN
 IF md5(pg_get_functiondef('p6one_commercial.feature_entitled(uuid,text)'::regprocedure)) <> '37d067dd1b20819ac54a249451dabefb'
    OR p6one_commercial.feature_entitled('d3600000-0000-4000-8003-000000000000','feature.quality_advanced')
 THEN RAISE EXCEPTION 'Founder entitlement rollback mismatch'; END IF;
END $test$;
\echo FOUNDER_V52_INTERNAL_FEATURE_CATALOG_PASS
