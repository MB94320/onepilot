CREATE TABLE p6one_admin.mfa_recovery_rate_limits (
 subject_id uuid NOT NULL, action_class text NOT NULL, window_started timestamptz NOT NULL,
 attempts integer NOT NULL CHECK(attempts>0), PRIMARY KEY(subject_id,action_class)
);
CREATE FUNCTION p6one_admin.mfa_recovery_attempt(p_actor uuid,p_action text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE v_now timestamptz:=p6one_admin.mfa_recovery_now(); v_class text; v_limit int; v_window interval; v_attempts int;
BEGIN
 v_class:=CASE
 WHEN p_action IN ('identity-start','identity-verify') THEN 'identity'
 WHEN p_action IN ('authorize-code','start') THEN 'recovery'
 WHEN p_action IN ('reauthenticate','verify-challenge','verify-factor') THEN 'proof'
 WHEN p_action IN ('enroll','reset-enrollment') THEN 'enrollment'
 WHEN p_action IN ('approve','review') THEN 'approval'
 WHEN p_action IN ('complete','reconcile','codes-generate','codes-revoke','cancel','resume','challenge') THEN 'mutation'
 WHEN p_action IN ('state','timeline','codes-status') THEN 'read' ELSE null END;
 IF p_actor IS NULL OR v_class IS NULL THEN RETURN false; END IF;
 v_limit:=CASE WHEN v_class='read' THEN 120 WHEN v_class='approval' THEN 20 ELSE 5 END;
 v_window:=CASE WHEN v_class='read' THEN interval '1 minute' ELSE interval '15 minutes' END;
 INSERT INTO p6one_admin.mfa_recovery_rate_limits AS r VALUES(p_actor,v_class,v_now,1)
 ON CONFLICT(subject_id,action_class) DO UPDATE SET
 attempts=CASE WHEN r.window_started+v_window<=v_now THEN 1 ELSE least(r.attempts+1,100000) END,
 window_started=CASE WHEN r.window_started+v_window<=v_now THEN v_now ELSE r.window_started END
 RETURNING attempts INTO v_attempts;
 IF v_attempts>v_limit THEN
  IF v_attempts=v_limit+1 THEN
   PERFORM p6one_admin.mfa_recovery_event(gen_random_uuid(),p_actor,p_actor,null,'ATTEMPT_DENIED',null,null,'RATE_LIMITED');
  END IF;
  RETURN false;
 END IF;
 RETURN true;
END $$;

-- Request is not approval. Every subsequent Founder transition is protected.
CREATE OR REPLACE FUNCTION p6one_admin.mfa_recovery_reject_founder_target()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.platform_superadmins WHERE user_id=NEW.subject_id) THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM p6one_admin.mfa_recovery_requests r WHERE r.id=NEW.request_id AND r.subject_id=NEW.subject_id
   AND r.state IN ('REQUESTED','CANCELLED','EXPIRED') AND r.approved_at IS NULL) THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM p6one_admin.mfa_recovery_requests r WHERE r.id=NEW.request_id AND r.subject_id=NEW.subject_id
  AND r.approved_at IS NOT NULL AND (r.authority_method='RECOVERY_CODE'
   OR (r.authority_method='PLATFORM_ASSISTED' AND r.approver_id<>r.subject_id AND r.identity_verified_at IS NOT NULL
    AND EXISTS(SELECT 1 FROM public.platform_superadmins p WHERE p.user_id=r.approver_id AND p.status='active'
      AND p.suspended_at IS NULL AND p.revoked_at IS NULL AND (p.starts_at IS NULL OR p.starts_at<=p6one_admin.mfa_recovery_now())
      AND (p.ends_at IS NULL OR p.ends_at>p6one_admin.mfa_recovery_now()))))) THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM p6one_admin.mfa_founder_bootstrap_authorizations b WHERE b.subject_id=NEW.subject_id
  AND b.request_id=NEW.request_id AND b.approved_at<=p6one_admin.mfa_recovery_now() AND b.expires_at>p6one_admin.mfa_recovery_now()) THEN RETURN NEW; END IF;
 RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='MFA_FOUNDER_AUTHORIZATION_REQUIRED';
