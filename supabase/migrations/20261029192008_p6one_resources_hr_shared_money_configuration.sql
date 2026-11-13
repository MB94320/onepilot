-- Shared monetary configuration only. No source amounts, remuneration, accounts or business grants.
-- Governed versions are the configuration master and its immutable workflow history.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN
  RAISE EXCEPTION 'MONEY_EXPLICIT_INSTALL_TARGET_REQUIRED';
 END IF;
END $$;
CREATE TABLE public.p6_money_configuration_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 record_id uuid NOT NULL,
 kind text NOT NULL CHECK (kind IN ('POLICY','RATE')),
 revision integer NOT NULL CHECK (revision>0),
 state text NOT NULL CHECK (state IN ('DRAFT','APPROVED','REJECTED')),
 document jsonb NOT NULL CHECK (jsonb_typeof(document)='object'),
 proposed_by uuid NOT NULL,
 actor_id uuid NOT NULL,
 reason text NOT NULL CHECK (length(btrim(reason))>0),
 recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 request_id uuid NOT NULL,
 request_fingerprint text NOT NULL,
 UNIQUE(organization_id,record_id,revision),
 UNIQUE(organization_id,request_id)
);
CREATE INDEX p6_money_config_approved ON public.p6_money_configuration_versions(organization_id,kind,record_id,revision DESC) WHERE state='APPROVED';
ALTER TABLE public.p6_money_configuration_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.p6_money_configuration_versions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.p6_money_configuration_versions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.p6_money_configuration_versions TO authenticated;
CREATE POLICY p6_money_history_read ON public.p6_money_configuration_versions FOR SELECT TO authenticated
 USING (public.p6one_authorize(organization_id,'finance','READ') AND EXISTS(
  SELECT 1 FROM public.organization_members m WHERE m.organization_id=p6_money_configuration_versions.organization_id AND m.user_id=auth.uid()
  AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
  AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
 ));
CREATE FUNCTION public.p6_money_configuration_immutable() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$ BEGIN
 RAISE EXCEPTION 'MONEY_CONFIGURATION_IMMUTABLE' USING ERRCODE='42501';
END $$;
REVOKE ALL ON FUNCTION public.p6_money_configuration_immutable() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER p6_money_configuration_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON public.p6_money_configuration_versions
 FOR EACH STATEMENT EXECUTE FUNCTION public.p6_money_configuration_immutable();

-- Shared derived ISO/CLDR currency validation, generated from the same catalogue as the UI.
CREATE FUNCTION public.p6_money_currency_supported(p_code text) RETURNS boolean
 LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT coalesce(p_code=ANY(ARRAY['AED','AFN','ALL','AMD','ANG','AOA','ARS','AUD','AWG','AZN','BAM','BBD','BDT','BGN','BHD','BIF','BMD','BND','BOB','BRL','BSD','BTN','BWP','BYN','BZD','CAD','CDF','CHF','CLP','CNY','COP','CRC','CUC','CUP','CVE','CZK','DJF','DKK','DOP','DZD','EGP','ERN','ETB','EUR','FJD','FKP','GBP','GEL','GHS','GIP','GMD','GNF','GTQ','GYD','HKD','HNL','HRK','HTG','HUF','IDR','ILS','INR','IQD','IRR','ISK','JMD','JOD','JPY','KES','KGS','KHR','KMF','KPW','KRW','KWD','KYD','KZT','LAK','LBP','LKR','LRD','LSL','LYD','MAD','MDL','MGA','MKD','MMK','MNT','MOP','MRU','MUR','MVR','MWK','MXN','MYR','MZN','NAD','NGN','NIO','NOK','NPR','NZD','OMR','PAB','PEN','PGK','PHP','PKR','PLN','PYG','QAR','RON','RSD','RUB','RWF','SAR','SBD','SCR','SDG','SEK','SGD','SHP','SLE','SLL','SOS','SRD','SSP','STN','SVC','SYP','SZL','THB','TJS','TMT','TND','TOP','TRY','TTD','TWD','TZS','UAH','UGX','USD','UYU','UZS','VES','VND','VUV','WST','XAF','XCD','XCG','XDR','XOF','XPF','XSU','YER','ZAR','ZMW','ZWG','ZWL']::text[]),false)
