-- Forward local package: internal approval is not a client decision.
-- Existing guarded PTF RPCs and existing APPROVE/WRITE permissions only.
BEGIN;
CREATE TABLE p6one_delivery.ptf_client_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 ptf_version_id uuid NOT NULL REFERENCES p6one_delivery.ptf_versions(id),
 quote_id uuid NOT NULL REFERENCES public.commercial_documents(id),
 client_id uuid NOT NULL REFERENCES public.external_organizations(id),
 event_type text NOT NULL CHECK(event_type IN ('TRANSMITTED','ACCEPTED','REJECTED')),
 event_date date NOT NULL,
 evidence_mode text NOT NULL CHECK(evidence_mode IN ('DOCUMENT_REFERENCE','EMAIL_REFERENCE','SIGNED_REFERENCE','QA_FIXTURE')),
 evidence_reference text NOT NULL CHECK(length(btrim(evidence_reference)) BETWEEN 1 AND 2000),
 is_fixture boolean NOT NULL,
 comment text NOT NULL CHECK(length(btrim(comment)) BETWEEN 1 AND 5000),
 recorded_by uuid NOT NULL REFERENCES auth.users(id),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 event_sequence bigint GENERATED ALWAYS AS IDENTITY,
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 2000),
 CHECK(is_fixture=(evidence_mode='QA_FIXTURE'))
);
CREATE INDEX ptf_client_events_version_idx ON p6one_delivery.ptf_client_events(organization_id,ptf_version_id,recorded_at DESC,id);
CREATE INDEX ptf_client_events_quote_idx ON p6one_delivery.ptf_client_events(quote_id);
CREATE INDEX ptf_client_events_client_idx ON p6one_delivery.ptf_client_events(client_id);
CREATE INDEX ptf_client_events_actor_idx ON p6one_delivery.ptf_client_events(recorded_by);
ALTER TABLE p6one_delivery.ptf_client_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_delivery.ptf_client_events FROM PUBLIC,anon,authenticated;

CREATE FUNCTION p6one_delivery.freeze_ptf_client_event() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN RAISE EXCEPTION 'IMMUTABLE_CLIENT_DECISION'; END $$;
REVOKE ALL ON FUNCTION p6one_delivery.freeze_ptf_client_event() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER ptf_client_event_immutable BEFORE UPDATE OR DELETE ON p6one_delivery.ptf_client_events
FOR EACH ROW EXECUTE FUNCTION p6one_delivery.freeze_ptf_client_event();

-- Invoked only by the pre-existing guarded PTF entry point, not directly callable.
CREATE FUNCTION p6one_delivery.ptf_client_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE v p6one_delivery.ptf_versions%ROWTYPE;q public.commercial_documents%ROWTYPE;
 prior p6one_delivery.commands%ROWTYPE;last_event p6one_delivery.ptf_client_events%ROWTYPE;
 body jsonb;result jsonb;new_event p6one_delivery.ptf_client_events%ROWTYPE;kind text;mode text;day date;
