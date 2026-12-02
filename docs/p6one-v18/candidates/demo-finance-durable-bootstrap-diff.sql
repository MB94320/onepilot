-- V4.3 durable bootstrap review, dedicated DEMO only. This SELECT changes nothing.
-- A proposal row is not an entitlement. The platform grant has no object column.
-- Before an activation candidate can be written, every consumer must distinguish
-- durable bounded actors from ordinary tenant-wide actors and apply the exact
-- object boundary. Period writes, the organisation closure body and future
-- BL/BdF RPCs are part of that contract.
WITH requested(case_key,slug,actor_alias,membership,canonical_role,project_codes,proposed_margins) AS (
  VALUES
    ('orion-owner','orion-freelance','owner','owner','tenant_owner',ARRAY['PRJ-2026-002','PRJ-2026-003'],true),
    ('nexa-approver','nexa-conseil','approver','manager','manager',ARRAY['PRJ-2026-001','PRJ-2026-003'],true),
    ('asteria-approver','asteria-industries','approver','manager','manager',ARRAY['PRJ-2026-001','PRJ-2026-004'],true),
    ('asteria-writer','asteria-industries','writer','member','member',ARRAY['PRJ-2026-001','PRJ-2026-004'],false)
), actors AS (
  SELECT r.*,o.id AS tenant_id,u.id AS actor_id,m.ends_at AS membership_ends_at,
    ARRAY(SELECT permission_key FROM public.canonical_role_permissions rp
      WHERE rp.role_key=r.canonical_role AND rp.module_key='finance' ORDER BY permission_key) AS finance_role_permissions
  FROM requested r
  JOIN public.organizations o ON o.slug=r.slug
  JOIN auth.users u ON u.email=r.slug||'.'||r.actor_alias||'@demo360.example.test'
  JOIN public.organization_members m ON m.organization_id=o.id AND m.user_id=u.id
  WHERE m.role::text=r.membership AND m.status::text='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
    AND (m.starts_at IS NULL OR m.starts_at<=statement_timestamp())
    AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
    AND EXISTS (SELECT FROM auth.mfa_factors f WHERE f.user_id=u.id AND f.status='verified')
), dossier AS (
  SELECT a.case_key,p.code,p.id AS project_id,d.id AS order_id,d.third_party_id AS client_id
  FROM actors a
  JOIN public.project_projects p ON p.organization_id=a.tenant_id AND p.code=ANY(a.project_codes) AND p.archived_at IS NULL
  JOIN p6one_delivery.order_versions v ON v.organization_id=p.organization_id
    AND v.id::text=p.source_snapshot->>'order_version_id' AND v.status='PUBLISHED'
  JOIN public.commercial_documents d ON d.id=v.order_id AND d.organization_id=a.tenant_id AND d.document_type='order'
    AND d.third_party_id::text=p.source_snapshot->>'third_party_id'
    AND d.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED')
  JOIN public.external_organizations c ON c.organization_id=a.tenant_id AND c.id=d.third_party_id AND 'client'=ANY(c.roles)
), verified_scope AS (
  SELECT case_key, (array_agg(DISTINCT client_id))[1] AS client_id
  FROM dossier GROUP BY case_key
  HAVING count(*)=2 AND count(DISTINCT code)=2 AND count(DISTINCT order_id)=2 AND count(DISTINCT client_id)=1
), wanted_platform AS (
  SELECT a.*,k.submodule,ARRAY['view','create','edit']::text[] AS actions,'edit'::text AS level
  FROM actors a JOIN verified_scope s USING (case_key)
  CROSS JOIN (VALUES('finance.billing'),('finance.margins')) k(submodule)
  WHERE k.submodule='finance.billing' OR a.proposed_margins
), wanted_objects AS (
  SELECT d.case_key,'projects'::text AS module_key,'READ'::text AS action,'project'::text AS scope,d.project_id AS scope_id
    FROM dossier d JOIN verified_scope v USING (case_key)
  UNION
  SELECT d.case_key,'commerce','READ','contract',d.order_id
    FROM dossier d JOIN verified_scope v USING (case_key)
  UNION
  SELECT d.case_key,'finance',action.key,'project',d.project_id
    FROM dossier d JOIN verified_scope v USING (case_key) CROSS JOIN (VALUES('READ'),('WRITE')) action(key)
  UNION
  SELECT d.case_key,'finance',action.key,'contract',d.order_id
    FROM dossier d JOIN verified_scope v USING (case_key) CROSS JOIN (VALUES('READ'),('WRITE')) action(key)
  UNION
  SELECT v.case_key,'finance',action.key,'client',v.client_id
    FROM verified_scope v CROSS JOIN (VALUES('READ'),('WRITE')) action(key)
  UNION
  SELECT a.case_key,'documents','READ','document',d.id
    FROM actors a JOIN verified_scope v USING (case_key)
    JOIN public.platform_document_catalog d ON d.organization_id=a.tenant_id AND d.archived_at IS NULL AND d.status='approved'
    WHERE EXISTS (SELECT FROM dossier x WHERE x.case_key=a.case_key
      AND d.source_reference IN (x.project_id::text,x.order_id::text))
), platform_diff AS (
  SELECT a.case_key,a.submodule,a.level,a.actions,
    coalesce(jsonb_agg(jsonb_build_object('submodules',g.submodule_keys,'actions',g.action_keys,
      'level',g.access_level,'effect',g.effect,'endsAt',g.ends_at)) FILTER (WHERE g.id IS NOT NULL),'[]'::jsonb) AS before
  FROM wanted_platform a
  LEFT JOIN public.platform_access_grants g ON g.organization_id=a.tenant_id
    AND (g.user_id=a.actor_id OR (g.user_id IS NULL AND g.employee_id IN (
      SELECT e.id FROM public.hr_employees e WHERE e.organization_id=a.tenant_id AND e.user_id=a.actor_id)))
    AND g.module_key='finance' AND g.status='active' AND g.archived_at IS NULL AND g.suspended_at IS NULL
    AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
    AND (coalesce(cardinality(g.submodule_keys),0)=0 OR a.submodule=ANY(g.submodule_keys))
  GROUP BY a.case_key,a.submodule,a.level,a.actions
), canonical_diff AS (
  SELECT w.case_key,w.module_key,w.action,w.scope,w.scope_id,
    coalesce(jsonb_agg(jsonb_build_object('effect',g.effect,'scope',g.scope_key,
      'scopeId',g.scope_id,'endsAt',g.ends_at)) FILTER (WHERE g.id IS NOT NULL),'[]'::jsonb) AS before,
    CASE WHEN coalesce(bool_or(g.effect='deny'),false) THEN 'preserve_deny'
      WHEN coalesce(bool_or(g.effect='allow' AND g.scope_key=w.scope AND g.scope_id=w.scope_id),false) THEN 'preserve_exact_allow'
      ELSE 'proposed_exact_allow_after_guards' END AS delta
  FROM wanted_objects w JOIN actors a USING (case_key)
  LEFT JOIN public.canonical_access_grants g ON g.organization_id=a.tenant_id AND g.user_id=a.actor_id
    AND g.module_key=w.module_key AND g.permission_key=w.action
    AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
    AND ((g.scope_key=w.scope AND (g.scope_id IS NULL OR g.scope_id=w.scope_id))
      OR (g.effect='deny' AND g.scope_key='tenant' AND g.scope_id IS NULL))
  GROUP BY w.case_key,w.module_key,w.action,w.scope,w.scope_id
)
SELECT r.case_key,r.slug,r.actor_alias,
  a.membership AS existing_membership,a.finance_role_permissions AS unchanged_role_permissions,
  a.membership_ends_at AS proposed_upper_bound,
  CASE WHEN a.actor_id IS NULL THEN 'actor_missing_or_mismatch'
    WHEN v.case_key IS NULL THEN 'published_scope_missing_or_mismatch'
    ELSE 'guards_required_no_mutation' END AS review_status,
  coalesce((SELECT jsonb_agg(jsonb_build_object('project',d.code,'projectId',d.project_id,'orderId',d.order_id,
    'clientId',d.client_id) ORDER BY d.code) FROM dossier d WHERE d.case_key=r.case_key),'[]'::jsonb) AS verified_dossier,
  coalesce((SELECT jsonb_agg(jsonb_build_object('submodule',p.submodule,'level',p.level,
    'proposedActions',p.actions,'before',p.before) ORDER BY p.submodule)
    FROM platform_diff p WHERE p.case_key=r.case_key),'[]'::jsonb) AS platform_diff,
  coalesce((SELECT jsonb_agg(jsonb_build_object('module',g.module_key,'action',g.action,'scope',g.scope,
    'scopeId',g.scope_id,'before',g.before,'delta',g.delta) ORDER BY g.module_key,g.action,g.scope,g.scope_id)
    FROM canonical_diff g WHERE g.case_key=r.case_key),'[]'::jsonb) AS exact_object_diff
FROM requested r
LEFT JOIN actors a USING (case_key)
LEFT JOIN verified_scope v USING (case_key)
ORDER BY r.case_key;