$$;
REVOKE ALL ON FUNCTION public.p6_money_currency_supported(text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.p6_money_configuration_command(p_tenant uuid,p_record uuid,p_kind text,p_operation text,p_expected_revision integer,p_document jsonb,p_request uuid,p_reason text)
 RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE previous public.p6_money_configuration_versions; replay public.p6_money_configuration_versions;
 data jsonb; fingerprint text; permission text; entry public.p6_money_configuration_versions;
BEGIN
 permission:=CASE WHEN p_operation='DRAFT' THEN 'WRITE' ELSE 'APPROVE' END;
 IF auth.uid() IS NULL OR p_tenant IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=auth.uid()
  AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
  AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
 ) OR NOT EXISTS(
  SELECT 1 FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements e ON e.plan_version_id=s.plan_version_id
  WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('trialing','active') AND e.entitlement_key='module.finance' AND e.enabled
 ) OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE OR public.p6one_authorize(p_tenant,'finance',permission) IS NOT TRUE
 THEN RAISE EXCEPTION 'MONEY_CONFIGURATION_DENIED' USING ERRCODE='42501';END IF;
 IF p_record IS NULL OR p_request IS NULL OR p_kind IS NULL OR p_kind NOT IN ('POLICY','RATE') OR p_operation IS NULL OR p_operation NOT IN ('DRAFT','APPROVE','REJECT') OR p_expected_revision IS NULL OR p_expected_revision<0
  OR coalesce(length(btrim(p_reason)),0)=0 OR length(p_reason)>2000 OR p_document IS NULL OR jsonb_typeof(p_document)<>'object' OR octet_length(p_document::text)>16384
 THEN RAISE EXCEPTION 'MONEY_CONFIGURATION_INVALID' USING ERRCODE='22023';END IF;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(p_record,p_kind,p_operation,p_expected_revision,p_document,p_reason)::text,'UTF8')),'hex');
 -- One tenant configuration lock also prevents two independent policy IDs and duplicate pair/date rates.
 PERFORM pg_advisory_xact_lock(hashtextextended('p6-money-config:'||p_tenant::text,0));
 SELECT * INTO replay FROM public.p6_money_configuration_versions WHERE organization_id=p_tenant AND request_id=p_request;
 IF FOUND THEN
  IF replay.request_fingerprint<>fingerprint OR replay.actor_id<>auth.uid() THEN RAISE EXCEPTION 'MONEY_REQUEST_CONFLICT' USING ERRCODE='40001';END IF;
  RETURN jsonb_build_object('record_id',replay.record_id,'revision',replay.revision,'state',replay.state,'replayed',true);
 END IF;
 SELECT * INTO previous FROM public.p6_money_configuration_versions WHERE organization_id=p_tenant AND record_id=p_record ORDER BY revision DESC LIMIT 1;
 IF coalesce(previous.revision,0)<>p_expected_revision OR previous.kind IS NOT NULL AND previous.kind<>p_kind THEN
  RAISE EXCEPTION 'MONEY_VERSION_CONFLICT' USING ERRCODE='40001';
 END IF;
 IF p_kind='POLICY' AND EXISTS(SELECT 1 FROM public.p6_money_configuration_versions WHERE organization_id=p_tenant AND kind='POLICY' AND record_id<>p_record) THEN
  RAISE EXCEPTION 'MONEY_POLICY_ID_CONFLICT' USING ERRCODE='40001';
 END IF;
 IF p_operation='DRAFT' THEN
  data:=p_document;
  IF p_kind='POLICY' THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(data) key WHERE key NOT IN ('reporting_currency','effective_from','effective_to','decimal_places','rounding','allow_negative','rate_type_by_nature','max_rate_age_days'))
    OR NOT public.p6_money_currency_supported(data->>'reporting_currency') OR coalesce(data->>'effective_from','')!~'^\d{4}-\d{2}-\d{2}$'
    OR coalesce(data->>'decimal_places','')!~'^[0-6]$' OR coalesce(data->>'rounding','') NOT IN ('HALF_UP','HALF_EVEN')
    OR coalesce(jsonb_typeof(data->'allow_negative'),'')<>'boolean' OR coalesce(jsonb_typeof(data->'rate_type_by_nature'),'')<>'object'
   THEN RAISE EXCEPTION 'MONEY_CONFIGURATION_INVALID' USING ERRCODE='22023';END IF;
   IF (data->>'effective_from')::date::text<>data->>'effective_from' OR data->>'effective_to' IS NOT NULL AND ((data->>'effective_to')::date::text<>data->>'effective_to' OR (data->>'effective_to')::date<(data->>'effective_from')::date)
    OR data->>'max_rate_age_days' IS NOT NULL AND (data->>'max_rate_age_days')!~'^\d{1,9}$'
    OR EXISTS(SELECT 1 FROM jsonb_each_text(data->'rate_type_by_nature') x WHERE x.key NOT IN ('operational_cost','budget','forecast','invoice','payment','historical_reporting') OR coalesce(length(btrim(x.value)),0)=0 OR length(x.value)>80)
   THEN RAISE EXCEPTION 'MONEY_CONFIGURATION_INVALID' USING ERRCODE='22023';END IF;
  ELSE
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(data) key WHERE key NOT IN ('source_currency','target_currency','rate','applicable_date','valid_from','valid_to','source','rate_type'))
    OR NOT public.p6_money_currency_supported(data->>'source_currency') OR NOT public.p6_money_currency_supported(data->>'target_currency')
    OR data->>'source_currency'=data->>'target_currency' OR coalesce(data->>'rate','')!~'^\d{1,30}(\.\d{1,24})?$' OR (data->>'rate')::numeric<=0
    OR coalesce(data->>'applicable_date','')!~'^\d{4}-\d{2}-\d{2}$' OR coalesce(data->>'valid_from','')!~'^\d{4}-\d{2}-\d{2}$'
    OR coalesce(length(btrim(data->>'source')),0)=0 OR length(data->>'source')>1000 OR coalesce(length(btrim(data->>'rate_type')),0)=0 OR length(data->>'rate_type')>80
   THEN RAISE EXCEPTION 'MONEY_CONFIGURATION_INVALID' USING ERRCODE='22023';END IF;
   IF (data->>'applicable_date')::date::text<>data->>'applicable_date' OR (data->>'valid_from')::date::text<>data->>'valid_from'
    OR (data->>'valid_from')::date<(data->>'applicable_date')::date OR data->>'valid_to' IS NOT NULL AND ((data->>'valid_to')::date::text<>data->>'valid_to' OR (data->>'valid_to')::date<(data->>'valid_from')::date)
   THEN RAISE EXCEPTION 'MONEY_CONFIGURATION_INVALID' USING ERRCODE='22023';END IF;
  END IF;
 ELSE
  IF previous.id IS NULL OR previous.state<>'DRAFT' OR previous.proposed_by=auth.uid() OR p_document<>'{}'::jsonb THEN
   RAISE EXCEPTION 'MONEY_INDEPENDENT_DECISION_REQUIRED' USING ERRCODE='42501';
  END IF;
  data:=previous.document;
  IF p_kind='RATE' AND p_operation='APPROVE' AND EXISTS(
   SELECT 1 FROM public.p6_money_configuration_versions v WHERE organization_id=p_tenant AND kind='RATE' AND state='APPROVED' AND record_id<>p_record
   AND v.document->>'source_currency'=data->>'source_currency' AND v.document->>'target_currency'=data->>'target_currency'
   AND v.document->>'rate_type'=data->>'rate_type' AND v.document->>'applicable_date'=data->>'applicable_date'
  ) THEN RAISE EXCEPTION 'MONEY_RATE_ID_CONFLICT' USING ERRCODE='40001';END IF;
 END IF;
 INSERT INTO public.p6_money_configuration_versions(organization_id,record_id,kind,revision,state,document,proposed_by,actor_id,reason,request_id,request_fingerprint)
 VALUES(p_tenant,p_record,p_kind,p_expected_revision+1,CASE WHEN p_operation='DRAFT' THEN 'DRAFT' WHEN p_operation='APPROVE' THEN 'APPROVED' ELSE 'REJECTED' END,data,
 CASE WHEN p_operation='DRAFT' THEN auth.uid() ELSE previous.proposed_by END,auth.uid(),btrim(p_reason),p_request,fingerprint) RETURNING * INTO entry;
 RETURN jsonb_build_object('record_id',entry.record_id,'revision',entry.revision,'state',entry.state,'replayed',false);
EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow OR invalid_text_representation OR numeric_value_out_of_range THEN
 RAISE EXCEPTION 'MONEY_CONFIGURATION_INVALID' USING ERRCODE='22023';
END $$;
REVOKE ALL ON FUNCTION public.p6_money_configuration_command(uuid,uuid,text,text,integer,jsonb,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.p6_money_configuration_command(uuid,uuid,text,text,integer,jsonb,uuid,text) TO authenticated;

CREATE FUNCTION public.p6_money_reporting_context(p_tenant uuid,p_module_key text DEFAULT 'resources',p_scope_key text DEFAULT 'tenant',p_scope_id uuid DEFAULT NULL,p_on date DEFAULT current_date)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE configuration jsonb; policies jsonb; rates jsonb;
BEGIN
 IF auth.uid() IS NULL OR p_tenant IS NULL OR p_on IS NULL OR p_module_key IS NULL OR p_scope_key IS NULL OR p_module_key NOT IN ('commerce','projects','resources','quality','finance','pilotage','subscriptions') OR NOT EXISTS(
  SELECT 1 FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=auth.uid()
  AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
  AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
 ) OR NOT EXISTS(
  SELECT 1 FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements e ON e.plan_version_id=s.plan_version_id
  WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('trialing','active') AND e.entitlement_key='module.'||p_module_key AND e.enabled
 ) OR public.p6one_authorize(p_tenant,p_module_key,'READ',p_scope_key,p_scope_id) IS NOT TRUE
 THEN RAISE EXCEPTION 'MONEY_CONTEXT_DENIED' USING ERRCODE='42501';END IF;
 IF (SELECT count(*) FROM public.p6_money_configuration_versions WHERE organization_id=p_tenant AND state='APPROVED')>10000 THEN
  RAISE EXCEPTION 'MONEY_CONTEXT_VOLUME_UNAVAILABLE' USING ERRCODE='54000';
 END IF;
 SELECT v.document||jsonb_build_object('id',v.record_id,'organization_id',v.organization_id,'version',v.revision) INTO configuration
 FROM public.p6_money_configuration_versions v WHERE organization_id=p_tenant AND kind='POLICY' AND state='APPROVED'
 AND (v.document->>'effective_from')::date<=p_on AND (v.document->>'effective_to' IS NULL OR (v.document->>'effective_to')::date>=p_on)
 ORDER BY (v.document->>'effective_from')::date DESC,revision DESC LIMIT 1;
 SELECT coalesce(jsonb_agg(v.document||jsonb_build_object('id',v.record_id,'organization_id',v.organization_id,'version',v.revision) ORDER BY revision),'[]'::jsonb) INTO policies
 FROM public.p6_money_configuration_versions v WHERE organization_id=p_tenant AND kind='POLICY' AND state='APPROVED';
 SELECT coalesce(jsonb_agg(latest.document||jsonb_build_object('id',latest.record_id,'organization_id',latest.organization_id,'version',latest.revision,'status','APPROVED') ORDER BY latest.record_id),'[]'::jsonb) INTO rates
 FROM (SELECT DISTINCT ON (record_id) * FROM public.p6_money_configuration_versions WHERE organization_id=p_tenant AND kind='RATE' AND state='APPROVED' ORDER BY record_id,revision DESC) latest;
 -- Deliberately excludes actors, remuneration, contracts, individual cost rates and source amounts.
 RETURN jsonb_build_object('organization_id',p_tenant,'reporting_currency',configuration->>'reporting_currency','policy',configuration,'policies',policies,'rates',rates,
 'configuration_status',CASE WHEN configuration IS NULL THEN 'NOT_CONFIGURED' ELSE 'CONFIGURED' END,'reference_date',p_on);
END $$;
REVOKE ALL ON FUNCTION public.p6_money_reporting_context(uuid,text,text,uuid,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.p6_money_reporting_context(uuid,text,text,uuid,date) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
