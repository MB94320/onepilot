-- Review-only preflight. Run the catalogue check on the approved target.
-- The session check only qualifies the current authenticated subject at AAL2.
-- The operator may supply the already authorised exact IDs via its session
-- settings p6one.preflight.tenant, .client, .project, .order and .document.
-- With no real session or tenant input, that check is explicitly unqualified.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '8s';

WITH requested(label,signature) AS (
  VALUES
    ('platform_identity','public.is_platform_superadmin()'),
    ('legacy_tenant_role','public.current_organization_role(uuid)'),
    ('legacy_tenant_membership','public.is_organization_member(uuid)'),
    ('legacy_action_decision','public.p6one_authorization_decision(uuid,text,text,text,uuid)'),
    ('legacy_action_boolean','public.p6one_authorize(uuid,text,text,text,uuid)'),
    ('verified_admin_entry','public.p6_admin_verified_tenant_role(uuid)'),
    ('verified_admin_inner','p6one_verified_tenant_admin.founder_role(uuid)'),
    ('finance_action','p6one_finance_period.scope_allowed(uuid,text,text)'),
    ('commerce_party_visibility','public.p6_commerce_party_visible(uuid,uuid,text[])'),
    ('billing_personal_draft_read','p6one_billing_drafts.get_draft(uuid,uuid)'),
    ('billing_bl_issue','p6one_billing_drafts.issue_bl(uuid,uuid,integer)'),
    ('billing_bl_accepted_read','p6one_billing_drafts.read_accepted_bl_source(uuid,text,boolean)'),
    ('billing_bdf_customer','p6one_billing_drafts.bdf_authorized_customer(uuid,jsonb)'),
    ('billing_exact_object_guard','p6one_billing_drafts.finance_billing_objects_allowed(uuid,text,uuid,uuid[],uuid[])')
), catalogue AS (
  SELECT a.label,a.signature,p.oid,p.prosecdef,
    lower(regexp_replace(coalesce(p.prosrc,''),'\s+',' ','g')) AS code
  FROM requested a
  LEFT JOIN pg_catalog.pg_proc p ON p.oid=pg_catalog.to_regprocedure(a.signature)
)
SELECT label,signature,oid IS NOT NULL AS installed,prosecdef AS security_definer,
  CASE WHEN oid IS NOT NULL THEN has_function_privilege('authenticated',oid,'EXECUTE') END AS authenticated_execute,
  CASE WHEN oid IS NOT NULL THEN has_function_privilege('anon',oid,'EXECUTE') END AS anonymous_execute,
  CASE WHEN label='legacy_tenant_role' AND oid IS NOT NULL THEN
    strpos(code,'when public.is_platform_superadmin()')>0
    AND strpos(code,'from public.organization_members')>strpos(code,'when public.is_platform_superadmin()')
  END AS platform_identity_before_membership,
  CASE WHEN label='legacy_action_decision' AND oid IS NOT NULL THEN
    strpos(code,'''source'',''platform_founder''')>0
    AND strpos(code,'g.effect=''deny''')>strpos(code,'''source'',''platform_founder''')
  END AS platform_allow_before_explicit_deny,
  CASE WHEN label IN ('verified_admin_inner','billing_exact_object_guard') AND oid IS NOT NULL
    THEN strpos(code,'require_active(true)')>0 END AS checks_active_aal2,
  CASE WHEN label IN ('billing_personal_draft_read','billing_bl_issue') AND oid IS NOT NULL
    THEN code ~ 'created_by\s*=\s*auth\.uid\(\)' END AS exact_draft_author,
  CASE WHEN label IN ('billing_bl_issue','billing_bl_accepted_read','billing_bdf_customer','billing_exact_object_guard')
    AND oid IS NOT NULL THEN strpos(code,'current_organization_role(')>0
      AND strpos(code,'p6_commerce_party_visible(')>0 END AS uses_role_and_commerce_visibility
FROM catalogue ORDER BY label;

