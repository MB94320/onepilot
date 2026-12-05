-- Closed by default. This boundary accepts one pre-attested synthetic receipt.
-- An operator must explicitly provision the exact temporary Vault configuration.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regprocedure('p6one_commercial.apply_verified_subscription_change(uuid,uuid,text,text,timestamptz,uuid,text,uuid,text)') IS NULL
    OR to_regprocedure('extensions.hmac(bytea,bytea,text)') IS NULL
    OR to_regclass('vault.decrypted_secrets') IS NULL
    OR has_table_privilege('anon','vault.decrypted_secrets','SELECT')
    OR NOT has_table_privilege('postgres','vault.decrypted_secrets','SELECT')
 THEN RAISE EXCEPTION 'ADM02_BILLING_RECIPE_BASELINE_DRIFT'; END IF;
END $preflight$;

CREATE FUNCTION public.p6_receive_demo_provider_subscription(p_raw text,p_signature text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET TimeZone='UTC'
AS $receipt$
DECLARE
 v_disabled constant jsonb:='{"status":"unavailable"}'::jsonb;
 v_rejected constant jsonb:='{"status":"rejected"}'::jsonb;
 v_now timestamptz:=statement_timestamp();
 v_signature text[];
 v_expected bytea;
 v_received bytea;
 v_marker integer:=0;
 v_config jsonb;
 v_key text;
 v_valid_from timestamptz;
 v_valid_until timestamptz;
 v_org uuid;
 v_subscription uuid;
 v_event jsonb;
 v_object jsonb;
 v_before_items jsonb;
 v_after_items jsonb;
 v_previous_cycle text;
 v_next_cycle text;
 v_previous_plan uuid;
 v_next_plan uuid;
 v_occurred_at timestamptz;
 v_result jsonb;
BEGIN
 IF current_setting('role',true) IS DISTINCT FROM 'anon' THEN RETURN v_disabled; END IF;
 IF p_raw IS NULL OR octet_length(p_raw) NOT BETWEEN 1 AND 65536
    OR p_signature IS NULL OR length(p_signature)>90 THEN RETURN v_rejected; END IF;

 v_signature:=regexp_match(p_signature,'^t=([0-9]{10}),v1=([a-fA-F0-9]{64})$');
 IF v_signature IS NULL OR abs(extract(epoch FROM v_now)-v_signature[1]::bigint)>300
 THEN RETURN v_rejected; END IF;

 BEGIN
  SELECT s.decrypted_secret::jsonb INTO STRICT v_config FROM vault.decrypted_secrets s
  WHERE s.name='p6one-demo-billing-provider-recipe-v1';
  v_key:=v_config->>'signingKey';
  v_valid_from:=(v_config->>'validFrom')::timestamptz;
  v_valid_until:=(v_config->>'validUntil')::timestamptz;
  v_org:=(v_config->>'organizationId')::uuid;
  v_subscription:=(v_config->>'subscriptionId')::uuid;
  v_previous_plan:=(v_config->>'previousPlanVersionId')::uuid;
  v_next_plan:=(v_config->>'nextPlanVersionId')::uuid;
 EXCEPTION WHEN no_data_found OR too_many_rows OR data_exception THEN RETURN v_disabled;
 END;
 v_previous_cycle:=v_config->>'previousCycle';
 v_next_cycle:=v_config->>'nextCycle';
 IF v_key IS NULL OR v_key !~ '^[a-f0-9]{64}$'
    OR v_org IS NULL OR v_subscription IS NULL OR v_previous_plan IS NULL OR v_next_plan IS NULL
    OR v_previous_cycle IS NULL OR v_previous_cycle NOT IN ('monthly','annual')
    OR v_next_cycle IS NULL OR v_next_cycle NOT IN ('monthly','annual')
    OR v_valid_from IS NULL OR v_valid_until IS NULL OR NOT isfinite(v_valid_from) OR NOT isfinite(v_valid_until)
    OR v_valid_until<=v_valid_from OR v_valid_until-v_valid_from>interval '1 hour'
    OR v_now<v_valid_from OR v_now>=v_valid_until
    OR coalesce(v_config->>'providerAccountId','') !~ '^acct_p6one_fixture_[a-z0-9_]{1,60}$'
    OR coalesce(v_config->>'providerCustomerId','') !~ '^cus_p6one_fixture_[a-z0-9_]{1,60}$'
    OR coalesce(v_config->>'providerContractId','') !~ '^sub_p6one_fixture_[a-z0-9_]{1,60}$'
    OR coalesce(v_config->>'providerEventId','') !~ '^evt_p6one_fixture_[a-z0-9_]{1,60}$'
    OR coalesce(v_config->>'previousPriceId','') !~ '^price_p6one_fixture_[a-z0-9_]{1,60}$'
    OR coalesce(v_config->>'nextPriceId','') !~ '^price_p6one_fixture_[a-z0-9_]{1,60}$'
 THEN RETURN v_disabled; END IF;

 v_expected:=extensions.hmac(convert_to(v_signature[1]||'.'||p_raw,'UTF8'),convert_to(v_key,'UTF8'),'sha256');
 v_received:=decode(v_signature[2],'hex');
 FOR i IN 0..31 LOOP
  v_marker:=v_marker | (get_byte(v_expected,i) # get_byte(v_received,i));
 END LOOP;
 IF v_marker<>0 THEN RETURN v_rejected; END IF;

 BEGIN v_event:=p_raw::jsonb;
 EXCEPTION WHEN data_exception THEN RETURN v_rejected; END;
 v_object:=v_event#>'{data,object}';
 v_before_items:=v_event#>'{data,previous_attributes,items,data}';
 v_after_items:=v_object#>'{items,data}';
 IF v_event->>'object' IS DISTINCT FROM 'event'
    OR v_event->>'type' IS DISTINCT FROM 'customer.subscription.updated'
    OR v_event->'livemode' IS DISTINCT FROM 'false'::jsonb
    OR v_object->>'object' IS DISTINCT FROM 'subscription'
    OR v_object->'livemode' IS DISTINCT FROM 'false'::jsonb
    OR v_event->>'id' IS DISTINCT FROM v_config->>'providerEventId'
    OR v_event->>'account' IS DISTINCT FROM v_config->>'providerAccountId'
    OR v_object->>'customer' IS DISTINCT FROM v_config->>'providerCustomerId'
    OR v_object->>'id' IS DISTINCT FROM v_config->>'providerContractId'
    OR jsonb_typeof(v_event->'created') IS DISTINCT FROM 'number'
    OR coalesce(v_event->>'created','') !~ '^[0-9]{10}$'
    OR jsonb_typeof(v_before_items) IS DISTINCT FROM 'array'
    OR jsonb_typeof(v_after_items) IS DISTINCT FROM 'array'
 THEN RETURN v_rejected; END IF;
 IF jsonb_array_length(v_before_items)<>1 OR jsonb_array_length(v_after_items)<>1
    OR v_before_items#>'{0,quantity}' IS DISTINCT FROM '1'::jsonb
    OR v_after_items#>'{0,quantity}' IS DISTINCT FROM '1'::jsonb
    OR v_before_items#>>'{0,price,id}' IS DISTINCT FROM v_config->>'previousPriceId'
    OR v_after_items#>>'{0,price,id}' IS DISTINCT FROM v_config->>'nextPriceId'
    OR v_before_items#>>'{0,price,recurring,interval}' IS DISTINCT FROM
        (CASE v_previous_cycle WHEN 'monthly' THEN 'month' ELSE 'year' END)
    OR v_after_items#>>'{0,price,recurring,interval}' IS DISTINCT FROM
        (CASE v_next_cycle WHEN 'monthly' THEN 'month' ELSE 'year' END)
 THEN RETURN v_rejected; END IF;
 v_occurred_at:=to_timestamp((v_event->>'created')::bigint);
 IF v_occurred_at<v_valid_from OR v_occurred_at>v_now OR v_occurred_at>to_timestamp(v_signature[1]::bigint)
 THEN RETURN v_rejected; END IF;

 -- The anonymous caller never supplies a local identity or plan destination.
 IF NOT EXISTS (
  SELECT FROM public.organizations o JOIN public.authorization_audit_logs a ON a.organization_id=o.id
  WHERE o.id=v_org AND o.type='company' AND a.resource_id=o.id AND a.resource_type='organization'
    AND a.module_key='administration' AND a.action_key='organization_created'
    AND a.decision='allow' AND a.decision_source='platform_superadmin'
    AND a.user_id IS NOT NULL AND a.target_user_id IS NOT NULL AND a.target_user_id<>a.user_id
    AND a.session_id IS NOT NULL AND a.metadata->>'first_role'='owner' AND a.metadata->>'type'='company'
    AND a.metadata->>'provisioning_scope'='synthetic_demo' AND a.metadata->>'project_ref'='rstazhtzkfftspusooqc'
 ) THEN RETURN v_disabled; END IF;

 BEGIN
  v_result:=p6one_commercial.apply_verified_subscription_change(v_org,v_subscription,
   v_config->>'providerContractId',v_config->>'providerEventId',v_occurred_at,
   v_previous_plan,v_previous_cycle,v_next_plan,v_next_cycle);
 EXCEPTION WHEN insufficient_privilege OR serialization_failure OR invalid_parameter_value
   OR object_not_in_prerequisite_state THEN RETURN v_rejected;
 END;
 RETURN jsonb_build_object('status','accepted','applied',v_result->'applied');
END $receipt$;
REVOKE ALL ON FUNCTION public.p6_receive_demo_provider_subscription(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_receive_demo_provider_subscription(text,text) TO anon;
NOTIFY pgrst,'reload schema';
COMMIT;
