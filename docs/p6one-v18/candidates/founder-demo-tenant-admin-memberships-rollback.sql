-- Target exclusively via Supabase project rstazhtzkfftspusooqc.
-- Restores the three Membership rows if they match their recorded post-images.
-- The connector project check is required independently of the database identity checks below.
BEGIN;
SET LOCAL lock_timeout = '4s';
SET LOCAL TIME ZONE 'UTC';
SET LOCAL search_path = pg_catalog, public;

DO $migration$
DECLARE
  subject_id uuid;
  platform_before jsonb;
  outside_before jsonb;
  before_member jsonb;
  after_member jsonb;
  expected_after jsonb;
  owner_before jsonb;
  organization_before jsonb;
  target record;
  affected integer := 0;
  audit_tag constant text := 'founder-demo-membership-v43-20261202';
  from_role constant text := 'admin';
  to_role constant text := 'external';
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.organization_members'::regclass
      AND contype = 'p'
      AND pg_get_constraintdef(oid) = 'PRIMARY KEY (organization_id, user_id)'
  ) OR EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.organization_members'::regclass
      AND NOT tgisinternal AND tgenabled <> 'D'
  ) THEN
    RAISE EXCEPTION 'Founder DEMO: membership schema has drifted';
  END IF;

  SELECT p.user_id, to_jsonb(p) INTO STRICT subject_id, platform_before
  FROM public.platform_superadmins AS p
  WHERE p.governance_context = 'demo_first_founder_bootstrap'
    AND p.t0_reference = 'LOT_A_DEMO360_T0_20261122_133808_BACKUP_BC4C73D0_AVANT_BOOTSTRAP'
    AND p.status = 'active'
    AND p.starts_at = TIMESTAMPTZ '2026-11-22 13:51:06.456324+00'
    AND p.ends_at IS NULL AND p.suspended_at IS NULL AND p.revoked_at IS NULL
    AND (SELECT count(*) FROM public.platform_superadmins AS q WHERE q.user_id = p.user_id) = 1;

  IF NOT EXISTS (
    SELECT 1 FROM auth.users WHERE id = subject_id AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Founder DEMO: bootstrap account unavailable';
  END IF;

  SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.organization_id), '[]'::jsonb)
  INTO outside_before FROM public.organization_members AS m
  WHERE m.user_id = subject_id AND m.organization_id NOT IN (
    'd3600000-0000-4000-8001-000000000000'::uuid,
    'd3600000-0000-4000-8002-000000000000'::uuid,
    'd3600000-0000-4000-8003-000000000000'::uuid
  );

  FOR target IN
    SELECT * FROM (VALUES
      ('d3600000-0000-4000-8001-000000000000'::uuid, 'asteria-industries', '9f064b16952a6d4ddbd21c880122e849d4d18d252849fb70aaea265c45ca7a0d'),
      ('d3600000-0000-4000-8002-000000000000'::uuid, 'nexa-conseil', '5103b3d4fdb94c0a33c9f0f66fb07fd4c3a3ce8dcf425ff1fe81081d96a2f329'),
      ('d3600000-0000-4000-8003-000000000000'::uuid, 'orion-freelance', 'c6a53767fb4c1b2c7695f1bc93edbdb07481993614ac53bf82c6ecdc66269b31')
    ) AS targets(tenant_id, tenant_slug, identity_sha256)
    ORDER BY tenant_id
  LOOP
    SELECT to_jsonb(o), to_jsonb(owner) INTO STRICT organization_before, owner_before
    FROM public.organizations AS o
    JOIN public.organization_members AS owner
      ON owner.organization_id = o.id AND owner.user_id = o.owner_user_id
    WHERE o.id = target.tenant_id AND o.slug = target.tenant_slug
      AND o.owner_user_id <> subject_id
      AND owner.role = 'owner' AND owner.status = 'active'
      AND owner.ends_at IS NULL AND owner.suspended_at IS NULL AND owner.revoked_at IS NULL
      AND encode(sha256(convert_to(subject_id::text || '|' || o.id::text || '|' || o.owner_user_id::text, 'UTF8')), 'hex')
        = target.identity_sha256;

    SELECT to_jsonb(m) INTO STRICT before_member
    FROM public.organization_members AS m
    WHERE m.organization_id = target.tenant_id AND m.user_id = subject_id
      AND m.role = from_role AND m.status = 'active'
      AND m.created_at = TIMESTAMPTZ '2026-11-22 11:40:13.395603+00'
      AND m.starts_at = m.created_at
      AND m.ends_at IS NULL AND m.suspended_at IS NULL AND m.revoked_at IS NULL
    FOR UPDATE;

    expected_after := jsonb_set(before_member, '{role}', to_jsonb(to_role));
    IF 1 <> (
      SELECT count(*) FROM public.canonical_audit_events AS a
      WHERE a.organization_id = target.tenant_id AND a.target_id = subject_id
        AND a.action_key = 'demo.foundation.tenant_admin.grant'
        AND a.target_type = 'organization_membership' AND a.result = 'success'
        AND a.metadata->>'change_tag' = audit_tag
        AND a.metadata->>'from_role' = 'external' AND a.metadata->>'to_role' = 'admin'
        AND a.metadata->>'before_sha256' = encode(sha256(convert_to(expected_after::text, 'UTF8')), 'hex')
        AND a.metadata->>'after_sha256' = encode(sha256(convert_to(before_member::text, 'UTF8')), 'hex')
    ) THEN
      RAISE EXCEPTION 'Founder DEMO rollback: post-image drift or missing grant for %', target.tenant_slug;
    END IF;

    UPDATE public.organization_members AS m
    SET role = to_role
    WHERE m.organization_id = target.tenant_id AND m.user_id = subject_id
      AND to_jsonb(m) = before_member
    RETURNING to_jsonb(m) INTO STRICT after_member;
    IF after_member IS DISTINCT FROM expected_after THEN
      RAISE EXCEPTION 'Founder DEMO: unexpected membership diff for %', target.tenant_slug;
    END IF;

    IF organization_before IS DISTINCT FROM (
      SELECT to_jsonb(o) FROM public.organizations AS o WHERE o.id = target.tenant_id
    ) OR owner_before IS DISTINCT FROM (
      SELECT to_jsonb(m) FROM public.organization_members AS m
      WHERE m.organization_id = target.tenant_id AND m.user_id = (organization_before->>'owner_user_id')::uuid
    ) THEN
      RAISE EXCEPTION 'Founder DEMO: organization or owner changed for %', target.tenant_slug;
    END IF;

    INSERT INTO public.canonical_audit_events
      (actor_user_id, organization_id, action_key, target_type, target_id, result, metadata)
    VALUES (
      auth.uid(), target.tenant_id, 'demo.foundation.tenant_admin.rollback',
      'organization_membership', subject_id, 'success',
      jsonb_build_object(
        'change_tag', audit_tag, 'tenant_slug', target.tenant_slug, 'database_actor', current_user,
        'from_role', from_role, 'to_role', to_role,
        'before_sha256', encode(sha256(convert_to(before_member::text, 'UTF8')), 'hex'),
        'after_sha256', encode(sha256(convert_to(after_member::text, 'UTF8')), 'hex')
      )
    );
    affected := affected + 1;
  END LOOP;

  IF affected <> 3 OR platform_before IS DISTINCT FROM (
    SELECT to_jsonb(p) FROM public.platform_superadmins AS p WHERE p.user_id = subject_id
  ) OR outside_before IS DISTINCT FROM (
    SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.organization_id), '[]'::jsonb)
    FROM public.organization_members AS m
    WHERE m.user_id = subject_id AND m.organization_id NOT IN (
      'd3600000-0000-4000-8001-000000000000'::uuid,
      'd3600000-0000-4000-8002-000000000000'::uuid,
      'd3600000-0000-4000-8003-000000000000'::uuid
    )
  ) THEN
    RAISE EXCEPTION 'Founder DEMO: scope diff, expected exactly three role changes';
  END IF;
END
$migration$;

COMMIT;
