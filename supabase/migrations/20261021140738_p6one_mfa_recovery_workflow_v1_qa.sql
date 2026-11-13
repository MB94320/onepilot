-- QA workflow installation only. No role/grant/RLS/Auth-table mutation.
DO $$ BEGIN
 IF current_database()<>'p6one_business_completion_20261012a' OR current_user<>'postgres'
 OR to_regclass('p6one_admin.mfa_recovery_requests') IS NOT NULL THEN
  RAISE EXCEPTION 'MFA_WORKFLOW_QA_INSTALL_CONTEXT_REQUIRED'; END IF;
END $$;

CREATE TABLE p6one_admin.mfa_recovery_requests (
 id uuid PRIMARY KEY, subject_id uuid NOT NULL REFERENCES auth.users(id), tenant_id uuid,
 state text NOT NULL CHECK(state IN ('REQUESTED','WAITING_SECURITY_DELAY','AUTHORIZED','CHALLENGE_ISSUED',
  'REVOKING','REENROLLMENT_REQUIRED','NEW_FACTOR_PENDING','NEW_FACTOR_VERIFIED','COMPLETED','CANCELLED','EXPIRED','FAILED')),
 reason text NOT NULL CHECK(reason IN ('LOST_AUTHENTICATOR','PHONE_CHANGED','FACTOR_INACCESSIBLE')),
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL,
 security_ready_at timestamptz NOT NULL, approved_at timestamptz, approver_id uuid,
 authority_method text CHECK(authority_method IN ('RECOVERY_CODE','PLATFORM_ASSISTED','QA_FIXTURE_OPERATOR','FOUNDER_BOOTSTRAP')),
 identity_verified_at timestamptz, identity_session_id uuid,
 challenge_hash text CHECK(challenge_hash IS NULL OR challenge_hash ~ '^[a-f0-9]{64}$'),
 challenge_issued_at timestamptz, challenge_expires_at timestamptz, consumed_at timestamptz,
 challenge_issues integer NOT NULL DEFAULT 0, denied_attempts integer NOT NULL DEFAULT 0,
 old_factor_ids uuid[] NOT NULL CHECK(cardinality(old_factor_ids)>0), new_factor_id uuid,
 enrollment_started_at timestamptz, sessions_revoked_at timestamptz, completed_at timestamptz,
 permissions_snapshot text NOT NULL, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(challenge_expires_at IS NULL OR (challenge_issued_at IS NOT NULL
  AND challenge_expires_at>challenge_issued_at AND challenge_expires_at<=challenge_issued_at+interval '10 minutes')),
 CHECK(completed_at IS NULL OR (state='COMPLETED' AND new_factor_id IS NOT NULL AND sessions_revoked_at IS NOT NULL))
);
CREATE UNIQUE INDEX mfa_recovery_one_active_subject ON p6one_admin.mfa_recovery_requests(subject_id)
 WHERE state NOT IN ('COMPLETED','CANCELLED','EXPIRED','FAILED');
CREATE INDEX mfa_recovery_subject_time ON p6one_admin.mfa_recovery_requests(subject_id,requested_at DESC);

CREATE TABLE p6one_admin.mfa_recovery_codes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_id uuid NOT NULL REFERENCES auth.users(id),
 generation_id uuid NOT NULL, digest text NOT NULL UNIQUE CHECK(digest ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), consumed_at timestamptz, revoked_at timestamptz,
 request_id uuid REFERENCES p6one_admin.mfa_recovery_requests(id)
);
CREATE TABLE p6one_admin.mfa_founder_bootstrap_authorizations (
 request_id uuid PRIMARY KEY, subject_id uuid NOT NULL REFERENCES auth.users(id),
 approved_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
 approval_reference text NOT NULL CHECK(length(btrim(approval_reference)) BETWEEN 16 AND 200),
 operator_reference text NOT NULL CHECK(length(btrim(operator_reference)) BETWEEN 3 AND 100),
 CHECK(expires_at>approved_at AND expires_at<=approved_at+interval '1 hour')
);
-- Empty by design. Only a separately authorized platform operator may populate
-- a Founder authorization. No browser/API action creates these records.

ALTER TABLE p6one_admin.mfa_recovery_audit_events
 ADD COLUMN actor_id uuid, ADD COLUMN tenant_id uuid,
 ADD COLUMN from_state text, ADD COLUMN to_state text, ADD COLUMN reason_code text;
ALTER TABLE p6one_admin.mfa_recovery_audit_events DROP CONSTRAINT mfa_recovery_audit_events_event_check;
ALTER TABLE p6one_admin.mfa_recovery_audit_events ADD CONSTRAINT mfa_recovery_audit_events_event_check CHECK(event IN (
 'QUARANTINE_ENFORCED','REVOCATION_INTENT','FACTOR_REVOCATION_CONFIRMED','RECONCILIATION_REQUIRED',
 'REENROLLMENT_VERIFIED','RECOVERY_COMPLETED','RECOVERY_CANCELLED','CHALLENGE_EXPIRED','CHALLENGE_CONSUMED',
 'RECOVERY_REQUESTED','RECOVERY_APPROVED','IDENTITY_VERIFIED','CHALLENGE_ISSUED','ATTEMPT_DENIED',
  'NEW_FACTOR_PENDING','SESSIONS_REVOKED','CODES_GENERATED','CODES_REVOKED','CODE_CONSUMED','RECOVERY_EXPIRED',
  'RECOVERY_RESUMED','ENROLLMENT_RESET','NOTIFICATION_DELIVERED','NOTIFICATION_FAILED'));
