-- Candidate for DEMO: enforce the existing subscription interval for tenant licences.
-- Founder internal authority and subscription administration are unchanged.
-- If ADM-07 is also planned, install it first. Roll back in reverse order.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $patch$
DECLARE
  v_decision regprocedure := to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)');
  v_feature regprocedure := to_regprocedure('p6one_commercial.feature_entitled(uuid,text)');
  v_decision_filter constant text := $filter$s.status IN ('trialing','active')$filter$;
  v_feature_filter constant text := $filter$s.status IN ('active','trialing')$filter$;
  v_window constant text :=
    ' AND s.starts_at <= statement_timestamp() AND (s.ends_at IS NULL OR s.ends_at > statement_timestamp())';
  v_decision_body text;
  v_feature_body text;
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_decision) NOT IN (
       '38f108efbd986149eabcd3a2166634bc', 'af4524c6ff8f7b2752eddc6c5d85fc81')
     OR v_decision IS NULL
     OR md5(pg_get_functiondef(v_feature)) IS DISTINCT FROM '0b87fc442c443ae11f4351c8e4b3348b'
     OR (SELECT count(*) FROM pg_attribute
         WHERE attrelid=to_regclass('public.platform_subscriptions')
           AND attname IN ('starts_at','ends_at') AND NOT attisdropped
           AND atttypid='timestamptz'::regtype) <> 2
  THEN RAISE EXCEPTION 'ADM18_SUBSCRIPTION_WINDOW_BASELINE_MISMATCH'; END IF;

  v_decision_body := pg_get_functiondef(v_decision);
  v_feature_body := pg_get_functiondef(v_feature);
  IF strpos(v_decision_body,v_decision_filter)=0 OR strpos(v_feature_body,v_feature_filter)=0
  THEN RAISE EXCEPTION 'ADM18_SUBSCRIPTION_WINDOW_PREDICATE_MISSING'; END IF;

  EXECUTE replace(v_decision_body,v_decision_filter,v_decision_filter||v_window);
  EXECUTE replace(v_feature_body,v_feature_filter,v_feature_filter||v_window);
END
$patch$;

COMMIT;