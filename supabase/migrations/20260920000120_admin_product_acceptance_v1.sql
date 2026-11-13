-- ONEPILOT Admin product acceptance V1
-- Additive commercial catalogue, tenant subscription lifecycle and privacy retention foundation.
-- This migration is a candidate until an explicit remote GO is granted.
BEGIN;

ALTER TABLE public.platform_plans
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_qa_only boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS self_service_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS quote_only boolean NOT NULL DEFAULT false;

ALTER TABLE public.platform_plan_versions
  ADD COLUMN IF NOT EXISTS benefits jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(benefits) = 'array');

UPDATE public.platform_plans
SET is_qa_only = true,
    is_public = false,
    self_service_enabled = false
WHERE code LIKE 'qa-%' OR lower(name) LIKE 'qa %';

CREATE TABLE IF NOT EXISTS public.privacy_retention_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  data_category text NOT NULL CHECK (length(btrim(data_category)) BETWEEN 2 AND 120),
  legal_basis text NOT NULL CHECK (length(btrim(legal_basis)) BETWEEN 2 AND 240),
  retention_months integer NOT NULL CHECK (retention_months BETWEEN 1 AND 1200),
  action_after_expiry text NOT NULL CHECK (action_after_expiry IN ('review','archive','anonymize_candidate','delete_candidate')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','inactive','archived')),
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE NULLS NOT DISTINCT (organization_id, data_category)
);

ALTER TABLE public.privacy_retention_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_retention_policies FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS privacy_retention_policies_select ON public.privacy_retention_policies;
CREATE POLICY privacy_retention_policies_select ON public.privacy_retention_policies
FOR SELECT TO authenticated
USING (
  public.is_platform_superadmin()
  OR (organization_id IS NOT NULL AND public.has_organization_role(organization_id, ARRAY['owner','admin']))
);
REVOKE ALL ON public.privacy_retention_policies FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.privacy_retention_policies TO authenticated;

CREATE OR REPLACE FUNCTION public.get_public_plan_catalog()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth SET row_security = off
AS $function$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'plan_id',p.id,'plan_version_id',v.id,'code',p.code,'name',p.name,
    'description',p.description,'featured',p.featured,'display_order',p.display_order,
    'quote_only',p.quote_only,'self_service_enabled',p.self_service_enabled,
    'version',v.version,'currency',v.currency,'price_monthly',v.price_monthly,
    'price_annual',v.price_annual,'included_seats',v.included_seats,
    'trial_days',v.trial_days,'entitlements',v.entitlements,'quotas',v.quotas,
    'benefits',v.benefits
  ) ORDER BY p.display_order,p.name),'[]'::jsonb)
  FROM public.platform_plans p
  JOIN public.platform_plan_versions v ON v.plan_id=p.id AND v.effective_to IS NULL
  WHERE auth.uid() IS NOT NULL AND p.status='active' AND p.is_public AND NOT p.is_qa_only
$function$;

