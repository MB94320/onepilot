-- Run inside the published-order fixture before its rollback.
RESET ROLE;
CREATE TEMP TABLE pause_baseline AS SELECT oid,md5(prosrc) body,proacl,proowner,prosecdef FROM pg_proc
 WHERE oid IN (
  'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure,
  'p6one_admin_access_delegation.managed(uuid,uuid)'::regprocedure,
  'p6one_admin_access_delegation.read_grant(uuid,uuid)'::regprocedure
 );
\ir admin-access-delegation-pause.sql
SELECT p.oid::regprocedure,md5(p.prosrc) FROM pg_proc p JOIN pause_baseline b USING(oid) ORDER BY 1;
SELECT public.assert_case(NOT EXISTS (
 SELECT FROM pause_baseline b JOIN pg_proc p USING (oid)
 WHERE (b.proacl,b.proowner,b.prosecdef) IS DISTINCT FROM (p.proacl,p.proowner,p.prosecdef)
) AND NOT has_function_privilege('authenticated','p6one_admin_access_delegation.suspension(uuid,uuid,timestamptz)','EXECUTE'),
'current command authority and private helper ACL');

BEGIN;
\set pause_project '50000000-0000-4000-8000-000000000493'
INSERT INTO public.project_projects(id,organization_id,code,status)
 VALUES (:'pause_project',:'org','PRJ-FIXTURE-PAUSE','active');
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SELECT statement_timestamp()+interval '20 minutes' AS original_end \gset
SELECT public.p6_admin_access_delegation(:'org','create',:'director','Create a bounded delegation',
 'projects','READ','project',:'pause_project',p_ends_at=>:'original_end')->>'id' AS paused_grant \gset
SET LOCAL fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',
 :'org','suspend',:'paused_grant','AAL1 suspension must fail'),'42501');
SET LOCAL fixture.aal='aal2';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',
 :'outside','suspend',:'paused_grant','Foreign suspension must fail'),'42501');

SELECT public.assert_case(public.p6_admin_access_delegation(:'org','suspend',:'paused_grant','Pause the one managed grant')
 #>>'{suspension,original_ends_at}' IS NOT NULL,'suspension retains original expiry in the receipt');
SELECT public.assert_case(public.p6_admin_access_delegation_managed(:'org',:'director')->>'can_suspend'='true'
 AND public.p6_admin_access_delegation_read(:'org',:'paused_grant')#>>'{suspension,suspended_at}' IS NOT NULL,
 'the same grant is durably presented as suspended by the canonical read back');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',
 :'org','suspend',:'paused_grant','Reject duplicate suspension attempt'),'22023');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''25 minutes'')',
 :'org','extend',:'paused_grant','Reject implicit reactivation by extension'),'22023');
SET LOCAL fixture.uid = :'director';
SET LOCAL fixture.session = :'director_session';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','READ','project',:'pause_project'),
 'suspension immediately removes the effective permission');
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SAVEPOINT refusal;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'director','projects','READ','project',:'pause_project','deny',statement_timestamp());
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',
 :'org','reactivate',:'paused_grant','Reject reactivation on a new explicit deny'),'22023');
ROLLBACK TO refusal;
SET LOCAL ROLE authenticated;
SAVEPOINT permanent_replacement;
SELECT public.p6_admin_access_delegation(:'org','create',:'director','Create a competing permanent grant',
 'projects','READ','project',:'pause_project')->>'id' AS competing_grant \gset
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',
 :'org','reactivate',:'paused_grant','Reject overlapping permanent delegation'),'22023');
ROLLBACK TO permanent_replacement;
SAVEPOINT replaced_membership;
RESET ROLE;
UPDATE public.organization_members SET created_at=created_at+interval '1 second'
 WHERE organization_id=:'org' AND user_id=:'director';
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',
 :'org','reactivate',:'paused_grant','Reject replacement membership proof'),'42501');
ROLLBACK TO replaced_membership;
SAVEPOINT archived_project;
RESET ROLE;
UPDATE public.project_projects SET archived_at=statement_timestamp() WHERE organization_id=:'org' AND id=:'pause_project';
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',
 :'org','reactivate',:'paused_grant','Reject archived project restoration'),'42501');
ROLLBACK TO archived_project;
SAVEPOINT recipient_ceiling;
RESET ROLE;
INSERT INTO p6one_admin_invite_claim.membership_module_ceilings VALUES (:'org',:'director',ARRAY['finance']);
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',
 :'org','reactivate',:'paused_grant','Reject invitation ceiling restoration'),'42501');
ROLLBACK TO recipient_ceiling;
SAVEPOINT delegated_cap;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at)
 SELECT :'org',:'admin','projects',key,'project',:'pause_project','allow',
  statement_timestamp()-interval '1 hour',statement_timestamp()+interval '5 minutes'
 FROM unnest(ARRAY['READ','SHARE']) AS permission(key);
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'admin';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000003';
SELECT public.assert_case(public.p6one_authorize(:'org','projects','READ','project',:'pause_project')
 AND public.p6one_authorize(:'org','projects','SHARE','project',:'pause_project'),
 'the administrator still holds independent rights, but only through the shorter limit');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',
 :'org','reactivate',:'paused_grant','Reject restoration beyond current independent grants'),'42501');
