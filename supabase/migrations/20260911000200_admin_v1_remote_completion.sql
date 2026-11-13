BEGIN;

DO $gate$
BEGIN
  IF to_regclass('public.organization_members') IS NULL
     OR to_regclass('public.platform_access_grants') IS NULL
     OR to_regclass('public.authorization_audit_logs') IS NULL
     OR to_regprocedure('public.is_platform_superadmin()') IS NULL
     OR to_regprocedure('public.has_organization_role(uuid,text[])') IS NULL THEN
    RAISE EXCEPTION 'ADMIN_V1_REMOTE_COMPLETION_PREREQUISITE_MISSING';
  END IF;
END
$gate$;

ALTER TABLE public.organization_members
  ADD COLUMN IF NOT EXISTS access_type text NOT NULL DEFAULT 'internal',
  ADD COLUMN IF NOT EXISTS module_keys text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS entitlement_keys text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS scope_keys text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS justification text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.organization_members
  DROP CONSTRAINT IF EXISTS organization_members_access_type_check;

ALTER TABLE public.organization_members
  ADD CONSTRAINT organization_members_access_type_check CHECK (
    access_type IN (
      'subscription', 'trial', 'free', 'promotion', 'pilot', 'partner',
      'internal', 'exceptional', 'external_client', 'external_supplier',
      'subcontractor'
    )
  );

ALTER TABLE public.platform_access_grants
  ADD COLUMN IF NOT EXISTS access_type text NOT NULL DEFAULT 'exceptional';

ALTER TABLE public.platform_access_grants
  DROP CONSTRAINT IF EXISTS platform_access_grants_access_type_check;

ALTER TABLE public.platform_access_grants
  ADD CONSTRAINT platform_access_grants_access_type_check CHECK (
    access_type IN (
      'subscription', 'trial', 'free', 'promotion', 'pilot', 'partner',
      'internal', 'exceptional', 'external_client', 'external_supplier',
      'subcontractor'
    )
  );

CREATE INDEX IF NOT EXISTS organization_members_admin_lifecycle_idx
  ON public.organization_members (organization_id, status, ends_at, user_id);

CREATE INDEX IF NOT EXISTS platform_access_grants_admin_lifecycle_idx
  ON public.platform_access_grants (organization_id, status, ends_at, user_id);