END $$;

ALTER TABLE p6one_admin.mfa_recovery_notification_outbox
 ADD COLUMN attempts integer NOT NULL DEFAULT 0, ADD COLUMN lease_id uuid, ADD COLUMN lease_until timestamptz,
 ADD COLUMN available_at timestamptz NOT NULL DEFAULT p6one_admin.mfa_recovery_now();
CREATE INDEX mfa_notification_available ON p6one_admin.mfa_recovery_notification_outbox(available_at,created_at) WHERE delivery_state<>'SENT';
CREATE FUNCTION p6one_admin.mfa_recovery_notifications(p_action text,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE v_now timestamptz:=p6one_admin.mfa_recovery_now(); v_job record; v_jobs jsonb:='[]'; v_lease uuid; v_changed int;
BEGIN
 IF p_action='notification_claim' THEN
  FOR v_job IN SELECT o.id,o.audit_id,o.subject_id,o.event,u.email FROM p6one_admin.mfa_recovery_notification_outbox o
   JOIN auth.users u ON u.id=o.subject_id WHERE o.delivery_state<>'SENT' AND o.attempts<5 AND o.available_at<=v_now
    AND (o.lease_until IS NULL OR o.lease_until<=v_now) ORDER BY o.created_at,o.id LIMIT 20 FOR UPDATE OF o SKIP LOCKED
  LOOP
   v_lease:=gen_random_uuid();
   UPDATE p6one_admin.mfa_recovery_notification_outbox SET lease_id=v_lease,lease_until=v_now+interval '2 minutes',attempts=attempts+1 WHERE id=v_job.id;
   v_jobs:=v_jobs||jsonb_build_array(jsonb_build_object('id',v_job.id,'lease',v_lease,'event',v_job.event,
      'subjectId',v_job.subject_id,'recipient',v_job.email,'idempotencyKey',v_job.audit_id));
  END LOOP;
  RETURN jsonb_build_object('jobs',v_jobs);
 END IF;
 IF p_action IN ('notification_sent','notification_failed') THEN
  UPDATE p6one_admin.mfa_recovery_notification_outbox SET
   delivery_state=CASE WHEN p_action='notification_sent' THEN 'SENT' ELSE 'FAILED' END,
   delivered_at=CASE WHEN p_action='notification_sent' THEN v_now ELSE null END,
   available_at=v_now+least(interval '1 minute'*power(2,attempts),interval '1 hour'),lease_until=null,lease_id=null
   WHERE id=(p_input->>'id')::uuid AND lease_id=(p_input->>'lease')::uuid AND lease_until>v_now AND delivery_state<>'SENT';
  GET DIAGNOSTICS v_changed=ROW_COUNT;
  IF v_changed<>1 THEN RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_NOTIFICATION_LEASE_INVALID'; END IF;
  -- Delivery audit must not enqueue itself recursively.
  INSERT INTO p6one_admin.mfa_recovery_audit_events(request_id,subject_id,event,evidence_reference,reason_code)
   SELECT o.audit_id,o.subject_id,CASE WHEN p_action='notification_sent' THEN 'NOTIFICATION_DELIVERED' ELSE 'NOTIFICATION_FAILED' END,
    'notification-worker-v1',CASE WHEN p_action='notification_sent' THEN 'TRANSPORT_ACCEPTED' ELSE 'TRANSPORT_UNAVAILABLE' END
   FROM p6one_admin.mfa_recovery_notification_outbox o WHERE o.id=(p_input->>'id')::uuid;
  RETURN jsonb_build_object('ok',true);
 END IF;
 RAISE EXCEPTION 'RECOVERY_NOTIFICATION_ACTION_INVALID';
END $$;

-- Retention makes archive eligibility explicit; never weakens append-only audit.
CREATE FUNCTION p6one_admin.mfa_recovery_retention_inventory() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('retentionDays',d.audit_retention_days,'legalHold',d.legal_hold,
 'eligibleForArchive',CASE WHEN d.legal_hold THEN 0 ELSE (SELECT count(*) FROM p6one_admin.mfa_recovery_audit_events e
  WHERE e.occurred_at<p6one_admin.mfa_recovery_now()-make_interval(days=>d.audit_retention_days)) END,
 'deletionEnabled',false) FROM p6one_admin.mfa_recovery_deployment d WHERE singleton
$$;

CREATE FUNCTION public.p6one_mfa_recovery_control(p_action text,p_actor uuid,p_session uuid,p_input jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_result jsonb;
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' OR auth.uid() IS NOT NULL THEN
  RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_NOT_AUTHORIZED'; END IF;
 PERFORM p6one_admin.mfa_recovery_assert_deployment();
 IF p_action IN ('notification_claim','notification_sent','notification_failed') THEN RETURN p6one_admin.mfa_recovery_notifications(p_action,p_input); END IF;
 IF p_action='retention_inventory' THEN RETURN p6one_admin.mfa_recovery_retention_inventory(); END IF;
 IF p_action='route_attempt' THEN
  IF NOT EXISTS(SELECT 1 FROM auth.sessions WHERE id=p_session AND user_id=p_actor) THEN
   RAISE EXCEPTION USING ERRCODE='PT401',MESSAGE='RECOVERY_SESSION_REQUIRED'; END IF;
  RETURN jsonb_build_object('allowed',p6one_admin.mfa_recovery_attempt(p_actor,p_input->>'action'));
 END IF;
 IF p_action='denied_event' THEN
  IF NOT EXISTS(SELECT 1 FROM auth.sessions WHERE id=p_session AND user_id=p_actor) THEN
   RAISE EXCEPTION USING ERRCODE='PT401',MESSAGE='RECOVERY_SESSION_REQUIRED'; END IF;
  PERFORM p6one_admin.mfa_recovery_event(gen_random_uuid(),p_actor,p_actor,null,'ATTEMPT_DENIED',null,null,'PROOF_OR_AUTHORITY_REFUSED');
  RETURN jsonb_build_object('ok',true);
 END IF;
 BEGIN
  v_result:=p6one_admin.mfa_recovery_engine(p_action,p_actor,p_session,p_input);
 EXCEPTION WHEN SQLSTATE 'PT403' OR SQLSTATE 'PT404' THEN
  IF p_actor IS NOT NULL THEN PERFORM p6one_admin.mfa_recovery_event(gen_random_uuid(),p_actor,p_actor,null,'ATTEMPT_DENIED',null,null,'PROOF_OR_AUTHORITY_REFUSED'); END IF;
  RETURN jsonb_build_object('error','RECOVERY_NOT_AVAILABLE');
 END;
 RETURN v_result;
END $$;

-- Exact technical surface; never grant access to any business object.
REVOKE ALL ON FUNCTION public.p6one_mfa_recovery_control(text,uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.p6one_mfa_recovery_control(text,uuid,uuid,jsonb) TO service_role;
-- Only the newly installed MFA objects, not the rest of Admin's private schema.
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='p6one_admin' AND p.proname IN ('mfa_recovery_now','mfa_recovery_deployment_valid',
  'mfa_recovery_assert_deployment','mfa_recovery_deployment_evidence','mfa_recovery_reject_founder_target',
  'mfa_recovery_permissions_snapshot','mfa_recovery_event','mfa_recovery_engine','mfa_recovery_access_allowed',
  'mfa_recovery_attempt','mfa_recovery_notifications','mfa_recovery_retention_inventory') LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',r.signature);
 END LOOP;
END $$;
REVOKE ALL ON TABLE p6one_admin.mfa_recovery_quarantines,p6one_admin.mfa_recovery_audit_events,
 p6one_admin.mfa_recovery_requests,p6one_admin.mfa_recovery_codes,p6one_admin.mfa_founder_bootstrap_authorizations,
 p6one_admin.mfa_recovery_notification_outbox,p6one_admin.mfa_recovery_deployment,p6one_admin.mfa_recovery_rate_limits
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.p6one_mfa_recovery_guard() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.p6one_mfa_recovery_guard() TO anon,authenticated,service_role;
NOTIFY pgrst,'reload schema';