CREATE TABLE p6one_admin.mfa_recovery_notification_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), audit_id uuid NOT NULL UNIQUE REFERENCES p6one_admin.mfa_recovery_audit_events(id),
 subject_id uuid NOT NULL, event text NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 delivery_state text NOT NULL DEFAULT 'PENDING' CHECK(delivery_state IN ('PENDING','SENT','FAILED')),
 delivered_at timestamptz
);

CREATE FUNCTION p6one_admin.mfa_recovery_permissions_snapshot(p_subject uuid)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT md5(jsonb_build_array(
  (SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY organization_id),'[]') FROM public.organization_members m WHERE m.user_id=p_subject),
  (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY user_id),'[]') FROM public.platform_superadmins p WHERE p.user_id=p_subject),
  (SELECT jsonb_build_array(u.role,u.raw_app_meta_data) FROM auth.users u WHERE u.id=p_subject),
  (SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY to_jsonb(g)::text),'[]') FROM public.canonical_access_grants g),
  (SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY to_jsonb(g)::text),'[]') FROM public.platform_access_grants g),
  (SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY to_jsonb(g)::text),'[]') FROM public.project_access_grants g),
  (SELECT coalesce(jsonb_agg(jsonb_build_array(oid,relacl,relrowsecurity,relforcerowsecurity) ORDER BY oid),'[]') FROM pg_class WHERE relnamespace='public'::regnamespace),
  (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY oid),'[]') FROM pg_policy p),
  (SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY oid),'[]') FROM pg_roles r),
  (SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY roleid,member,grantor),'[]') FROM pg_auth_members m)
 )::text)
$$;

CREATE FUNCTION p6one_admin.mfa_recovery_event(p_request uuid,p_subject uuid,p_actor uuid,p_tenant uuid,
 p_event text,p_before text,p_after text,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE v_id uuid;
BEGIN
 INSERT INTO p6one_admin.mfa_recovery_audit_events(request_id,subject_id,event,evidence_reference,actor_id,tenant_id,from_state,to_state,reason_code)
 VALUES(p_request,p_subject,p_event,'mfa-workflow-v1',p_actor,p_tenant,p_before,p_after,p_reason) RETURNING id INTO v_id;
 INSERT INTO p6one_admin.mfa_recovery_notification_outbox(audit_id,subject_id,event) VALUES(v_id,p_subject,p_event);
END $$;

CREATE OR REPLACE FUNCTION p6one_admin.mfa_recovery_reject_founder_target()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.platform_superadmins WHERE user_id=NEW.subject_id)
 AND NOT EXISTS(SELECT 1 FROM p6one_admin.mfa_founder_bootstrap_authorizations b
  WHERE b.subject_id=NEW.subject_id AND b.request_id=NEW.request_id
  AND b.approved_at<=clock_timestamp() AND b.expires_at>clock_timestamp())
 AND NOT EXISTS(SELECT 1 FROM p6one_admin.mfa_recovery_requests r WHERE r.id=NEW.request_id
  AND r.subject_id=NEW.subject_id AND r.authority_method='RECOVERY_CODE' AND r.approved_at IS NOT NULL) THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='MFA_FOUNDER_AUTHORIZATION_REQUIRED';
 END IF;
 RETURN NEW;
END $$;