BEGIN
 IF auth.uid() IS NULL OR p_request IS NULL OR p_target IS NULL OR p_operation<>'RECORD_PTF_CLIENT_EVENT'
 OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR length(p_payload::text)>12000
 OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 SELECT * INTO v FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND id=p_target;
 IF v.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 kind:=p_payload->>'eventType';mode:=p_payload->>'evidenceMode';
 PERFORM p6one_delivery.target_guard(p_tenant,'quote',v.quote_id,CASE WHEN kind='TRANSMITTED' THEN 'WRITE' ELSE 'APPROVE' END);
 PERFORM p6one_delivery.lock_target(p_tenant,'quote',v.quote_id);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 body:=jsonb_build_object('target',p_target,'body',p_payload,'reason',p_reason);
 SELECT * INTO prior FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF prior.operation<>p_operation OR prior.payload<>body THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';END IF;RETURN prior.result;END IF;
 SELECT * INTO q FROM public.commercial_documents WHERE organization_id=p_tenant AND id=v.quote_id AND document_type='quote';
 IF v.status<>'APPROVED' OR q.id IS NULL OR q.status IN ('ARCHIVED','REVOKED','SUSPENDED') THEN RAISE EXCEPTION 'PTF_CLIENT_APPROVAL_REQUIRED';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('eventType','eventDate','evidenceMode','evidenceReference','isFixture','comment'))
 OR kind IS NULL OR kind NOT IN ('TRANSMITTED','ACCEPTED','REJECTED') OR mode IS NULL OR mode NOT IN ('DOCUMENT_REFERENCE','EMAIL_REFERENCE','SIGNED_REFERENCE','QA_FIXTURE')
 OR jsonb_typeof(p_payload->'isFixture') IS DISTINCT FROM 'boolean'
 OR (p_payload->>'isFixture')::boolean IS DISTINCT FROM (mode='QA_FIXTURE')
 OR length(btrim(coalesce(p_payload->>'evidenceReference',''))) NOT BETWEEN 1 AND 2000
 OR length(btrim(coalesce(p_payload->>'comment',''))) NOT BETWEEN 1 AND 5000
 OR coalesce(p_payload->>'eventDate','') !~ '^\d{4}-\d{2}-\d{2}$'
 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 day:=(p_payload->>'eventDate')::date;
 IF day>current_date OR day<v.approved_at::date THEN RAISE EXCEPTION 'PTF_CLIENT_DATE_INVALID';END IF;
 IF mode='QA_FIXTURE' AND (p_payload->>'evidenceReference' NOT LIKE 'QA-%' OR position('QA' in upper(p_payload->>'comment'))=0)
 THEN RAISE EXCEPTION 'PTF_FIXTURE_LABEL_REQUIRED';END IF;
 SELECT * INTO last_event FROM p6one_delivery.ptf_client_events WHERE organization_id=p_tenant AND ptf_version_id=v.id ORDER BY event_sequence DESC LIMIT 1;
 IF kind<>'TRANSMITTED' AND (last_event.id IS NULL OR last_event.event_type<>'TRANSMITTED' OR day<last_event.event_date OR last_event.is_fixture IS DISTINCT FROM (mode='QA_FIXTURE'))
 THEN RAISE EXCEPTION 'PTF_CLIENT_TRANSMISSION_REQUIRED';END IF;
 IF last_event.event_type IN ('ACCEPTED','REJECTED') THEN RAISE EXCEPTION 'IMMUTABLE_CLIENT_DECISION';END IF;
 INSERT INTO p6one_delivery.ptf_client_events(organization_id,ptf_version_id,quote_id,client_id,event_type,event_date,evidence_mode,evidence_reference,is_fixture,comment,recorded_by,reason)
 VALUES(p_tenant,v.id,q.id,q.third_party_id,kind,day,mode,btrim(p_payload->>'evidenceReference'),(p_payload->>'isFixture')::boolean,btrim(p_payload->>'comment'),auth.uid(),btrim(p_reason)) RETURNING * INTO new_event;
 result:=jsonb_build_object('id',new_event.id,'ptfVersionId',v.id,'eventType',kind,'isFixture',new_event.is_fixture);
 INSERT INTO p6one_delivery.commands(organization_id,actor_id,request_id,operation,payload,result) VALUES(p_tenant,auth.uid(),p_request,p_operation,body,result);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,p_operation,'ptf_client_event',new_event.id,'success',jsonb_build_object('source','BUSINESS_COMPLETION','request_id',p_request,'ptf_version',v.version,'event',to_jsonb(new_event)));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.ptf_client_command(uuid,text,uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;

-- Preserve the existing public RPC signature and ACL. No new EXECUTE grant.
CREATE OR REPLACE FUNCTION public.p6_ptf_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF p_operation='RECORD_PTF_CLIENT_EVENT' THEN RETURN p6one_delivery.ptf_client_command($1,$2,$3,$4,$5,$6);END IF;
 RETURN p6one_delivery.ptf_command($1,$2,$3,$4,$5,$6);
END $$;

CREATE OR REPLACE FUNCTION public.p6_ptf_detail(p_tenant uuid,p_quote uuid,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE versions jsonb;events jsonb;can_write boolean:=false;can_approve boolean:=false;current_identity jsonb;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'quote',p_quote,'READ');
 IF p_offset IS NULL OR p_offset<0 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'quote',p_quote,'WRITE');can_write:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'quote',p_quote,'APPROVE');can_approve:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 current_identity:=p6one_delivery.ptf_identity(p_tenant,p_quote);
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]'::jsonb) INTO versions FROM (
 SELECT id,version,source_version_id,costing_version_id,content,identity_snapshot,status,revision,created_by,created_at,updated_by,updated_at,
 submitted_by,submitted_at,validated_by,validated_at,approved_by,approved_at,reason,identity_snapshot<>current_identity source_stale
 FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND quote_id=p_quote
 AND (can_write OR can_approve OR status='APPROVED') ORDER BY version DESC LIMIT 10 OFFSET p_offset)v;
 SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY event_sequence DESC),'[]'::jsonb) INTO events FROM p6one_delivery.ptf_client_events e
 WHERE organization_id=p_tenant AND quote_id=p_quote AND ptf_version_id IN (SELECT (v->>'id')::uuid FROM jsonb_array_elements(versions)v);
 RETURN jsonb_build_object('ptfV1',true,'clientEventsV1',true,'clientEvents',events,'versions',versions,'canWrite',can_write,'canApprove',can_approve,'currentIdentity',current_identity,
 'total',(SELECT count(*) FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND quote_id=p_quote AND (can_write OR can_approve OR status='APPROVED')));
END $$;
COMMIT;