CREATE OR REPLACE FUNCTION public.manage_platform_plan_v2(
  p_plan_id uuid, p_code text, p_name text, p_description text, p_status text,
  p_currency text, p_price_monthly numeric, p_price_annual numeric,
  p_included_seats integer, p_trial_days integer, p_entitlements jsonb,
  p_quotas jsonb, p_benefits jsonb, p_featured boolean, p_display_order integer,
  p_is_public boolean, p_is_qa_only boolean, p_self_service_enabled boolean,
  p_quote_only boolean, p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, auth SET row_security = off
AS $function$
DECLARE actor uuid:=auth.uid(); v_plan_id uuid; v_version integer; v_version_id uuid;
BEGIN
  IF actor IS NULL OR NOT public.is_platform_superadmin() THEN RAISE EXCEPTION 'PLATFORM_FOUNDER_REQUIRED' USING ERRCODE='42501'; END IF;
  IF length(btrim(COALESCE(p_reason,'')))<12 THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
  IF p_status NOT IN ('draft','active','inactive','archived') THEN RAISE EXCEPTION 'PLAN_STATUS_INVALID'; END IF;
  IF p_included_seats IS NULL OR p_included_seats<1 THEN RAISE EXCEPTION 'SEAT_LIMIT_INVALID'; END IF;
  IF COALESCE(p_is_qa_only,false) AND COALESCE(p_is_public,false) THEN RAISE EXCEPTION 'QA_PLAN_CANNOT_BE_PUBLIC'; END IF;
  IF COALESCE(p_quote_only,false) AND (p_price_monthly IS NOT NULL OR p_price_annual IS NOT NULL) THEN RAISE EXCEPTION 'QUOTE_ONLY_PRICE_MUST_BE_NULL'; END IF;
  IF jsonb_typeof(COALESCE(p_benefits,'[]'::jsonb))<>'array' THEN RAISE EXCEPTION 'BENEFITS_INVALID'; END IF;
  IF p_plan_id IS NULL THEN
    INSERT INTO public.platform_plans(code,name,description,status,featured,display_order,is_public,is_qa_only,self_service_enabled,quote_only,created_by,archived_at)
    VALUES(lower(btrim(p_code)),btrim(p_name),NULLIF(btrim(p_description),''),p_status,COALESCE(p_featured,false),COALESCE(p_display_order,100),COALESCE(p_is_public,false),COALESCE(p_is_qa_only,false),COALESCE(p_self_service_enabled,false),COALESCE(p_quote_only,false),actor,CASE WHEN p_status='archived' THEN statement_timestamp() END)
    RETURNING id INTO v_plan_id;
    v_version:=1;
  ELSE
    SELECT id INTO v_plan_id FROM public.platform_plans WHERE id=p_plan_id FOR UPDATE;
    IF v_plan_id IS NULL THEN RAISE EXCEPTION 'PLAN_NOT_FOUND'; END IF;
    UPDATE public.platform_plans SET name=btrim(p_name),description=NULLIF(btrim(p_description),''),status=p_status,
      featured=COALESCE(p_featured,false),display_order=COALESCE(p_display_order,100),is_public=COALESCE(p_is_public,false),
      is_qa_only=COALESCE(p_is_qa_only,false),self_service_enabled=COALESCE(p_self_service_enabled,false),quote_only=COALESCE(p_quote_only,false),
      updated_at=statement_timestamp(),archived_at=CASE WHEN p_status='archived' THEN COALESCE(archived_at,statement_timestamp()) ELSE NULL END
    WHERE id=v_plan_id;
    SELECT COALESCE(max(version),0)+1 INTO v_version FROM public.platform_plan_versions WHERE plan_id=v_plan_id;
    UPDATE public.platform_plan_versions SET effective_to=statement_timestamp() WHERE plan_id=v_plan_id AND effective_to IS NULL;
  END IF;
  INSERT INTO public.platform_plan_versions(plan_id,version,currency,price_monthly,price_annual,included_seats,trial_days,entitlements,quotas,benefits,created_by)
  VALUES(v_plan_id,v_version,upper(btrim(COALESCE(p_currency,'EUR'))),p_price_monthly,p_price_annual,p_included_seats,COALESCE(p_trial_days,0),COALESCE(p_entitlements,'[]'::jsonb),COALESCE(p_quotas,'{}'::jsonb),COALESCE(p_benefits,'[]'::jsonb),actor)
  RETURNING id INTO v_version_id;
  INSERT INTO public.authorization_audit_logs(user_id,organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,metadata)
  VALUES(actor,NULL,'administration','platform_plan_version_created','platform_plan',v_plan_id,'allow','platform_superadmin',p_reason,
    jsonb_build_object('version_id',v_version_id,'version',v_version,'status',p_status,'is_public',p_is_public,'is_qa_only',p_is_qa_only,'quote_only',p_quote_only));
  RETURN jsonb_build_object('plan_id',v_plan_id,'version_id',v_version_id,'version',v_version,'status',p_status);
END
$function$;

CREATE OR REPLACE FUNCTION public.operate_tenant_subscription(
  p_organization_id uuid, p_operation text, p_plan_version_id uuid,
  p_billing_cycle text, p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, auth SET row_security = off
AS $function$
DECLARE actor uuid:=auth.uid(); current_sub public.platform_subscriptions%ROWTYPE;
  target_version uuid; next_status text; next_cycle text; next_renewal timestamptz;
  plan_code text; seat_limit integer; new_id uuid; actor_allowed boolean;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
  actor_allowed:=public.is_platform_superadmin() OR public.has_organization_role(p_organization_id,ARRAY['owner']) OR EXISTS(
    SELECT 1 FROM public.platform_access_grants g WHERE g.organization_id=p_organization_id AND g.user_id=actor
      AND g.status='active' AND g.module_key='administration' AND 'billing' = ANY(COALESCE(g.action_keys,'{}'::text[]))
      AND g.suspended_at IS NULL AND g.archived_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
  );
  IF NOT actor_allowed THEN RAISE EXCEPTION 'SUBSCRIPTION_OPERATION_FORBIDDEN' USING ERRCODE='42501'; END IF;
  IF p_operation NOT IN ('CHANGE_PLAN','CHANGE_CYCLE','CANCEL_AT_PERIOD_END','REACTIVATE') THEN RAISE EXCEPTION 'SUBSCRIPTION_OPERATION_INVALID'; END IF;
  IF length(btrim(COALESCE(p_reason,'')))<12 THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
  PERFORM 1 FROM public.organization_admin_capacity WHERE organization_id=p_organization_id FOR UPDATE;
  SELECT * INTO current_sub FROM public.platform_subscriptions WHERE organization_id=p_organization_id AND is_current FOR UPDATE;
  IF current_sub.id IS NULL THEN RAISE EXCEPTION 'CURRENT_SUBSCRIPTION_REQUIRED'; END IF;
  target_version:=COALESCE(p_plan_version_id,current_sub.plan_version_id);
  next_cycle:=COALESCE(NULLIF(p_billing_cycle,''),current_sub.billing_cycle);
  IF next_cycle NOT IN ('monthly','annual','manual') THEN RAISE EXCEPTION 'BILLING_CYCLE_INVALID'; END IF;
  IF p_operation='CHANGE_PLAN' AND p_plan_version_id IS NULL THEN RAISE EXCEPTION 'PLAN_VERSION_REQUIRED'; END IF;
  IF p_operation='CANCEL_AT_PERIOD_END' THEN next_status:='cancel_at_period_end';
  ELSIF p_operation='REACTIVATE' THEN next_status:='active';
  ELSE next_status:=CASE WHEN current_sub.status='cancel_at_period_end' THEN 'active' ELSE current_sub.status END; END IF;
  SELECT p.code,v.included_seats INTO plan_code,seat_limit
  FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id
  WHERE v.id=target_version AND p.status='active' AND NOT p.is_qa_only
    AND (p.is_public OR public.is_platform_superadmin());
  IF plan_code IS NULL THEN RAISE EXCEPTION 'PLAN_VERSION_NOT_ASSIGNABLE'; END IF;
  next_renewal:=current_sub.renews_at;
  UPDATE public.platform_subscriptions SET is_current=false,updated_at=statement_timestamp() WHERE id=current_sub.id;
  INSERT INTO public.platform_subscriptions(organization_id,plan_version_id,billing_cycle,status,starts_at,renews_at,ends_at,cancel_at_period_end,is_current,source,reason,created_by)
  VALUES(p_organization_id,target_version,next_cycle,next_status,current_sub.starts_at,next_renewal,current_sub.ends_at,next_status='cancel_at_period_end',true,'manual_admin',p_reason,actor)
  RETURNING id INTO new_id;
  UPDATE public.organization_admin_capacity SET plan_key=plan_code,plan_version_id=target_version,billing_cycle=next_cycle,
    billing_status=CASE WHEN next_status='cancel_at_period_end' THEN 'active' ELSE next_status END,seats_limit=seat_limit,
    updated_at=statement_timestamp(),updated_by=actor WHERE organization_id=p_organization_id;
  INSERT INTO public.authorization_audit_logs(user_id,organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,metadata)
  VALUES(actor,p_organization_id,'administration',lower(p_operation),'platform_subscription',new_id,'allow',CASE WHEN public.is_platform_superadmin() THEN 'platform_superadmin' ELSE 'tenant_billing_authority' END,p_reason,
    jsonb_build_object('previous_subscription_id',current_sub.id,'previous_plan_version_id',current_sub.plan_version_id,'plan_version_id',target_version,'previous_cycle',current_sub.billing_cycle,'billing_cycle',next_cycle,'previous_status',current_sub.status,'status',next_status));
  RETURN jsonb_build_object('subscription_id',new_id,'operation',p_operation,'plan_key',plan_code,'billing_cycle',next_cycle,'status',next_status,'seats_limit',seat_limit);
END
$function$;

CREATE OR REPLACE FUNCTION public.manage_privacy_retention_policy(
  p_policy_id uuid, p_organization_id uuid, p_data_category text,
  p_legal_basis text, p_retention_months integer, p_action_after_expiry text,
  p_status text, p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, auth SET row_security = off
AS $function$
DECLARE actor uuid:=auth.uid(); result_id uuid;
BEGIN
  IF actor IS NULL OR NOT public.is_platform_superadmin() THEN RAISE EXCEPTION 'PLATFORM_FOUNDER_REQUIRED' USING ERRCODE='42501'; END IF;
  IF length(btrim(COALESCE(p_reason,'')))<12 THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
  IF p_action_after_expiry NOT IN ('review','archive','anonymize_candidate','delete_candidate') OR p_status NOT IN ('draft','active','inactive','archived') THEN RAISE EXCEPTION 'RETENTION_POLICY_INVALID'; END IF;
  INSERT INTO public.privacy_retention_policies(id,organization_id,data_category,legal_basis,retention_months,action_after_expiry,status,created_by)
  VALUES(COALESCE(p_policy_id,gen_random_uuid()),p_organization_id,btrim(p_data_category),btrim(p_legal_basis),p_retention_months,p_action_after_expiry,p_status,actor)
  ON CONFLICT (id) DO UPDATE SET organization_id=excluded.organization_id,data_category=excluded.data_category,legal_basis=excluded.legal_basis,
    retention_months=excluded.retention_months,action_after_expiry=excluded.action_after_expiry,status=excluded.status,updated_at=statement_timestamp()
  RETURNING id INTO result_id;
  INSERT INTO public.authorization_audit_logs(user_id,organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,metadata)
  VALUES(actor,p_organization_id,'administration','privacy_retention_policy_changed','privacy_retention_policy',result_id,'allow','platform_superadmin',p_reason,
    jsonb_build_object('data_category',p_data_category,'retention_months',p_retention_months,'action_after_expiry',p_action_after_expiry,'status',p_status));
  RETURN jsonb_build_object('policy_id',result_id,'status',p_status);
END
$function$;

-- A resource may legitimately predate the account and therefore have no stored
-- email.  The UI supplies the email explicitly; this wrapper establishes it
-- only after an exact, unique Auth match and then delegates every lifecycle
-- invariant to the canonical provisioning operator.
CREATE OR REPLACE FUNCTION public.provision_admin_resource_account_v2(
  p_organization_id uuid,
  p_target_user_id uuid,
  p_expected_email text,
  p_invitation_id uuid,
  p_resource_id uuid,
  p_access_record_id uuid,
  p_role text,
  p_access_type text,
  p_module_keys text[],
  p_entitlement_keys text[],
  p_scope_keys text[],
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $function$
DECLARE
  actor_id uuid := auth.uid();
  normalized_email text := lower(btrim(COALESCE(p_expected_email,'')));
  auth_email text;
  auth_verified boolean;
  resource_row public.hr_employees%ROWTYPE;
  access_row public.platform_access_grants%ROWTYPE;
  resource_email_established boolean := false;
  access_email_established boolean := false;
  result jsonb;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_AUTH_REQUIRED' USING ERRCODE='42501';
  END IF;
  IF NOT public.is_platform_superadmin()
     AND NOT public.has_organization_role(p_organization_id,ARRAY['owner','admin']) THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF normalized_email='' OR normalized_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_EMAIL_REQUIRED' USING ERRCODE='22023';
  END IF;
  SELECT lower(btrim(email)), email_confirmed_at IS NOT NULL
    INTO auth_email,auth_verified
  FROM auth.users
  WHERE id=p_target_user_id;
  IF NOT FOUND OR auth_email<>normalized_email
     OR (SELECT count(*) FROM auth.users WHERE lower(btrim(email))=normalized_email)<>1 THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_IDENTITY_NOT_UNIQUE' USING ERRCODE='42501';
  END IF;
  IF NOT auth_verified AND p_invitation_id IS NULL THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_VERIFICATION_REQUIRED' USING ERRCODE='42501';
  END IF;

  IF p_resource_id IS NOT NULL THEN
    SELECT * INTO resource_row FROM public.hr_employees WHERE id=p_resource_id FOR UPDATE;
    IF NOT FOUND OR resource_row.organization_id<>p_organization_id THEN
      RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_RESOURCE_TENANT_MISMATCH' USING ERRCODE='42501';
    END IF;
    IF COALESCE(NULLIF(lower(btrim(resource_row.professional_email)),''),NULLIF(lower(btrim(resource_row.personal_email)),'')) IS NOT NULL
       AND COALESCE(NULLIF(lower(btrim(resource_row.professional_email)),''),NULLIF(lower(btrim(resource_row.personal_email)),''))<>normalized_email THEN
      RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_RESOURCE_EMAIL_CONFLICT' USING ERRCODE='42501';
    END IF;
    IF NULLIF(btrim(resource_row.professional_email),'') IS NULL
       AND NULLIF(btrim(resource_row.personal_email),'') IS NULL THEN
      UPDATE public.hr_employees
      SET professional_email=normalized_email,updated_at=statement_timestamp(),updated_by=actor_id
      WHERE id=p_resource_id;
      resource_email_established:=true;
    END IF;
  END IF;

  IF p_access_record_id IS NOT NULL THEN
    SELECT * INTO access_row FROM public.platform_access_grants WHERE id=p_access_record_id FOR UPDATE;
    IF NOT FOUND OR access_row.organization_id<>p_organization_id THEN
      RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_ACCESS_TENANT_MISMATCH' USING ERRCODE='42501';
    END IF;
    IF NULLIF(lower(btrim(access_row.external_email)),'') IS NOT NULL
       AND lower(btrim(access_row.external_email))<>normalized_email THEN
      RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_ACCESS_EMAIL_CONFLICT' USING ERRCODE='42501';
    END IF;
    IF NULLIF(btrim(access_row.external_email),'') IS NULL THEN
      UPDATE public.platform_access_grants
      SET external_email=normalized_email,updated_at=statement_timestamp()
      WHERE id=p_access_record_id;
      access_email_established:=true;
    END IF;
  END IF;

  result:=public.provision_admin_resource_account(
    p_organization_id,p_target_user_id,p_invitation_id,p_resource_id,p_access_record_id,
    p_role,p_access_type,p_module_keys,p_entitlement_keys,p_scope_keys,
    p_starts_at,p_ends_at,p_reason
  );

  IF resource_email_established OR access_email_established THEN
    INSERT INTO public.authorization_audit_logs(
      user_id,target_user_id,organization_id,module_key,submodule_key,action_key,
      resource_type,resource_id,decision,reason,decision_source,metadata
    ) VALUES (
      actor_id,p_target_user_id,p_organization_id,'administration','identities',
      'resource_identity_email_established',
      CASE WHEN p_resource_id IS NOT NULL THEN 'hr_employee' ELSE 'platform_access_grant' END,
      COALESCE(p_resource_id,p_access_record_id),'allow',btrim(p_reason),
      CASE WHEN public.is_platform_superadmin() THEN 'platform_superadmin' ELSE 'membership_role' END,
      jsonb_build_object('resource_id',p_resource_id,'access_record_id',p_access_record_id,
        'resource_email_established',resource_email_established,
        'access_email_established',access_email_established)
    );
  END IF;
  RETURN result || jsonb_build_object(
    'resource_email_established',resource_email_established,
    'access_email_established',access_email_established
  );
END
$function$;

DO $seed$
DECLARE founder uuid; plan_row record; demo_org uuid; demo_org_count integer;
  demo_version uuid; demo_current uuid; demo_current_is_qa boolean;
BEGIN
  SELECT user_id INTO founder FROM public.platform_superadmins
  WHERE status='active' AND suspended_at IS NULL AND revoked_at IS NULL
    AND starts_at<=statement_timestamp() AND (ends_at IS NULL OR ends_at>statement_timestamp())
  ORDER BY starts_at LIMIT 1;
  IF founder IS NULL THEN RAISE EXCEPTION 'ACTIVE_PLATFORM_FOUNDER_REQUIRED_FOR_CATALOG_SEED'; END IF;
  FOR plan_row IN SELECT * FROM (VALUES
    ('solo','Solo','Pour piloter son activité en autonomie.',14.90::numeric,false,10,1),
    ('pro','Pro','Pour les équipes qui structurent leurs opérations.',24.90::numeric,false,20,5),
    ('business-360','Business 360','Pilotage transverse pour les organisations en croissance.',39.90::numeric,false,30,15),
    ('enterprise','Enterprise','Gouvernance et accompagnement sur mesure.',NULL::numeric,true,40,25)
  ) AS catalog(code,name,description,monthly,quote_only,display_order,seats)
  LOOP
    INSERT INTO public.platform_plans(code,name,description,status,featured,display_order,is_public,is_qa_only,self_service_enabled,quote_only,created_by)
    VALUES(plan_row.code,plan_row.name,plan_row.description,'active',plan_row.code='business-360',plan_row.display_order,true,false,NOT plan_row.quote_only,plan_row.quote_only,founder)
    ON CONFLICT (code) DO UPDATE SET name=excluded.name,description=excluded.description,status='active',display_order=excluded.display_order,
      is_public=true,is_qa_only=false,self_service_enabled=excluded.self_service_enabled,quote_only=excluded.quote_only,updated_at=statement_timestamp();
    IF NOT EXISTS(SELECT 1 FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id WHERE p.code=plan_row.code AND v.effective_to IS NULL) THEN
      INSERT INTO public.platform_plan_versions(plan_id,version,currency,price_monthly,price_annual,included_seats,trial_days,entitlements,quotas,benefits,created_by)
      SELECT p.id,1,'EUR',plan_row.monthly,NULL,plan_row.seats,15,'[]'::jsonb,'{}'::jsonb,
        jsonb_build_array('Accès aux modules inclus','Gestion sécurisée des utilisateurs','Support ONEPILOT'),founder
      FROM public.platform_plans p WHERE p.code=plan_row.code;
    END IF;
  END LOOP;

  -- DEV acceptance invariant: replace only an absent or explicit QA fixture
  -- subscription for the uniquely named OnePilot Demo tenant. A real commercial
  -- subscription is never overwritten by this seed.
  SELECT count(*), min(id::text)::uuid INTO demo_org_count, demo_org
  FROM public.organizations WHERE name='OnePilot Demo';
  IF demo_org_count=1 THEN
    SELECT v.id INTO demo_version
    FROM public.platform_plan_versions v
    JOIN public.platform_plans p ON p.id=v.plan_id
    WHERE p.code='business-360' AND p.status='active' AND v.effective_to IS NULL;

    SELECT s.id,p.is_qa_only INTO demo_current,demo_current_is_qa
    FROM public.platform_subscriptions s
    JOIN public.platform_plan_versions v ON v.id=s.plan_version_id
    JOIN public.platform_plans p ON p.id=v.plan_id
    WHERE s.organization_id=demo_org AND s.is_current
    FOR UPDATE OF s;

    IF demo_current IS NULL OR demo_current_is_qa THEN
      UPDATE public.platform_subscriptions
      SET is_current=false,updated_at=statement_timestamp()
      WHERE id=demo_current;

      INSERT INTO public.platform_subscriptions(
        organization_id,plan_version_id,billing_cycle,status,starts_at,renews_at,
        cancel_at_period_end,is_current,source,reason,created_by
      ) VALUES (
        demo_org,demo_version,'monthly','active',statement_timestamp(),
        statement_timestamp()+interval '1 month',false,true,'migration',
        'Initialisation commerciale DEV OnePilot Demo',founder
      );

      INSERT INTO public.organization_admin_capacity(
        organization_id,plan_key,plan_version_id,billing_cycle,billing_status,
        seats_limit,subscription_starts_at,current_period_end,updated_at,updated_by
      )
      SELECT demo_org,'business-360',demo_version,'monthly','active',v.included_seats,
        statement_timestamp(),statement_timestamp()+interval '1 month',statement_timestamp(),founder
      FROM public.platform_plan_versions v WHERE v.id=demo_version
      ON CONFLICT (organization_id) DO UPDATE SET
        plan_key=excluded.plan_key,plan_version_id=excluded.plan_version_id,
        billing_cycle=excluded.billing_cycle,billing_status=excluded.billing_status,
        seats_limit=excluded.seats_limit,subscription_starts_at=excluded.subscription_starts_at,
        current_period_end=excluded.current_period_end,updated_at=excluded.updated_at,
        updated_by=excluded.updated_by;

      INSERT INTO public.authorization_audit_logs(
        user_id,organization_id,module_key,action_key,resource_type,resource_id,
        decision,decision_source,reason,metadata
      ) VALUES (
        founder,demo_org,'administration','subscription_assigned',
        'platform_subscription',demo_org,'allow','platform_superadmin',
        'Initialisation commerciale DEV OnePilot Demo',
        jsonb_build_object('plan_code','business-360','billing_cycle','monthly',
          'replaced_qa_subscription',COALESCE(demo_current_is_qa,false))
      );
    END IF;
  END IF;

  INSERT INTO public.privacy_retention_policies(organization_id,data_category,legal_basis,retention_months,action_after_expiry,status,created_by)
  VALUES
    (NULL,'Compte et profil','Exécution du contrat et intérêt légitime',60,'review','active',founder),
    (NULL,'Journal d’audit','Sécurité, preuve et obligation légale',120,'archive','active',founder),
    (NULL,'Invitations','Exécution des mesures précontractuelles',12,'review','active',founder),
    (NULL,'Demandes de confidentialité','Obligation légale',72,'archive','active',founder)
  ON CONFLICT (organization_id,data_category) DO NOTHING;
END
$seed$;

REVOKE ALL ON FUNCTION public.get_public_plan_catalog() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.manage_platform_plan_v2(uuid,text,text,text,text,text,numeric,numeric,integer,integer,jsonb,jsonb,jsonb,boolean,integer,boolean,boolean,boolean,boolean,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.operate_tenant_subscription(uuid,text,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.manage_privacy_retention_policy(uuid,uuid,text,text,integer,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.provision_admin_resource_account_v2(uuid,uuid,text,uuid,uuid,uuid,text,text,text[],text[],text[],timestamptz,timestamptz,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_public_plan_catalog() TO authenticated;
GRANT EXECUTE ON FUNCTION public.manage_platform_plan_v2(uuid,text,text,text,text,text,numeric,numeric,integer,integer,jsonb,jsonb,jsonb,boolean,integer,boolean,boolean,boolean,boolean,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.operate_tenant_subscription(uuid,text,uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.manage_privacy_retention_policy(uuid,uuid,text,text,integer,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.provision_admin_resource_account_v2(uuid,uuid,text,uuid,uuid,uuid,text,text,text[],text[],text[],timestamptz,timestamptz,text) TO authenticated;

COMMENT ON TABLE public.privacy_retention_policies IS 'Founder-managed retention rules; no automatic purge is performed.';
COMMENT ON FUNCTION public.operate_tenant_subscription(uuid,text,uuid,text,text) IS 'Tenant-scoped subscription business lifecycle independent from Stripe; every mutation is versioned and audited.';
COMMENT ON FUNCTION public.provision_admin_resource_account_v2(uuid,uuid,text,uuid,uuid,uuid,text,text,text[],text[],text[],timestamptz,timestamptz,text) IS 'Establishes a missing resource/access email only after one exact Auth identity match, then delegates tenant-scoped provisioning to the canonical operator.';
COMMIT;