-- Existing public-schema default ACL gives postgres/service_role EXECUTE only.
-- No GRANT/REVOKE issued. All application actors are resolved by the server from
-- real Auth getUser + session, never accepted as browser-supplied identities.
CREATE FUNCTION public.p6one_mfa_recovery_control(p_action text,p_actor uuid,p_session uuid,p_input jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
 v_now timestamptz:=clock_timestamp(); v_request p6one_admin.mfa_recovery_requests%ROWTYPE;
 v_id uuid; v_subject uuid; v_tenant uuid; v_factor uuid; v_old uuid[]; v_state text;
 v_hash text; v_approved boolean:=false; v_platform boolean:=false; v_fresh boolean:=false;
 v_delay interval:=interval '24 hours'; v_code uuid; v_values jsonb; v_claims jsonb;
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' OR auth.uid() IS NOT NULL THEN
  RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_NOT_AUTHORIZED'; END IF;
 IF current_database()='p6one_business_completion_20261012a' THEN v_delay:=interval '5 minutes'; END IF;
 IF p_action='deployment' THEN RETURN jsonb_build_object('database',current_database(),'delay_seconds',extract(epoch FROM v_delay)); END IF;
 IF p_action NOT IN ('operator_approve_fixture','revocation_confirmed','provider_failure') THEN
  IF p_actor IS NULL OR p_session IS NULL OR NOT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_actor) THEN
   RAISE EXCEPTION USING ERRCODE='PT401',MESSAGE='RECOVERY_SESSION_REQUIRED'; END IF;
  SELECT EXISTS(SELECT 1 FROM public.platform_superadmins p WHERE p.user_id=p_actor AND p.status='active'
   AND p.suspended_at IS NULL AND p.revoked_at IS NULL AND (p.starts_at IS NULL OR p.starts_at<=v_now)
   AND (p.ends_at IS NULL OR p.ends_at>v_now)) INTO v_platform;
  SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_actor AND s.aal::text='aal2')
   AND coalesce((p_input->>'mfa_verified_at')::timestamptz>v_now-interval '5 minutes',false)
   AND coalesce((p_input->>'mfa_verified_at')::timestamptz<=v_now,false) INTO v_fresh;
 END IF;
 IF p_action='gate' THEN
  PERFORM pg_advisory_xact_lock_shared(hashtextextended('p6one-mfa:'||p_actor::text,0));
  RETURN jsonb_build_object('blocked',NOT p6one_admin.mfa_recovery_access_allowed(p_actor,p_session));
 END IF;
 IF p_action='codes_status' THEN
  RETURN jsonb_build_object('remaining',(SELECT count(*) FROM p6one_admin.mfa_recovery_codes WHERE subject_id=p_actor AND consumed_at IS NULL AND revoked_at IS NULL));
 END IF;
 IF p_action IN ('codes_generate','codes_revoke') THEN
  IF NOT v_fresh OR EXISTS(SELECT 1 FROM p6one_admin.mfa_recovery_quarantines WHERE subject_id=p_actor AND state<>'MFA_RECOVERY_COMPLETED') THEN
   RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_STRONG_REAUTHENTICATION_REQUIRED'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('p6one-mfa:'||p_actor::text,0));
  UPDATE p6one_admin.mfa_recovery_codes SET revoked_at=v_now WHERE subject_id=p_actor AND revoked_at IS NULL AND consumed_at IS NULL;
  v_id:=gen_random_uuid();
  IF p_action='codes_generate' THEN
   IF jsonb_array_length(p_input->'digests')<>8 THEN RAISE EXCEPTION 'RECOVERY_INVALID_CODE_SET'; END IF;
   INSERT INTO p6one_admin.mfa_recovery_codes(subject_id,generation_id,digest)
    SELECT p_actor,v_id,value FROM jsonb_array_elements_text(p_input->'digests');
  END IF;
  PERFORM p6one_admin.mfa_recovery_event(v_id,p_actor,p_actor,NULL,
   CASE WHEN p_action='codes_generate' THEN 'CODES_GENERATED' ELSE 'CODES_REVOKED' END,NULL,NULL,'ACCOUNT_SECURITY');
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF p_action='review' THEN
  IF NOT v_platform OR NOT v_fresh THEN RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_NOT_AUTHORIZED'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'state',r.state,'requestedAt',r.requested_at,'reason',r.reason,'tenantId',r.tenant_id,'identityVerified',r.identity_verified_at IS NOT NULL) ORDER BY r.requested_at),'[]')
   INTO v_values FROM p6one_admin.mfa_recovery_requests r WHERE r.subject_id<>p_actor AND r.state='REQUESTED';
  RETURN jsonb_build_object('requests',v_values);
 END IF;
 IF p_action='start' THEN
  v_subject:=p_actor; v_tenant:=nullif(p_input->>'tenant_id','')::uuid;
  PERFORM pg_advisory_xact_lock(hashtextextended('p6one-mfa:'||v_subject::text,0));
  IF v_tenant IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.organization_members WHERE user_id=p_actor AND organization_id=v_tenant
   AND status='active' AND suspended_at IS NULL AND revoked_at IS NULL) THEN
   RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_NOT_AUTHORIZED'; END IF;
  SELECT * INTO v_request FROM p6one_admin.mfa_recovery_requests WHERE subject_id=p_actor
   AND state NOT IN ('COMPLETED','CANCELLED','EXPIRED','FAILED') FOR UPDATE;
  IF FOUND THEN RETURN jsonb_build_object('id',v_request.id,'state',v_request.state,'alreadyOpen',true); END IF;
  IF EXISTS(SELECT 1 FROM p6one_admin.mfa_recovery_quarantines WHERE subject_id=p_actor AND state<>'MFA_RECOVERY_COMPLETED') THEN
   RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_OPERATOR_REVIEW_REQUIRED'; END IF;
  IF (SELECT count(*) FROM p6one_admin.mfa_recovery_requests WHERE subject_id=p_actor AND requested_at>v_now-interval '30 minutes')>=3 THEN
   RAISE EXCEPTION USING ERRCODE='PT429',MESSAGE='RECOVERY_TRY_LATER'; END IF;
  SELECT array_agg(id ORDER BY created_at,id) INTO v_old FROM auth.mfa_factors WHERE user_id=p_actor AND status::text='verified' AND factor_type::text='totp';
  IF cardinality(v_old) IS NULL THEN RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_NO_ACTIVE_FACTOR'; END IF;
  SELECT b.request_id INTO v_id FROM p6one_admin.mfa_founder_bootstrap_authorizations b WHERE b.subject_id=p_actor AND b.approved_at<=v_now AND b.expires_at>v_now;
  v_approved:=v_id IS NOT NULL;
  IF p_input ? 'digest' THEN
   SELECT id INTO v_code FROM p6one_admin.mfa_recovery_codes WHERE subject_id=p_actor AND digest=p_input->>'digest'
    AND consumed_at IS NULL AND revoked_at IS NULL AND created_at<v_now FOR UPDATE;
   IF v_code IS NULL THEN RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_PROOF_REFUSED'; END IF;
  END IF;
  IF v_id IS NULL THEN v_id:=gen_random_uuid(); END IF;
  IF EXISTS(SELECT 1 FROM public.platform_superadmins WHERE user_id=p_actor) AND v_code IS NULL AND NOT EXISTS(
   SELECT 1 FROM p6one_admin.mfa_founder_bootstrap_authorizations WHERE request_id=v_id AND subject_id=p_actor AND expires_at>v_now) THEN
   RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_PLATFORM_BOOTSTRAP_REQUIRED'; END IF;
  INSERT INTO p6one_admin.mfa_recovery_requests(id,subject_id,tenant_id,state,reason,expires_at,security_ready_at,old_factor_ids,permissions_snapshot)
   VALUES(v_id,p_actor,v_tenant,'REQUESTED',p_input->>'reason',v_now+v_delay+interval '1 hour',v_now+v_delay,v_old,p6one_admin.mfa_recovery_permissions_snapshot(p_actor)) RETURNING * INTO v_request;
  IF v_approved OR v_code IS NOT NULL THEN
   v_request.authority_method:=CASE WHEN v_code IS NOT NULL THEN 'RECOVERY_CODE' ELSE 'FOUNDER_BOOTSTRAP' END;
   UPDATE p6one_admin.mfa_recovery_requests SET state='WAITING_SECURITY_DELAY',approved_at=v_now,
    authority_method=v_request.authority_method WHERE id=v_id RETURNING * INTO v_request;
   IF v_code IS NOT NULL THEN
    UPDATE p6one_admin.mfa_recovery_codes SET consumed_at=v_now,request_id=v_id WHERE id=v_code;
   END IF;
   PERFORM p6one_admin.mfa_recovery_event(v_id,p_actor,NULL,v_tenant,'RECOVERY_APPROVED','REQUESTED','WAITING_SECURITY_DELAY',v_request.authority_method);
  END IF;
  INSERT INTO p6one_admin.mfa_recovery_quarantines(subject_id,request_id,context_tenant_id,state,revoked_factor_id)
   VALUES(p_actor,v_id,v_tenant,'MFA_RECOVERY_QUARANTINE',v_old[1])
   ON CONFLICT(subject_id) DO UPDATE SET request_id=EXCLUDED.request_id,context_tenant_id=EXCLUDED.context_tenant_id,
    state=EXCLUDED.state,revoked_factor_id=EXCLUDED.revoked_factor_id,quarantined_at=v_now,replacement_factor_id=NULL,completed_session_id=NULL,completed_at=NULL,permissions_verification_reference=NULL;
  PERFORM p6one_admin.mfa_recovery_event(v_id,p_actor,p_actor,v_tenant,'RECOVERY_REQUESTED',NULL,'REQUESTED',v_request.reason);
  PERFORM p6one_admin.mfa_recovery_event(v_id,p_actor,p_actor,v_tenant,'QUARANTINE_ENFORCED',NULL,'REQUESTED',v_request.reason);
 ELSIF p_action='state' AND nullif(p_input->>'id','') IS NULL THEN
  SELECT * INTO v_request FROM p6one_admin.mfa_recovery_requests WHERE subject_id=p_actor ORDER BY requested_at DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('state','NONE'); END IF;
 ELSE
  SELECT subject_id INTO v_subject FROM p6one_admin.mfa_recovery_requests WHERE id=(p_input->>'id')::uuid;
  IF v_subject IS NULL THEN RAISE EXCEPTION USING ERRCODE='PT404',MESSAGE='RECOVERY_NOT_AVAILABLE'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('p6one-mfa:'||v_subject::text,0));
  SELECT * INTO v_request FROM p6one_admin.mfa_recovery_requests WHERE id=(p_input->>'id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='PT404',MESSAGE='RECOVERY_NOT_AVAILABLE'; END IF;
  IF p_action NOT IN ('approve','operator_approve_fixture') AND v_request.subject_id IS DISTINCT FROM p_actor THEN
   RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_NOT_AUTHORIZED'; END IF;
  IF p_input ? 'tenant_id' AND nullif(p_input->>'tenant_id','')::uuid IS DISTINCT FROM v_request.tenant_id THEN
   RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_NOT_AUTHORIZED'; END IF;
 END IF;
 IF v_request.expires_at<=v_now AND v_request.state IN ('REQUESTED','WAITING_SECURITY_DELAY','AUTHORIZED','CHALLENGE_ISSUED') THEN
  UPDATE p6one_admin.mfa_recovery_requests SET state='EXPIRED',updated_at=v_now WHERE id=v_request.id;
  UPDATE p6one_admin.mfa_recovery_quarantines SET state='MFA_RECOVERY_EXPIRED' WHERE request_id=v_request.id;
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,v_request.subject_id,p_actor,v_request.tenant_id,'RECOVERY_EXPIRED',v_request.state,'EXPIRED','TIMEOUT');
  RETURN jsonb_build_object('id',v_request.id,'state','EXPIRED');
 END IF;
 v_state:=v_request.state;
 IF p_action='timeline' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('event',e.event,'at',e.occurred_at,'from',e.from_state,'to',e.to_state) ORDER BY e.occurred_at),'[]')
   INTO v_values FROM p6one_admin.mfa_recovery_audit_events e WHERE e.request_id=v_request.id;
  RETURN jsonb_build_object('events',v_values,'notificationDelivery','OUTBOX');
 END IF;
 IF p_action IN ('approve','operator_approve_fixture','authorize_code') THEN
  IF v_state<>'REQUESTED' THEN RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_STATE_CHANGED'; END IF;
  IF p_action='approve' THEN
   IF NOT v_platform OR NOT v_fresh OR p_actor=v_request.subject_id OR v_request.identity_verified_at IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_INDEPENDENT_VERIFICATION_REQUIRED'; END IF;
   v_request.authority_method:='PLATFORM_ASSISTED';
  ELSIF p_action='authorize_code' THEN
   IF v_request.denied_attempts>=5 THEN RAISE EXCEPTION USING ERRCODE='PT429',MESSAGE='RECOVERY_TRY_LATER'; END IF;
   SELECT id INTO v_code FROM p6one_admin.mfa_recovery_codes WHERE subject_id=p_actor AND digest=p_input->>'digest'
    AND consumed_at IS NULL AND revoked_at IS NULL AND created_at<v_request.requested_at FOR UPDATE;
   IF v_code IS NULL THEN
    UPDATE p6one_admin.mfa_recovery_requests SET denied_attempts=denied_attempts+1 WHERE id=v_request.id;
    PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'ATTEMPT_DENIED',v_state,v_state,'INVALID_RECOVERY_CODE');
    RETURN jsonb_build_object('error','RECOVERY_PROOF_REFUSED');
   END IF;
   UPDATE p6one_admin.mfa_recovery_codes SET consumed_at=v_now,request_id=v_request.id WHERE id=v_code;
   v_request.authority_method:='RECOVERY_CODE';
  ELSE
   IF current_database()<>'p6one_business_completion_20261012a' OR p_actor IS NOT NULL OR p_session IS NOT NULL
    OR EXISTS(SELECT 1 FROM public.platform_superadmins WHERE user_id=v_request.subject_id)
    OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=v_request.subject_id AND raw_app_meta_data->>'p6one_mfa_fixture'='true')
    OR coalesce(p_input->>'approval_reference','') !~ '^QA-FIXTURE-[A-Z0-9-]{8,100}$' THEN
     RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_FIXTURE_OPERATOR_REQUIRED'; END IF;
   v_request.authority_method:='QA_FIXTURE_OPERATOR';
  END IF;
  v_state:='WAITING_SECURITY_DELAY';
  UPDATE p6one_admin.mfa_recovery_requests SET state=v_state,approved_at=v_now,approver_id=p_actor,authority_method=v_request.authority_method,updated_at=v_now WHERE id=v_request.id;
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,v_request.subject_id,p_actor,v_request.tenant_id,'RECOVERY_APPROVED',v_request.state,v_state,v_request.authority_method);
 ELSIF p_action='identity_verified' THEN
  -- Server passes only a session returned by official email OTP verification.
  IF v_state<>'REQUESTED' OR NOT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=(p_input->>'identity_session')::uuid
    AND s.user_id=p_actor AND s.created_at>=v_request.requested_at) OR p_input->>'identity_method'<>'EMAIL_OTP' THEN
   RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_IDENTITY_NOT_VERIFIED'; END IF;
  UPDATE p6one_admin.mfa_recovery_requests SET identity_verified_at=v_now,identity_session_id=(p_input->>'identity_session')::uuid WHERE id=v_request.id;
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'IDENTITY_VERIFIED',v_state,v_state,'EMAIL_OTP');
 ELSIF p_action='issue_challenge' THEN
  IF v_state NOT IN ('WAITING_SECURITY_DELAY','AUTHORIZED','CHALLENGE_ISSUED') OR v_request.approved_at IS NULL
   OR v_request.security_ready_at>v_now OR v_request.consumed_at IS NOT NULL OR v_request.challenge_issues>=5
   OR coalesce(p_input->>'digest','') !~ '^[a-f0-9]{64}$' THEN
   RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_NOT_READY'; END IF;
  v_state:='CHALLENGE_ISSUED';
  UPDATE p6one_admin.mfa_recovery_requests SET state=v_state,challenge_hash=p_input->>'digest',challenge_issued_at=v_now,
   challenge_expires_at=least(v_now+interval '10 minutes',expires_at),challenge_issues=challenge_issues+1 WHERE id=v_request.id;
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'CHALLENGE_ISSUED',v_request.state,v_state,'SINGLE_USE');
 ELSIF p_action='claim_revocation' THEN
  IF v_state<>'CHALLENGE_ISSUED' OR v_request.denied_attempts>=5 OR v_request.consumed_at IS NOT NULL
   OR v_request.challenge_expires_at<=v_now OR v_request.security_ready_at>v_now
   OR v_request.challenge_hash IS DISTINCT FROM p_input->>'digest' THEN
   UPDATE p6one_admin.mfa_recovery_requests SET denied_attempts=denied_attempts+1 WHERE id=v_request.id;
   PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'ATTEMPT_DENIED',v_state,v_state,'CHALLENGE_REFUSED');
   RETURN jsonb_build_object('error','RECOVERY_CHALLENGE_REFUSED');
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('p6one-mfa:'||p_actor::text,0));
  IF v_request.permissions_snapshot IS DISTINCT FROM p6one_admin.mfa_recovery_permissions_snapshot(p_actor) THEN
   RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_AUTHORIZATION_CHANGED'; END IF;
  v_state:='REVOKING';
  UPDATE p6one_admin.mfa_recovery_requests SET state=v_state,consumed_at=v_now WHERE id=v_request.id;
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'CHALLENGE_CONSUMED',v_request.state,v_state,'SINGLE_USE');
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'REVOCATION_INTENT',v_request.state,v_state,'OFFICIAL_AUTH_API');
  RETURN jsonb_build_object('id',v_request.id,'state',v_state,'subjectId',v_request.subject_id,'oldFactors',v_request.old_factor_ids);
 ELSIF p_action='revocation_confirmed' THEN
  IF v_state NOT IN ('REVOKING','FAILED') OR v_request.consumed_at IS NULL
   OR EXISTS(SELECT 1 FROM auth.mfa_factors WHERE user_id=p_actor AND id=ANY(v_request.old_factor_ids))
   OR EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=p_actor AND created_at<=v_request.consumed_at) THEN
   RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_REVOCATION_NOT_VERIFIED'; END IF;
  v_state:='REENROLLMENT_REQUIRED';
  UPDATE p6one_admin.mfa_recovery_requests SET state=v_state,sessions_revoked_at=v_now WHERE id=v_request.id;
  UPDATE p6one_admin.mfa_recovery_quarantines SET state='MFA_REENROLLMENT_REQUIRED' WHERE request_id=v_request.id;
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'FACTOR_REVOCATION_CONFIRMED',v_request.state,v_state,'OFFICIAL_AUTH_API');
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'SESSIONS_REVOKED',v_state,v_state,'GLOBAL_SIGNOUT_VERIFIED');
 ELSIF p_action='reconciliation_context' THEN
  IF v_state NOT IN ('REVOKING','FAILED') OR v_request.consumed_at IS NULL THEN
   RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_NOT_READY'; END IF;
  RETURN jsonb_build_object('oldFactors',v_request.old_factor_ids,'subjectId',p_actor);
 ELSIF p_action='resume' THEN
  IF v_state NOT IN ('CANCELLED','EXPIRED') OR v_request.consumed_at IS NOT NULL OR
   EXISTS(SELECT 1 FROM unnest(v_request.old_factor_ids) f(id) WHERE NOT EXISTS(SELECT 1 FROM auth.mfa_factors a WHERE a.id=f.id AND a.user_id=p_actor AND a.status::text='verified')) THEN
   RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_OPERATOR_REVIEW_REQUIRED'; END IF;
  IF EXISTS(SELECT 1 FROM public.platform_superadmins WHERE user_id=p_actor) THEN
   RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_PLATFORM_BOOTSTRAP_REQUIRED'; END IF;
  v_state:='REQUESTED';
  UPDATE p6one_admin.mfa_recovery_requests SET state=v_state,requested_at=v_now,expires_at=v_now+v_delay+interval '1 hour',
   security_ready_at=v_now+v_delay,approved_at=NULL,approver_id=NULL,authority_method=NULL,identity_verified_at=NULL,
   identity_session_id=NULL,challenge_hash=NULL,challenge_issued_at=NULL,challenge_expires_at=NULL,challenge_issues=0,updated_at=v_now
   WHERE id=v_request.id;
  UPDATE p6one_admin.mfa_recovery_quarantines SET state='MFA_RECOVERY_QUARANTINE' WHERE request_id=v_request.id;
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'RECOVERY_RESUMED',v_request.state,v_state,'NEW_APPROVAL_REQUIRED');
 ELSIF p_action='enrollment_intent' THEN
  IF v_state NOT IN ('REENROLLMENT_REQUIRED','NEW_FACTOR_PENDING') THEN RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_NOT_READY'; END IF;
  IF v_request.new_factor_id IS NOT NULL THEN RETURN jsonb_build_object('id',v_request.id,'state',v_state,'existingFactor',v_request.new_factor_id); END IF;
  IF v_request.enrollment_started_at>v_now-interval '1 minute' THEN RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_OPERATION_IN_PROGRESS'; END IF;
  UPDATE p6one_admin.mfa_recovery_requests SET enrollment_started_at=v_now WHERE id=v_request.id;
 ELSIF p_action='enrollment_registered' THEN
  v_factor:=(p_input->>'factor_id')::uuid;
  IF v_state<>'REENROLLMENT_REQUIRED' OR v_request.enrollment_started_at IS NULL OR NOT EXISTS(
   SELECT 1 FROM auth.mfa_factors WHERE id=v_factor AND user_id=p_actor AND status::text='unverified' AND created_at>=v_request.requested_at)
   OR v_factor=ANY(v_request.old_factor_ids) THEN RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_ENROLLMENT_NOT_VERIFIED'; END IF;
  v_state:='NEW_FACTOR_PENDING';
  UPDATE p6one_admin.mfa_recovery_requests SET new_factor_id=v_factor,state=v_state WHERE id=v_request.id;
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'NEW_FACTOR_PENDING',v_request.state,v_state,'OFFICIAL_AUTH_API');
 ELSIF p_action='verification_context' THEN
  IF v_state<>'NEW_FACTOR_PENDING' OR v_request.new_factor_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_NOT_READY'; END IF;
  RETURN jsonb_build_object('factorId',v_request.new_factor_id);
 ELSIF p_action='reset_enrollment_context' THEN
  IF v_state<>'NEW_FACTOR_PENDING' OR NOT EXISTS(SELECT 1 FROM auth.mfa_factors WHERE id=v_request.new_factor_id
   AND user_id=p_actor AND status::text='unverified') THEN RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_NOT_READY'; END IF;
  RETURN jsonb_build_object('factorId',v_request.new_factor_id);
 ELSIF p_action='reset_enrollment_confirmed' THEN
  IF v_state<>'NEW_FACTOR_PENDING' OR EXISTS(SELECT 1 FROM auth.mfa_factors WHERE id=v_request.new_factor_id AND user_id=p_actor) THEN
   RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_ENROLLMENT_NOT_VERIFIED'; END IF;
  v_state:='REENROLLMENT_REQUIRED';
  UPDATE p6one_admin.mfa_recovery_requests SET state=v_state,new_factor_id=NULL,enrollment_started_at=NULL WHERE id=v_request.id;
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'ENROLLMENT_RESET',v_request.state,v_state,'UNVERIFIED_FACTOR_ONLY');
 ELSIF p_action='complete' THEN
  IF v_state='COMPLETED' THEN RETURN jsonb_build_object('id',v_request.id,'state','COMPLETED'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('p6one-mfa:'||p_actor::text,0));
  IF v_state<>'NEW_FACTOR_PENDING' OR EXISTS(SELECT 1 FROM auth.mfa_factors WHERE user_id=p_actor AND id=ANY(v_request.old_factor_ids))
   OR NOT EXISTS(SELECT 1 FROM auth.sessions s JOIN auth.mfa_factors f ON f.id=s.factor_id WHERE s.id=p_session AND s.user_id=p_actor
    AND s.aal::text='aal2' AND f.id=v_request.new_factor_id AND f.user_id=p_actor AND f.status::text='verified' AND s.created_at>v_request.requested_at)
   OR v_request.sessions_revoked_at IS NULL OR v_request.permissions_snapshot IS DISTINCT FROM p6one_admin.mfa_recovery_permissions_snapshot(p_actor) THEN
   RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_COMPLETION_NOT_VERIFIED'; END IF;
  v_state:='COMPLETED';
  UPDATE p6one_admin.mfa_recovery_requests SET state=v_state,completed_at=v_now,updated_at=v_now WHERE id=v_request.id;
  UPDATE p6one_admin.mfa_recovery_quarantines SET state='MFA_RECOVERY_COMPLETED',replacement_factor_id=v_request.new_factor_id,
   completed_session_id=p_session,completed_at=v_now,permissions_verification_reference=v_request.permissions_snapshot WHERE request_id=v_request.id;
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'REENROLLMENT_VERIFIED',v_request.state,'NEW_FACTOR_VERIFIED','OFFICIAL_AUTH_VERIFIED');
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'RECOVERY_COMPLETED','NEW_FACTOR_VERIFIED',v_state,'PERMISSIONS_UNCHANGED');
 ELSIF p_action='cancel' THEN
  IF v_state IN ('COMPLETED','REVOKING','REENROLLMENT_REQUIRED','NEW_FACTOR_PENDING','NEW_FACTOR_VERIFIED','FAILED') THEN
   RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE='RECOVERY_OPERATOR_REVIEW_REQUIRED'; END IF;
  IF v_state<>'CANCELLED' THEN
   v_state:='CANCELLED';
   UPDATE p6one_admin.mfa_recovery_requests SET state=v_state WHERE id=v_request.id;
   UPDATE p6one_admin.mfa_recovery_quarantines SET state='MFA_RECOVERY_CANCELLED' WHERE request_id=v_request.id;
   PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'RECOVERY_CANCELLED',v_request.state,v_state,'USER_CANCELLED');
  END IF;
 ELSIF p_action='provider_failure' THEN
  UPDATE p6one_admin.mfa_recovery_requests SET state='FAILED',updated_at=v_now WHERE id=v_request.id;
  UPDATE p6one_admin.mfa_recovery_quarantines SET state='MFA_RECOVERY_RECONCILIATION_REQUIRED' WHERE request_id=v_request.id;
  PERFORM p6one_admin.mfa_recovery_event(v_request.id,p_actor,p_actor,v_request.tenant_id,'RECONCILIATION_REQUIRED',v_state,'FAILED','PROVIDER_OPERATION_UNCERTAIN');
  v_state:='FAILED';
 ELSIF p_action NOT IN ('start','state') THEN
  RAISE EXCEPTION USING ERRCODE='PT400',MESSAGE='RECOVERY_ACTION_NOT_AVAILABLE';
 END IF;
 RETURN jsonb_build_object('id',v_request.id,'state',v_state,'reason',v_request.reason,'requestedAt',v_request.requested_at,
  'readyAt',v_request.security_ready_at,'securityReady',v_request.security_ready_at<=v_now,'expiresAt',v_request.expires_at,'identityVerified',v_request.identity_verified_at IS NOT NULL,
  'approved',(v_request.approved_at IS NOT NULL OR p_action IN ('approve','authorize_code','operator_approve_fixture')));
