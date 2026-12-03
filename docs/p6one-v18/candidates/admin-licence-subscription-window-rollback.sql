-- Roll back before ADM-07 if the licence window was installed on top of it.
-- Restore only the two exact definitions. Subscription rows and audit are retained.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $restore$
DECLARE
  v_decision regprocedure := to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)');
  v_feature regprocedure := to_regprocedure('p6one_commercial.feature_entitled(uuid,text)');
  v_window constant text :=
    ' AND s.starts_at <= statement_timestamp() AND (s.ends_at IS NULL OR s.ends_at > statement_timestamp())';
  v_decision_body text := pg_get_functiondef(v_decision);
  v_feature_body text := pg_get_functiondef(v_feature);
BEGIN
  IF v_decision IS NULL OR v_feature IS NULL
     OR strpos(v_decision_body,v_window)=0 OR strpos(v_feature_body,v_window)=0
     OR (SELECT md5(replace(prosrc,v_window,'')) FROM pg_proc WHERE oid=v_decision) NOT IN (
       '38f108efbd986149eabcd3a2166634bc', 'af4524c6ff8f7b2752eddc6c5d85fc81')
     OR md5(replace(v_feature_body,v_window,'')) IS DISTINCT FROM '0b87fc442c443ae11f4351c8e4b3348b'
  THEN RAISE EXCEPTION 'ADM18_SUBSCRIPTION_WINDOW_ROLLBACK_MISMATCH'; END IF;

  EXECUTE replace(v_decision_body,v_window,'');
  EXECUTE replace(v_feature_body,v_window,'');
END
$restore$;

COMMIT;