CREATE TABLE IF NOT EXISTS public.admin_user_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  first_name text,
  last_name text,
  intended_role text NOT NULL,
  access_type text NOT NULL DEFAULT 'internal',
  module_keys text[] NOT NULL DEFAULT ARRAY[]::text[],
  entitlement_keys text[] NOT NULL DEFAULT ARRAY[]::text[],
  scope_keys text[] NOT NULL DEFAULT ARRAY[]::text[],
  starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  ends_at timestamptz,
  status text NOT NULL DEFAULT 'pending',
  invited_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  invited_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  reason text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (statement_timestamp() + interval '7 days'),
  sent_at timestamptz,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  CONSTRAINT admin_user_invitations_email_check CHECK (email = lower(btrim(email)) AND position('@' IN email) > 1),
  CONSTRAINT admin_user_invitations_role_check CHECK (intended_role IN (
    'owner', 'admin', 'direction', 'project_director', 'project_manager', 'manager',
    'rh', 'hr', 'member', 'reader', 'external_client', 'external_supplier'
  )),
  CONSTRAINT admin_user_invitations_access_type_check CHECK (access_type IN (
    'subscription', 'trial', 'free', 'promotion', 'pilot', 'partner', 'internal',
    'exceptional', 'external_client', 'external_supplier', 'subcontractor'
  )),
  CONSTRAINT admin_user_invitations_status_check CHECK (status IN ('pending', 'sent', 'accepted', 'expired', 'revoked', 'failed')),
  CONSTRAINT admin_user_invitations_dates_check CHECK (ends_at IS NULL OR ends_at > starts_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS admin_user_invitations_open_email_idx
  ON public.admin_user_invitations (organization_id, lower(email))
  WHERE status IN ('pending', 'sent');
CREATE INDEX IF NOT EXISTS admin_user_invitations_status_idx
  ON public.admin_user_invitations (organization_id, status, expires_at);

ALTER TABLE public.admin_user_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_user_invitations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_user_invitations_admin_select ON public.admin_user_invitations;
CREATE POLICY admin_user_invitations_admin_select ON public.admin_user_invitations
FOR SELECT TO authenticated
USING (
  public.is_platform_superadmin()
  OR public.has_organization_role(organization_id, ARRAY['owner', 'admin'])
);
REVOKE ALL ON public.admin_user_invitations FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.admin_user_invitations TO authenticated;

CREATE OR REPLACE FUNCTION public.operate_admin_user_access(
  p_organization_id uuid,
  p_target_user_id uuid,
  p_source_type text,
  p_operation text,
  p_reason text,
  p_grant_id uuid DEFAULT NULL,
  p_role text DEFAULT NULL,
  p_access_type text DEFAULT NULL,
  p_module_key text DEFAULT NULL,
  p_module_keys text[] DEFAULT NULL,
  p_entitlement_keys text[] DEFAULT NULL,
  p_scope_keys text[] DEFAULT NULL,
  p_access_level text DEFAULT NULL,
  p_can_export boolean DEFAULT NULL,
  p_can_share boolean DEFAULT NULL,
  p_starts_at timestamptz DEFAULT NULL,
  p_ends_at timestamptz DEFAULT NULL,
  p_clear_ends_at boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $function$
DECLARE
  actor_id uuid := auth.uid();
  source_name text := lower(btrim(COALESCE(p_source_type, '')));
  operation_name text := upper(btrim(COALESCE(p_operation, '')));
  reason_text text := btrim(COALESCE(p_reason, ''));
  normalized_role text := lower(btrim(COALESCE(p_role, '')));
  normalized_access_type text := lower(btrim(COALESCE(p_access_type, '')));
  actor_is_platform_admin boolean;
  actor_is_owner boolean;
  previous_state jsonb;
  resulting_state jsonb;
  target_grant public.platform_access_grants%ROWTYPE;
  target_membership public.organization_members%ROWTYPE;
  created_grant public.platform_access_grants%ROWTYPE;
  audit_resource_id uuid;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'ADMIN_V1_OPERATOR_AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_organization_id IS NULL OR p_target_user_id IS NULL THEN
    RAISE EXCEPTION 'ADMIN_V1_OPERATOR_TARGET_REQUIRED' USING ERRCODE = '22023';
  END IF;
  IF source_name NOT IN ('membership', 'grant') THEN
    RAISE EXCEPTION 'ADMIN_V1_OPERATOR_INVALID_SOURCE' USING ERRCODE = '22023';
  END IF;
  IF operation_name NOT IN (
    'VIEW_ACCESS', 'MODIFY_ACCESS', 'MODIFY_MEMBERSHIP_ACCESS',
    'SUSPEND_ACCESS', 'REACTIVATE_ACCESS', 'CREATE_MANUAL_ACCESS'
  ) THEN
    RAISE EXCEPTION 'ADMIN_V1_OPERATOR_INVALID_OPERATION' USING ERRCODE = '22023';
  END IF;
  IF operation_name <> 'VIEW_ACCESS' AND length(reason_text) < 12 THEN
    RAISE EXCEPTION 'ADMIN_V1_OPERATOR_REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  actor_is_platform_admin := public.is_platform_superadmin();
  actor_is_owner := public.has_organization_role(p_organization_id, ARRAY['owner']);
  IF NOT actor_is_platform_admin
     AND NOT public.has_organization_role(p_organization_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'ADMIN_V1_OPERATOR_FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  IF source_name = 'membership' THEN
    IF operation_name = 'CREATE_MANUAL_ACCESS' THEN
      RAISE EXCEPTION 'ADMIN_V1_OPERATOR_SOURCE_OPERATION_MISMATCH' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO target_membership
    FROM public.organization_members
    WHERE organization_id = p_organization_id AND user_id = p_target_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ADMIN_V1_OPERATOR_MEMBERSHIP_NOT_FOUND' USING ERRCODE = 'P0002';
    END IF;
    IF NOT actor_is_platform_admin AND NOT actor_is_owner
       AND (target_membership.role = 'owner' OR normalized_role = 'owner') THEN
      RAISE EXCEPTION 'ADMIN_V1_OPERATOR_OWNER_PROTECTED' USING ERRCODE = '42501';
    END IF;
    IF operation_name = 'SUSPEND_ACCESS'
       AND target_membership.role = 'owner'
       AND (
         SELECT count(*)
         FROM public.organization_members AS owner_membership
         WHERE owner_membership.organization_id = p_organization_id
           AND owner_membership.role = 'owner'
           AND owner_membership.status = 'active'
           AND owner_membership.suspended_at IS NULL
           AND owner_membership.revoked_at IS NULL
           AND owner_membership.starts_at <= statement_timestamp()
           AND (owner_membership.ends_at IS NULL OR owner_membership.ends_at > statement_timestamp())
       ) <= 1 THEN
      RAISE EXCEPTION 'ADMIN_V1_OPERATOR_LAST_OWNER_PROTECTED' USING ERRCODE = '42501';
    END IF;

    previous_state := to_jsonb(target_membership);
    IF operation_name IN ('MODIFY_ACCESS', 'MODIFY_MEMBERSHIP_ACCESS') THEN
      IF normalized_role <> '' AND normalized_role NOT IN (
        'owner', 'admin', 'direction', 'project_director', 'project_manager',
        'manager', 'rh', 'hr', 'member', 'reader', 'external_client',
        'external_supplier'
      ) THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_INVALID_ROLE' USING ERRCODE = '22023';
      END IF;
      IF normalized_access_type <> '' AND normalized_access_type NOT IN (
        'subscription', 'trial', 'free', 'promotion', 'pilot', 'partner',
        'internal', 'exceptional', 'external_client', 'external_supplier',
        'subcontractor'
      ) THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_INVALID_ACCESS_TYPE' USING ERRCODE = '22023';
      END IF;
      UPDATE public.organization_members
      SET role = CASE WHEN normalized_role = '' THEN role ELSE normalized_role END,
          access_type = CASE WHEN normalized_access_type = '' THEN access_type ELSE normalized_access_type END,
          module_keys = COALESCE(p_module_keys, module_keys),
          entitlement_keys = COALESCE(p_entitlement_keys, entitlement_keys),
          scope_keys = COALESCE(p_scope_keys, scope_keys),
          starts_at = COALESCE(p_starts_at, starts_at),
          ends_at = CASE WHEN p_clear_ends_at THEN NULL ELSE COALESCE(p_ends_at, ends_at) END,
          justification = reason_text,
          updated_at = statement_timestamp(),
          updated_by = actor_id
      WHERE organization_id = p_organization_id AND user_id = p_target_user_id
      RETURNING * INTO target_membership;
    ELSIF operation_name = 'SUSPEND_ACCESS' THEN
      IF target_membership.status = 'suspended' THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_ALREADY_SUSPENDED' USING ERRCODE = '22023';
      END IF;
      UPDATE public.organization_members
      SET status = 'suspended', suspended_at = statement_timestamp(), justification = reason_text,
          updated_at = statement_timestamp(), updated_by = actor_id
      WHERE organization_id = p_organization_id AND user_id = p_target_user_id
      RETURNING * INTO target_membership;
    ELSIF operation_name = 'REACTIVATE_ACCESS' THEN
      IF target_membership.status <> 'suspended' THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_NOT_SUSPENDED' USING ERRCODE = '22023';
      END IF;
      UPDATE public.organization_members
      SET status = 'active', suspended_at = NULL,
          starts_at = COALESCE(p_starts_at, starts_at),
          ends_at = CASE WHEN p_clear_ends_at THEN NULL ELSE COALESCE(p_ends_at, ends_at) END,
          justification = reason_text, updated_at = statement_timestamp(), updated_by = actor_id
      WHERE organization_id = p_organization_id AND user_id = p_target_user_id
      RETURNING * INTO target_membership;
    END IF;
    resulting_state := to_jsonb(target_membership);
    audit_resource_id := p_target_user_id;
  ELSE
    IF operation_name = 'CREATE_MANUAL_ACCESS' THEN
      IF p_grant_id IS NOT NULL OR nullif(btrim(COALESCE(p_module_key, '')), '') IS NULL THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_MANUAL_ACCESS_INPUT_REQUIRED' USING ERRCODE = '22023';
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM public.organization_members
        WHERE organization_id = p_organization_id AND user_id = p_target_user_id
      ) THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_MEMBERSHIP_REQUIRED' USING ERRCODE = '42501';
      END IF;
      INSERT INTO public.platform_access_grants (
        organization_id, user_id, module_key, submodule_keys, action_keys,
        access_level, status, effect, can_export, can_share, starts_at, ends_at,
        access_type, granted_by, justification
      ) VALUES (
        p_organization_id, p_target_user_id, btrim(p_module_key),
        COALESCE(p_scope_keys, ARRAY[]::text[]), COALESCE(p_entitlement_keys, ARRAY[]::text[]),
        COALESCE(nullif(btrim(COALESCE(p_access_level, '')), ''), 'view'), 'active', 'allow',
        COALESCE(p_can_export, false), COALESCE(p_can_share, false),
        COALESCE(p_starts_at, statement_timestamp()), p_ends_at,
        COALESCE(nullif(normalized_access_type, ''), 'exceptional'), actor_id, reason_text
      ) RETURNING * INTO created_grant;
      target_grant := created_grant;
      previous_state := NULL;
    ELSE
      IF p_grant_id IS NULL THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_GRANT_REQUIRED' USING ERRCODE = '22023';
      END IF;
      SELECT * INTO target_grant
      FROM public.platform_access_grants
      WHERE id = p_grant_id
        AND organization_id = p_organization_id
        AND user_id = p_target_user_id
      FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'ADMIN_V1_OPERATOR_GRANT_NOT_FOUND' USING ERRCODE = 'P0002';
      END IF;
      previous_state := to_jsonb(target_grant);
      IF operation_name = 'MODIFY_ACCESS' THEN
        UPDATE public.platform_access_grants
        SET access_type = CASE WHEN normalized_access_type = '' THEN access_type ELSE normalized_access_type END,
            access_level = COALESCE(nullif(btrim(COALESCE(p_access_level, '')), ''), access_level),
            submodule_keys = COALESCE(p_scope_keys, submodule_keys),
            action_keys = COALESCE(p_entitlement_keys, action_keys),
            can_export = COALESCE(p_can_export, can_export),
            can_share = COALESCE(p_can_share, can_share),
            starts_at = COALESCE(p_starts_at, starts_at),
            ends_at = CASE WHEN p_clear_ends_at THEN NULL ELSE COALESCE(p_ends_at, ends_at) END,
            justification = reason_text, updated_at = statement_timestamp()
        WHERE id = p_grant_id RETURNING * INTO target_grant;
      ELSIF operation_name = 'SUSPEND_ACCESS' THEN
        IF target_grant.status = 'suspended' THEN
          RAISE EXCEPTION 'ADMIN_V1_OPERATOR_ALREADY_SUSPENDED' USING ERRCODE = '22023';
        END IF;
        UPDATE public.platform_access_grants
        SET status = 'suspended', suspended_at = statement_timestamp(),
            justification = reason_text, updated_at = statement_timestamp()
        WHERE id = p_grant_id RETURNING * INTO target_grant;
      ELSIF operation_name = 'REACTIVATE_ACCESS' THEN
        IF target_grant.status <> 'suspended' THEN
          RAISE EXCEPTION 'ADMIN_V1_OPERATOR_NOT_SUSPENDED' USING ERRCODE = '22023';
        END IF;
        UPDATE public.platform_access_grants
        SET status = 'active', suspended_at = NULL,
            starts_at = COALESCE(p_starts_at, starts_at),
            ends_at = CASE WHEN p_clear_ends_at THEN NULL ELSE COALESCE(p_ends_at, ends_at) END,
            justification = reason_text, updated_at = statement_timestamp()
        WHERE id = p_grant_id RETURNING * INTO target_grant;
      END IF;
    END IF;
    resulting_state := to_jsonb(target_grant);
    audit_resource_id := target_grant.id;
  END IF;

  IF operation_name <> 'VIEW_ACCESS' THEN
    INSERT INTO public.authorization_audit_logs (
      user_id, target_user_id, organization_id, module_key, submodule_key,
      action_key, resource_type, resource_id, decision, reason,
      decision_source, request_id, session_id, metadata
    ) VALUES (
      actor_id, p_target_user_id, p_organization_id, 'administration', 'access',
      lower(operation_name), 'admin_' || source_name, audit_resource_id, 'allow', reason_text,
      CASE WHEN actor_is_platform_admin THEN 'platform_superadmin' ELSE 'membership_role' END,
      NULLIF(current_setting('request.header.x-request-id', true), ''),
      NULLIF(current_setting('request.jwt.claim.session_id', true), ''),
      jsonb_build_object('source_type', source_name, 'previous', previous_state, 'new', resulting_state)
    );
  END IF;

  RETURN jsonb_build_object(
    'source_type', source_name,
    'operation', operation_name,
    'organization_id', p_organization_id,
    'target_user_id', p_target_user_id,
    'resource_id', audit_resource_id,
    'state', resulting_state
  );
END
$function$;

CREATE OR REPLACE FUNCTION public.prepare_admin_user_invitation(
  p_organization_id uuid,
  p_email text,
  p_first_name text,
  p_last_name text,
  p_role text,
  p_access_type text,
  p_module_keys text[],
  p_entitlement_keys text[],
  p_scope_keys text[],
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $function$
DECLARE
  actor_id uuid := auth.uid();
  invitation_id uuid;
  normalized_email text := lower(btrim(COALESCE(p_email, '')));
  normalized_role text := lower(btrim(COALESCE(p_role, '')));
  normalized_access_type text := lower(btrim(COALESCE(p_access_type, '')));
  actor_is_platform_admin boolean;
  actor_is_owner boolean;
BEGIN
  IF actor_id IS NULL THEN RAISE EXCEPTION 'ADMIN_V1_INVITE_AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
  actor_is_platform_admin := public.is_platform_superadmin();
  actor_is_owner := public.has_organization_role(p_organization_id, ARRAY['owner']);
  IF NOT actor_is_platform_admin AND NOT public.has_organization_role(p_organization_id, ARRAY['owner','admin']) THEN
    RAISE EXCEPTION 'ADMIN_V1_INVITE_FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF position('@' IN normalized_email) <= 1 OR length(btrim(COALESCE(p_reason,''))) < 12 THEN
    RAISE EXCEPTION 'ADMIN_V1_INVITE_INPUT_REQUIRED' USING ERRCODE='22023';
  END IF;
  IF normalized_role NOT IN ('owner','admin','direction','project_director','project_manager','manager','rh','hr','member','reader','external_client','external_supplier') THEN
    RAISE EXCEPTION 'ADMIN_V1_INVITE_INVALID_ROLE' USING ERRCODE='22023';
  END IF;
  IF normalized_role='owner' AND NOT actor_is_platform_admin AND NOT actor_is_owner THEN
    RAISE EXCEPTION 'ADMIN_V1_INVITE_OWNER_FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF normalized_access_type NOT IN ('subscription','trial','free','promotion','pilot','partner','internal','exceptional','external_client','external_supplier','subcontractor') THEN
    RAISE EXCEPTION 'ADMIN_V1_INVITE_INVALID_ACCESS_TYPE' USING ERRCODE='22023';
  END IF;

  INSERT INTO public.admin_user_invitations (
    organization_id,email,first_name,last_name,intended_role,access_type,module_keys,
    entitlement_keys,scope_keys,starts_at,ends_at,invited_by,reason
  ) VALUES (
    p_organization_id,normalized_email,nullif(btrim(COALESCE(p_first_name,'')),''),
    nullif(btrim(COALESCE(p_last_name,'')),''),normalized_role,normalized_access_type,
    COALESCE(p_module_keys,ARRAY[]::text[]),COALESCE(p_entitlement_keys,ARRAY[]::text[]),
    COALESCE(p_scope_keys,ARRAY[]::text[]),COALESCE(p_starts_at,statement_timestamp()),
    p_ends_at,actor_id,btrim(p_reason)
  ) RETURNING id INTO invitation_id;

  INSERT INTO public.authorization_audit_logs (
    user_id,organization_id,module_key,submodule_key,action_key,resource_type,
    resource_id,decision,reason,decision_source,metadata
  ) VALUES (
    actor_id,p_organization_id,'administration','users','prepare_invitation',
    'admin_user_invitation',invitation_id,'allow',btrim(p_reason),
    CASE WHEN actor_is_platform_admin THEN 'platform_superadmin' ELSE 'membership_role' END,
    jsonb_build_object('email_domain',split_part(normalized_email,'@',2),'role',normalized_role,'access_type',normalized_access_type)
  );
  RETURN invitation_id;
END
$function$;

CREATE OR REPLACE FUNCTION public.finalize_admin_user_invitation(
  p_invitation_id uuid,
  p_invited_user_id uuid,
  p_outcome text,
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
  invitation_row public.admin_user_invitations%ROWTYPE;
  outcome_name text := lower(btrim(COALESCE(p_outcome,'')));
  actor_is_platform_admin boolean;
BEGIN
  IF actor_id IS NULL THEN RAISE EXCEPTION 'ADMIN_V1_INVITE_AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
  SELECT * INTO invitation_row FROM public.admin_user_invitations WHERE id=p_invitation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ADMIN_V1_INVITE_NOT_FOUND' USING ERRCODE='P0002'; END IF;
  actor_is_platform_admin := public.is_platform_superadmin();
  IF NOT actor_is_platform_admin AND NOT public.has_organization_role(invitation_row.organization_id,ARRAY['owner','admin']) THEN
    RAISE EXCEPTION 'ADMIN_V1_INVITE_FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF outcome_name NOT IN ('sent','failed','revoked') OR length(btrim(COALESCE(p_reason,''))) < 12 THEN
    RAISE EXCEPTION 'ADMIN_V1_INVITE_FINALIZE_INPUT_REQUIRED' USING ERRCODE='22023';
  END IF;
  IF outcome_name='sent' AND p_invited_user_id IS NULL THEN
    RAISE EXCEPTION 'ADMIN_V1_INVITE_USER_REQUIRED' USING ERRCODE='22023';
  END IF;

  IF outcome_name='sent' THEN
    IF EXISTS (
      SELECT 1 FROM public.organization_members
      WHERE organization_id=invitation_row.organization_id AND user_id=p_invited_user_id
    ) THEN
      RAISE EXCEPTION 'ADMIN_V1_INVITE_MEMBERSHIP_CONFLICT' USING ERRCODE='23505';
    END IF;
    INSERT INTO public.organization_members (
      organization_id,user_id,role,status,starts_at,ends_at,access_type,module_keys,
      entitlement_keys,scope_keys,justification,updated_by
    ) VALUES (
      invitation_row.organization_id,p_invited_user_id,invitation_row.intended_role,'active',
      invitation_row.starts_at,invitation_row.ends_at,invitation_row.access_type,
      invitation_row.module_keys,invitation_row.entitlement_keys,invitation_row.scope_keys,
      invitation_row.reason,actor_id
    );
  END IF;

  UPDATE public.admin_user_invitations
  SET status=outcome_name, invited_user_id=COALESCE(p_invited_user_id,invited_user_id),
      sent_at=CASE WHEN outcome_name='sent' THEN statement_timestamp() ELSE sent_at END,
      revoked_at=CASE WHEN outcome_name='revoked' THEN statement_timestamp() ELSE revoked_at END,
      updated_at=statement_timestamp()
  WHERE id=p_invitation_id RETURNING * INTO invitation_row;

  INSERT INTO public.authorization_audit_logs (
    user_id,target_user_id,organization_id,module_key,submodule_key,action_key,
    resource_type,resource_id,decision,reason,decision_source,metadata
  ) VALUES (
    actor_id,p_invited_user_id,invitation_row.organization_id,'administration','users',
    'invitation_'||outcome_name,'admin_user_invitation',invitation_row.id,
    CASE WHEN outcome_name='failed' THEN 'deny' ELSE 'allow' END,btrim(p_reason),
    CASE WHEN actor_is_platform_admin THEN 'platform_superadmin' ELSE 'membership_role' END,
    jsonb_build_object('status',outcome_name,'role',invitation_row.intended_role,'access_type',invitation_row.access_type)
  );
  RETURN to_jsonb(invitation_row) - 'email';
END
$function$;

CREATE OR REPLACE FUNCTION public.record_admin_auth_event(
  p_organization_id uuid,
  p_target_user_id uuid,
  p_action text,
  p_reason text,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $function$
DECLARE
  actor_id uuid := auth.uid();
  event_id uuid;
  action_name text := lower(btrim(COALESCE(p_action,'')));
  actor_is_platform_admin boolean;
BEGIN
  IF actor_id IS NULL THEN RAISE EXCEPTION 'ADMIN_V1_AUTH_EVENT_AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
  actor_is_platform_admin := public.is_platform_superadmin();
  IF NOT actor_is_platform_admin AND NOT public.has_organization_role(p_organization_id,ARRAY['owner','admin']) THEN
    RAISE EXCEPTION 'ADMIN_V1_AUTH_EVENT_FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF action_name NOT IN ('invitation_resent','password_reset_initiated','own_sessions_revoked','user_directory_read')
     OR length(btrim(COALESCE(p_reason,''))) < 12 THEN
    RAISE EXCEPTION 'ADMIN_V1_AUTH_EVENT_INVALID' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.authorization_audit_logs (
    user_id,target_user_id,organization_id,module_key,submodule_key,action_key,
    resource_type,resource_id,decision,reason,decision_source,metadata
  ) VALUES (
    actor_id,p_target_user_id,p_organization_id,'administration','auth',action_name,
    'auth_user',p_target_user_id,'allow',btrim(p_reason),
    CASE WHEN actor_is_platform_admin THEN 'platform_superadmin' ELSE 'membership_role' END,
    COALESCE(p_metadata,'{}'::jsonb) - ARRAY['token','password','secret','code']
  ) RETURNING id INTO event_id;
  RETURN event_id;
END
$function$;

REVOKE ALL ON FUNCTION public.operate_admin_user_access(
  uuid, uuid, text, text, text, uuid, text, text, text, text[], text[], text[],
  text, boolean, boolean, timestamptz, timestamptz, boolean
) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.operate_admin_user_access(
  uuid, uuid, text, text, text, uuid, text, text, text, text[], text[], text[],
  text, boolean, boolean, timestamptz, timestamptz, boolean
) TO authenticated;

REVOKE ALL ON FUNCTION public.prepare_admin_user_invitation(
  uuid,text,text,text,text,text,text[],text[],text[],timestamptz,timestamptz,text
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prepare_admin_user_invitation(
  uuid,text,text,text,text,text,text[],text[],text[],timestamptz,timestamptz,text
) TO authenticated;

REVOKE ALL ON FUNCTION public.finalize_admin_user_invitation(uuid,uuid,text,text)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.finalize_admin_user_invitation(uuid,uuid,text,text)
TO authenticated;

REVOKE ALL ON FUNCTION public.record_admin_auth_event(uuid,uuid,text,text,jsonb)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_admin_auth_event(uuid,uuid,text,text,jsonb)
TO authenticated;

COMMENT ON FUNCTION public.operate_admin_user_access(
  uuid, uuid, text, text, text, uuid, text, text, text, text[], text[], text[],
  text, boolean, boolean, timestamptz, timestamptz, boolean
) IS 'Bounded, audited Admin V1 operator for membership and explicit-grant access lifecycle. It never grants Platform Superadmin and never deletes Auth identities.';

COMMIT;