END $$;

-- One shared predicate for the existing PostgREST guard and the Next gate.
CREATE FUNCTION p6one_admin.mfa_recovery_access_allowed(p_subject uuid,p_session uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT NOT EXISTS(SELECT 1 FROM p6one_admin.mfa_recovery_quarantines q WHERE q.subject_id=p_subject)
 OR EXISTS(SELECT 1 FROM p6one_admin.mfa_recovery_quarantines q JOIN auth.sessions s ON s.id=p_session AND s.user_id=q.subject_id
  JOIN auth.mfa_factors f ON f.id=q.replacement_factor_id AND f.user_id=q.subject_id
  JOIN p6one_admin.mfa_recovery_requests r ON r.id=q.request_id AND r.subject_id=q.subject_id
  WHERE q.subject_id=p_subject AND q.state='MFA_RECOVERY_COMPLETED' AND r.state='COMPLETED'
   AND q.completed_at>=q.quarantined_at AND q.completed_session_id IS NOT NULL
   AND q.replacement_factor_id<>q.revoked_factor_id AND length(btrim(q.permissions_verification_reference))>0
   AND s.created_at>q.quarantined_at AND s.aal::text='aal2' AND s.factor_id=f.id AND f.status::text='verified'
   AND NOT EXISTS(SELECT 1 FROM auth.mfa_factors old WHERE old.user_id=p_subject AND old.id=ANY(r.old_factor_ids)))
$$;

CREATE OR REPLACE FUNCTION public.p6one_mfa_recovery_guard()
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_subject uuid; v_session uuid; v_claims jsonb;
BEGIN
 IF current_database()<>'p6one_business_completion_20261012a' THEN RAISE EXCEPTION 'DENIED'; END IF;
 v_claims:=auth.jwt(); v_subject:=auth.uid();
 IF v_subject IS NULL THEN
  IF v_claims->>'role'='authenticated' THEN RAISE EXCEPTION 'DENIED'; END IF;
  RETURN;
 END IF;
 -- Hold a shared per-account lock until the business transaction commits.
 -- Quarantine takes the exclusive counterpart before it is made durable.
 -- VOLATILE + READ COMMITTED refresh the state snapshot after waiting.
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'DENIED'; END IF;
 PERFORM pg_advisory_xact_lock_shared(hashtextextended('p6one-mfa:'||v_subject::text,0));
 v_session:=nullif(v_claims->>'session_id','')::uuid;
 IF NOT p6one_admin.mfa_recovery_access_allowed(v_subject,v_session)
 OR (EXISTS(SELECT 1 FROM p6one_admin.mfa_recovery_quarantines WHERE subject_id=v_subject)
  AND v_claims->>'aal' IS DISTINCT FROM 'aal2') THEN RAISE EXCEPTION 'DENIED'; END IF;
EXCEPTION WHEN OTHERS THEN
 RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='MFA_RECOVERY_ACCESS_DENIED';
END $$;

DO $$ BEGIN
 IF has_function_privilege('anon','public.p6one_mfa_recovery_control(text,uuid,uuid,jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','public.p6one_mfa_recovery_control(text,uuid,uuid,jsonb)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.p6one_mfa_recovery_control(text,uuid,uuid,jsonb)','EXECUTE') THEN
  RAISE EXCEPTION 'MFA_CONTROL_DEFAULT_ACL_UNEXPECTED_NO_GRANT_AUTHORIZED'; END IF;
 IF has_table_privilege('authenticated','p6one_admin.mfa_recovery_requests','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('anon','p6one_admin.mfa_recovery_codes','SELECT,INSERT,UPDATE,DELETE') THEN
  RAISE EXCEPTION 'MFA_PRIVATE_STORAGE_ACL_UNEXPECTED'; END IF;
END $$;
NOTIFY pgrst,'reload schema';
