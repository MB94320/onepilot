-- Read-only DEMO evidence, before assigning a licence. The actor verdict comes
-- from the existing platform organization-contract GET with its own AAL2 check.
-- Run with psql -X -v ON_ERROR_STOP=1 -v company_slug=... -v company_name=...
--   -v owner_alias=orion-freelance.owner@demo360.example.test -f this-file.sql
WITH expected AS (
 SELECT :'company_slug'::text AS slug, :'company_name'::text AS name, :'owner_alias'::text AS owner_alias
), company AS (
 SELECT o.id,o.slug,o.name,o.owner_user_id,o.created_at
 FROM public.organizations o JOIN expected x ON o.slug=x.slug
 WHERE o.type='company'
), owner_evidence AS (
 SELECT count(*)::int AS active_owner_count,
        count(*) FILTER (WHERE m.user_id=c.owner_user_id AND u.id=c.owner_user_id
          AND lower(u.email)=x.owner_alias AND u.role='authenticated'
          AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
          AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
          AND u.raw_app_meta_data->>'p6one_demo360_bootstrap'
            ~ '^rstazhtzkfftspusooqc/[0-9a-f-]{36}/[a-z_]+$'
          AND NOT EXISTS (SELECT FROM public.platform_superadmins g WHERE g.user_id=u.id)
        )::int AS expected_active_owner_count
 FROM company c CROSS JOIN expected x
 JOIN public.organization_members m ON m.organization_id=c.id AND m.role='owner'
  AND m.status='active' AND m.starts_at<=statement_timestamp()
  AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
  AND m.suspended_at IS NULL AND m.revoked_at IS NULL
 LEFT JOIN auth.users u ON u.id=m.user_id
), creation AS (
 SELECT a.id,a.occurred_at,
        (a.resource_id=c.id AND a.target_user_id=c.owner_user_id AND a.user_id<>a.target_user_id
         AND a.session_id IS NOT NULL AND a.decision='allow' AND a.decision_source='platform_superadmin'
         AND a.metadata@>'{"type":"company","first_role":"owner","provisioning_scope":"synthetic_demo","project_ref":"rstazhtzkfftspusooqc"}'
         AND a.metadata->>'slug'=c.slug) IS TRUE AS matches
 FROM company c JOIN public.authorization_audit_logs a ON a.organization_id=c.id
 WHERE a.module_key='administration' AND a.action_key='organization_created' AND a.resource_type='organization'
), proof AS (
 SELECT count(*)::int AS creation_event_count,
        count(*) FILTER (WHERE matches)::int AS attested_creation_event_count,
        min(id::text) FILTER (WHERE matches) AS creation_event_id,
        min(occurred_at) FILTER (WHERE matches) AS creation_event_at
 FROM creation
), licence AS (
 SELECT count(*)::int AS current_licence_count
 FROM company c JOIN public.platform_subscriptions s ON s.organization_id=c.id AND s.is_current
), installed AS (
 SELECT count(*)=5 AND bool_and(md5(p.prosrc)=f.digest) AS licence_eligibility_functions_verified
 FROM (VALUES
   ('p6one_admin_organization_designation.governed_company(uuid)','fccd9f315372ca9240d3cf55406c4a27'),
   ('p6one_verified_tenant_admin.manual_licence_allowed(uuid)','4be1bff71276f81345f74a0256d6642e'),
   ('public.p6_admin_manual_subscription_targets()','829571231d1f501191c3d7e6c1d80f89'),
   ('public.p6_admin_manual_subscription_targets(boolean)','ec58081d0cc90da1c0998d2f498b22dd'),
   ('public.p6_admin_manual_subscription_lifecycle_targets()','0b4cb34320a7b453cdcc39af1e48bcc4')
 ) f(signature,digest)
 JOIN pg_catalog.pg_proc p ON p.oid=to_regprocedure(f.signature)
)
SELECT CASE
        WHEN c.id IS NULL THEN 'NOT_FOUND'
        WHEN c.name IS DISTINCT FROM x.name OR o.active_owner_count<>1 OR o.expected_active_owner_count<>1
         OR a.creation_event_count<>1 OR a.attested_creation_event_count<>1 THEN 'PERSISTENCE_MISMATCH'
        ELSE 'PERSISTENCE_VERIFIED'
       END AS state,
       x.slug, c.id AS organization_id, c.created_at,
       o.active_owner_count, o.expected_active_owner_count,
       a.creation_event_count,a.attested_creation_event_count,a.creation_event_id,a.creation_event_at,
       l.current_licence_count, g.licence_eligibility_functions_verified
FROM expected x LEFT JOIN company c ON c.slug=x.slug
CROSS JOIN owner_evidence o CROSS JOIN proof a CROSS JOIN licence l CROSS JOIN installed g;
