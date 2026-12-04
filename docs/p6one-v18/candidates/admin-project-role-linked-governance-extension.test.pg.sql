-- Run after the existing opt-in creates the Chef's linked WRITE grant.
RESET ROLE;
\ir admin-project-role-linked-governance-extension.sql
SELECT public.assert_case((p6one_admin_project_roles.project_row(a)#>>'{governance_delegation,can_extend_linked}')::boolean,
 'an active exact role link advertises the atomic extension')
FROM p6one_admin_project_roles.assignments a WHERE a.id=:'role_id';
SELECT a.ends_at AS initial_role_end,g.ends_at AS initial_grant_end,
 g.ends_at+interval '2 minutes' AS role_only_end,g.ends_at+interval '5 minutes' AS linked_end
 FROM p6one_admin_project_roles.assignments a JOIN public.canonical_access_grants g ON g.id=:'linked_grant' AND g.organization_id=a.organization_id
 WHERE a.id=:'role_id' \gset
SET ROLE authenticated;
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
-- Excessive requested duration would be valid for the role by itself, but not for the underlying read proof/grant.
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,NULL,NULL,NULL,statement_timestamp()+interval ''45 minutes'',true)',
 :'org','extend',:'role_id','Do not extend linked governance past recipient read'),'42501');
RESET ROLE;
SELECT public.assert_case((SELECT ends_at FROM p6one_admin_project_roles.assignments WHERE id=:'role_id')=:'initial_role_end'::timestamptz
 AND (SELECT ends_at FROM public.canonical_access_grants WHERE id=:'linked_grant')=:'initial_grant_end'::timestamptz
 AND NOT EXISTS(SELECT FROM public.canonical_audit_events WHERE target_id=:'role_id' AND action_key='admin.project_role_assignment.extend'),
 'denied extension rolls the role and its audit back, preserving the grant');
SET ROLE authenticated;
SET fixture.uid = :'admin';
SET fixture.session = '30000000-0000-4000-8000-000000000003';
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,NULL,NULL,NULL,%L,true)',
 :'org','extend',:'role_id','READ and SHARE cannot extend linked WRITE',:'linked_end'),'42501');
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_project_role_assignment(:'org','extend',:'role_id','Extend only the responsibility without changing its grant',
 NULL,NULL,NULL,:'role_only_end')->>'ends_at';
RESET ROLE;
SELECT public.assert_case((SELECT ends_at FROM public.canonical_access_grants WHERE id=:'linked_grant')=:'initial_grant_end'::timestamptz,
 'historical role-only command does not extend the linked grant');
SET ROLE authenticated;
SELECT public.p6_admin_project_role_assignment(:'org','extend',:'role_id','Renew the linked role and governance delegation explicitly',
 NULL,NULL,NULL,:'linked_end',true) AS linked_receipt \gset
SELECT public.assert_case((:'linked_receipt'::jsonb->>'ends_at')::timestamptz=:'linked_end'::timestamptz
 AND (:'linked_receipt'::jsonb#>>'{governance_delegation,ends_at}')::timestamptz=:'linked_end'::timestamptz
 AND :'linked_receipt'::jsonb#>>'{governance_delegation,id}'=:'linked_grant',
 'both confirmed expiries use the same end while preserving the original linked grant');
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_case((public.p6_project_record_detail(:'org',:'composed_project')->>'canWrite')::boolean
 AND NOT (public.p6_project_record_detail(:'org',:'composed_project')->>'canApprove')::boolean,
 'beneficiary keeps scoped WRITE and receives no approval');
RESET ROLE;
SELECT public.assert_case((SELECT count(*) FROM public.canonical_audit_events WHERE target_id=:'linked_grant' AND action_key='admin.access_delegation.extend')=1
 AND (SELECT count(*) FROM public.canonical_audit_events WHERE target_id=:'role_id' AND action_key='admin.project_role_assignment.extend_linked_governance')=1,
 'linked renewal and its provenance were recorded once');
\ir admin-project-role-linked-governance-extension-rollback.sql
SELECT public.assert_case((SELECT ends_at FROM p6one_admin_project_roles.assignments WHERE id=:'role_id')=:'linked_end'::timestamptz
 AND (SELECT ends_at FROM public.canonical_access_grants WHERE id=:'linked_grant')=:'linked_end'::timestamptz
 AND NOT (SELECT p6one_admin_project_roles.project_row(a)->'governance_delegation' ? 'can_extend_linked'
   FROM p6one_admin_project_roles.assignments a WHERE a.id=:'role_id')
 AND (SELECT count(*) FROM public.canonical_audit_events WHERE target_id=:'role_id' AND action_key='admin.project_role_assignment.extend_linked_governance')=1,
 'rollback removes opt-in support and preserves persisted renewal and traceability');
SET ROLE authenticated;
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
\echo ADMIN_PROJECT_ROLE_LINKED_GOVERNANCE_EXTENSION_PASS