WITH parameters AS (
  SELECT auth.uid() AS actor,
    auth.jwt()->>'aal' AS assurance,
    nullif(current_setting('p6one.preflight.tenant',true),'')::uuid AS tenant,
    nullif(current_setting('p6one.preflight.client',true),'')::uuid AS client,
    nullif(current_setting('p6one.preflight.project',true),'')::uuid AS project,
    nullif(current_setting('p6one.preflight.order',true),'')::uuid AS order_id,
    nullif(current_setting('p6one.preflight.document',true),'')::uuid AS document
), candidate_session AS (
  SELECT p.*, coalesce(current_user='authenticated' AND p.actor IS NOT NULL
    AND p.assurance='aal2' AND p.tenant IS NOT NULL,false) AS usable
  FROM parameters p
), actual_membership AS (
  SELECT count(*) AS active_count,
    CASE WHEN count(*)=1 THEN min(CASE lower(btrim(m.role::text))
      WHEN 'owner' THEN 'tenant_owner' WHEN 'tenant_owner' THEN 'tenant_owner'
      WHEN 'admin' THEN 'tenant_admin' WHEN 'tenant_admin' THEN 'tenant_admin'
      WHEN 'manager' THEN 'manager' WHEN 'user' THEN 'member'
      WHEN 'member' THEN 'member' WHEN 'external' THEN 'external' END) END AS tenant_role
  FROM candidate_session p
  JOIN public.organization_members m ON p.usable AND m.user_id=p.actor AND m.organization_id=p.tenant
  WHERE m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
    AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
), requests AS (
  SELECT p.*,r.module_key,r.permission_key,r.scope_key,r.scope_id
  FROM candidate_session p
  CROSS JOIN LATERAL (
    VALUES ('admin','ADMIN','tenant',p.tenant),
      ('finance','READ','tenant',p.tenant),
      ('finance','READ','client',p.client),
      ('finance','READ','project',p.project),
      ('finance','READ','contract',p.order_id),
      ('finance','READ','document',p.document),
      ('commerce','READ','client',p.client),
      ('commerce','READ','contract',p.order_id),
      ('projects','READ','project',p.project)
  ) AS r(module_key,permission_key,scope_key,scope_id)
  WHERE r.scope_key='tenant' OR r.scope_id IS NOT NULL
), observed AS (
  SELECT r.usable,r.module_key,r.permission_key,r.scope_key,
    count(*) FILTER (WHERE g.effect='allow' AND g.scope_id=r.scope_id) AS active_exact_allow_count,
    count(*) FILTER (WHERE g.effect='deny') AS active_deny_count
  FROM requests r
  LEFT JOIN public.canonical_access_grants g ON r.usable
     AND g.organization_id=r.tenant AND g.user_id=r.actor
     AND g.module_key=r.module_key AND g.permission_key=r.permission_key
     AND g.scope_key=r.scope_key AND (g.scope_id IS NULL OR g.scope_id=r.scope_id)
     AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
     AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
  GROUP BY r.usable,r.module_key,r.permission_key,r.scope_key
)
SELECT s.usable AS qualified_aal2_input,
  CASE WHEN s.usable THEN public.is_platform_superadmin() END AS platform_identity,
  CASE WHEN s.usable THEN public.current_organization_role(s.tenant) END AS legacy_resolved_role,
  CASE WHEN s.usable THEN m.active_count END AS active_tenant_memberships,
  m.tenant_role AS observed_actual_tenant_role,
  g.module_key,g.permission_key,g.scope_key,
  CASE WHEN s.usable THEN g.active_exact_allow_count END AS observed_exact_allow_count,
  CASE WHEN s.usable THEN g.active_deny_count END AS observed_deny_count,
  'Existing RLS governs session observation. Use the canonical authority check for access decisions.' AS observation
FROM candidate_session s CROSS JOIN actual_membership m CROSS JOIN observed g
ORDER BY g.module_key,g.permission_key,g.scope_key;

COMMIT;