ROLLBACK TO delegated_cap;
SET LOCAL ROLE authenticated;
SELECT public.assert_case((public.p6_admin_access_delegation(:'org','reactivate',:'paused_grant','Restore the original duration')
 ->>'ends_at')::timestamptz=:'original_end'::timestamptz,'reactivation preserves the original deadline');
SET LOCAL fixture.uid = :'director';
SET LOCAL fixture.session = :'director_session';
SELECT public.assert_case(public.p6one_authorize(:'org','projects','READ','project',:'pause_project'),
 'the existing exact guard restores only the authorized project');
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','suspend',:'paused_grant','Pause before terminal revocation')->>'id';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'paused_grant','Permanently revoke the paused grant')->>'id';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',
 :'org','reactivate',:'paused_grant','A revoked delegation cannot return'),'P0002');
RESET ROLE;
SELECT public.assert_case((SELECT count(*) FROM public.canonical_audit_events
 WHERE organization_id=:'org' AND target_id=:'paused_grant' AND action_key IN
 ('admin.access_delegation.suspend','admin.access_delegation.reactivate','admin.access_delegation.revoke'))=4,
 'only successful audited transitions are recorded');

INSERT INTO public.commercial_documents(id,organization_id,document_type) VALUES (:'exact_order',:'org','order');
INSERT INTO p6one_delivery.order_versions VALUES (:'org',:'exact_order',1,
 '[{"id":"line-1","lot":"A","designation":"Published","quantity":"1","unitPrice":"39"}]',
 '{"currency":"EUR"}','PUBLISHED',statement_timestamp());
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT statement_timestamp()+interval '20 minutes' AS original_order_end \gset
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Create a published order delegation',
 'commerce','READ','contract',:'exact_order',p_ends_at=>:'original_order_end')->>'id' AS paused_order_grant \gset
SELECT public.p6_admin_access_delegation(:'org','suspend',:'paused_order_grant','Suspend the one published order')->'suspension';
SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SELECT public.assert_throws(format('SELECT public.p6_order_detail(%L,%L,0,%L)',:'org',:'exact_order','consultation'),'42501');
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Schedule a separate order grant',
 'commerce','READ','contract',:'exact_order',p_starts_at=>statement_timestamp()+interval '5 minutes',
 p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS future_order_grant \gset
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L)',
 :'org','reactivate',:'paused_order_grant','Refuse overlap with the future order grant'),'42501');
SELECT public.p6_admin_access_delegation(:'org','revoke',:'future_order_grant','Remove the competing future grant')->>'id';
SELECT public.assert_case((public.p6_admin_access_delegation(:'org','reactivate',:'paused_order_grant','Restore the same order grant')
 ->>'ends_at')::timestamptz=:'original_order_end'::timestamptz,'the order receipt retains its original capped window');
SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SELECT public.assert_case(public.p6_order_detail(:'org',:'exact_order',0,'consultation')#>>'{publication,version}'='1',
 'the same published order is readable after audited reactivation');
RESET ROLE;
ROLLBACK;
BEGIN;
INSERT INTO public.project_projects(id,organization_id,code,status)
 VALUES (:'pause_project',:'org','PRJ-FIXTURE-ROLLBACK-PAUSE','active');
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SELECT public.p6_admin_access_delegation(:'org','create',:'director','Check rollback with a live pause',
 'projects','READ','project',:'pause_project')->>'id' AS rollback_paused_grant \gset
SELECT public.p6_admin_access_delegation(:'org','suspend',:'rollback_paused_grant','Keep this exact scope suspended')->>'ends_at' AS rollback_cutoff \gset
COMMIT;
\ir admin-access-delegation-pause-rollback.sql
SELECT public.assert_case(NOT EXISTS (
 SELECT FROM pause_baseline b JOIN pg_proc p USING (oid)
 WHERE (b.body,b.proacl,b.proowner,b.prosecdef) IS DISTINCT FROM (md5(p.prosrc),p.proacl,p.proowner,p.prosecdef)
) AND to_regprocedure('p6one_admin_access_delegation.suspension(uuid,uuid,timestamptz)') IS NULL,
 'exact rollback restores the original command and reads');
SELECT public.assert_case(EXISTS(SELECT FROM public.canonical_access_grants
 WHERE id=:'rollback_paused_grant' AND ends_at=:'rollback_cutoff' AND revoked_at IS NULL)
 AND EXISTS(SELECT FROM public.canonical_audit_events WHERE organization_id=:'org'
  AND target_id=:'rollback_paused_grant' AND action_key='admin.access_delegation.suspend'),
 'rollback retains the closed effective window and the audit history');
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'director';
SET LOCAL fixture.session = :'director_session';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','READ','project',:'pause_project'),
 'a still suspended permission remains denied after rollback');
ROLLBACK;
\echo ADMIN_ACCESS_DELEGATION_PAUSE_PASS
