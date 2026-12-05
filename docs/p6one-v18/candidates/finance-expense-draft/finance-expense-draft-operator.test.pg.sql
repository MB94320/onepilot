\set ON_ERROR_STOP on
\ir finance-expense-draft-operator-base.fixture.sql
ALTER TABLE public.canonical_audit_events ADD COLUMN id bigint GENERATED ALWAYS AS IDENTITY;
CREATE SCHEMA p6one_finance_expense;
CREATE SCHEMA p6one_session_read;
CREATE SCHEMA p6one_pilotage_access_registry;
CREATE FUNCTION p6one_finance_expense.allowed(uuid,text) RETURNS boolean LANGUAGE sql AS 'SELECT false';
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql AS $$
 SELECT CASE WHEN current_setting('fixture.aal',true)='aal2' THEN auth.uid() END
$$;
CREATE FUNCTION p6one_pilotage_access_registry.delegated_view(uuid) RETURNS boolean LANGUAGE sql AS 'SELECT false';
CREATE FUNCTION p6one_admin_access_delegation.effective_approval(uuid,uuid,uuid,uuid) RETURNS boolean LANGUAGE sql AS 'SELECT false';
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text) RETURNS boolean LANGUAGE sql AS 'SELECT false';
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$
 SELECT nullif(current_setting('fixture.actor',true),'')::uuid
$$;
CREATE OR REPLACE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql AS $$
 SELECT current_setting('fixture.founder',true)='yes'
$$;
CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.require_admin(uuid) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
 IF $1 IS DISTINCT FROM '20000000-0000-4000-8000-000000000001' OR current_setting('fixture.aal',true)<>'aal2'
 THEN RAISE EXCEPTION 'fixture authority denied' USING ERRCODE='42501'; END IF;
 RETURN 'tenant_owner';
END $$;
CREATE OR REPLACE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql AS $$
 SELECT $1='20000000-0000-4000-8000-000000000001' AND $2 IN ('finance','pilotage')
   AND ($3<>'WRITE' OR current_setting('fixture.write',true)='yes')
$$;
DROP FUNCTION p6one_admin_access_delegation.tenant_submodule_contracts();
\ir finance-expense-draft-operator-predecessors.fixture.sql
CREATE FUNCTION pg_temp.assert_eq(checked boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF checked IS NOT TRUE THEN RAISE EXCEPTION '%',label; END IF; END
$$;
CREATE FUNCTION pg_temp.assert_denied(query text, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE query; EXCEPTION WHEN insufficient_privilege OR invalid_parameter_value THEN RETURN; END;
 RAISE EXCEPTION '%',label;
END $$;
\set tenant '20000000-0000-4000-8000-000000000001'
\set outside '20000000-0000-4000-8000-000000000002'
\set actor '30000000-0000-4000-8000-000000000001'
\set recipient '30000000-0000-4000-8000-000000000002'
\set other '30000000-0000-4000-8000-000000000003'
\set plan '40000000-0000-4000-8000-000000000005'
INSERT INTO public.canonical_scope_registry VALUES ('finance.expenses',true),('finance.overview',true),('pilotage.access_sharing',true);
INSERT INTO public.canonical_module_registry VALUES ('finance',true),('pilotage',true);
INSERT INTO public.canonical_permission_registry VALUES ('READ'),('SHARE'),('WRITE');
INSERT INTO public.organizations VALUES (:'tenant',:'actor'),(:'outside',:'other');
INSERT INTO public.organization_members(organization_id,user_id,role,ends_at) VALUES
 (:'tenant',:'actor','owner',NULL),(:'tenant',:'recipient','manager',statement_timestamp()+interval '20 minutes'),
 (:'tenant',:'other','external',NULL),(:'outside',:'other','owner',NULL);
INSERT INTO public.platform_subscriptions VALUES (:'tenant',:'plan',true,'active');
INSERT INTO public.canonical_plan_entitlements VALUES (:'plan','module.finance',true),(:'plan','module.pilotage',true);
SELECT set_config('fixture.actor',:'actor',false);
SET fixture.aal='aal2';
SET fixture.founder='yes';
SET fixture.write='yes';
SELECT pg_temp.assert_eq(NOT p6one_admin_access_delegation.supported('finance','READ','finance.expenses'), 'predecessor closes expense grants');

\ir finance-expense-draft-operator.sql
SELECT pg_temp.assert_eq((SELECT count(*)=0 FROM public.canonical_access_grants), 'installation creates no grant');
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.tenant_submodule_offer(:'tenant',:'recipient','finance.expenses',:'tenant')->'options'
 @> '[{"scope_key":"finance.expenses","permission_key":"READ","module_key":"finance"},{"scope_key":"finance.expenses","permission_key":"WRITE","module_key":"finance"}]',
 'offer exposes both exact actions');
SELECT pg_temp.assert_eq((SELECT count(*)=2
 FROM jsonb_array_elements(p6one_admin_access_delegation.options(:'tenant')->'options') opt
 WHERE opt->>'scope_key'='finance.expenses'),'options do not duplicate either action');
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.supported('finance','READ','finance.overview')
 AND p6one_admin_access_delegation.supported('pilotage','READ','pilotage.access_sharing')
 AND NOT p6one_admin_access_delegation.supported('finance','APPROVE','finance.expenses')
 AND NOT p6one_admin_access_delegation.supported('resources','READ','finance.expenses'),'previous scopes preserved, no approval or RH action');
SELECT pg_temp.assert_denied(format('select p6one_admin_access_delegation.tenant_submodule_offer(%L,%L,%L,%L)', :'tenant', :'recipient','finance.expenses',:'outside'),'foreign scope refused by offer');
SELECT pg_temp.assert_denied(format('select p6one_admin_access_delegation.tenant_submodule_offer(%L,%L,%L,%L)', :'tenant', :'other','finance.expenses',:'tenant'),'external recipient refused');
SET fixture.aal='aal1';
SELECT pg_temp.assert_denied(format('select p6one_admin_access_delegation.tenant_submodule_offer(%L,%L,%L,%L)', :'tenant', :'recipient','finance.expenses',:'tenant'),'AAL1 refused');
SET fixture.aal='aal2';
SET fixture.write='no';
SELECT pg_temp.assert_eq(jsonb_array_length(p6one_admin_access_delegation.tenant_submodule_offer(:'tenant',:'recipient','finance.expenses',:'tenant')->'options')=1,'issuer missing WRITE has only READ offer');
SET fixture.write='yes';
SET fixture.founder='no';
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.tenant_submodule_offer(:'tenant',:'recipient','finance.expenses',:'tenant')->'options'='[]','non-Founder lacks independent sources');
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,ends_at)
 SELECT :'tenant'::uuid, :'actor'::uuid, 'finance', permission, 'finance.expenses', :'tenant'::uuid, statement_timestamp()+interval '16 minutes'
 FROM unnest(ARRAY['READ','WRITE','SHARE']) permission;
SELECT pg_temp.assert_eq(jsonb_array_length(p6one_admin_access_delegation.tenant_submodule_offer(:'tenant',:'recipient','finance.expenses',:'tenant')->'options')=2,'independent authority caps both actions');
DELETE FROM public.canonical_access_grants WHERE user_id=:'actor';
SET fixture.founder='yes';
SELECT p6one_admin_access_delegation.operate(:'tenant','create',:'recipient','Fixture employee expenses','finance','READ','finance.expenses',:'tenant',NULL,statement_timestamp()+interval '10 minutes')->>'id' AS read_id \gset
SELECT p6one_admin_access_delegation.operate(:'tenant','create',:'recipient','Fixture employee expenses','finance','WRITE','finance.expenses',:'tenant',NULL,statement_timestamp()+interval '10 minutes')->>'id' AS write_id \gset
SELECT pg_temp.assert_eq((SELECT count(*)=2 FROM public.canonical_audit_events WHERE action_key='admin.access_delegation.create'
 AND metadata#>>'{after,scope_id}'=:'tenant'),'two authority actions recorded in the existing audit');
SELECT set_config('fixture.actor',:'recipient',false);
SET fixture.founder='no';
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.exact_authority(:'tenant','finance','READ','finance.expenses',:'tenant')='exact_delegation'
 AND p6one_admin_access_delegation.exact_authority(:'tenant','finance','WRITE','finance.expenses',:'tenant')='exact_delegation',
 'authenticated audited grant enables both exact actions for its recipient');
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.exact_authority(:'outside','finance','WRITE','finance.expenses',:'outside') IS NULL
 AND p6one_admin_access_delegation.exact_authority(:'tenant','finance','WRITE','finance.expenses',:'outside') IS NULL,'tenant and object deny');
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect)
 VALUES (:'tenant',:'recipient','finance','READ','finance.expenses',:'tenant','deny');
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.exact_authority(:'tenant','finance','WRITE','finance.expenses',:'tenant')='explicit_deny','READ deny blocks WRITE too');
DELETE FROM public.canonical_access_grants WHERE effect='deny';
SELECT set_config('fixture.actor',:'actor',false);
SET fixture.founder='yes';
\set ON_ERROR_STOP off
\ir finance-expense-draft-operator-rollback.sql
\set ON_ERROR_STOP on
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.supported('finance','WRITE','finance.expenses'),'rollback did not invalidate live expense grants');
SELECT p6one_admin_access_delegation.operate(:'tenant','revoke',:'read_id','Fixture read revoke',NULL,NULL,NULL,NULL,NULL,NULL);
SELECT p6one_admin_access_delegation.operate(:'tenant','suspend',:'write_id','Fixture write suspend',NULL,NULL,NULL,NULL,NULL,NULL);
\set ON_ERROR_STOP off
\ir finance-expense-draft-operator-rollback.sql
\set ON_ERROR_STOP on
SELECT pg_temp.assert_eq(p6one_admin_access_delegation.supported('finance','WRITE','finance.expenses'),'rollback did not orphan a suspended expense grant');
SELECT p6one_admin_access_delegation.operate(:'tenant','revoke',:'write_id','Fixture write revoke',NULL,NULL,NULL,NULL,NULL,NULL);
\ir finance-expense-draft-operator-rollback.sql
SELECT pg_temp.assert_eq(NOT p6one_admin_access_delegation.supported('finance','WRITE','finance.expenses')
 AND (SELECT count(*)=2 FROM public.canonical_access_grants WHERE revoked_at IS NOT NULL)
 AND (SELECT count(*)=5 FROM public.canonical_audit_events),'rollback restores previous scope and keeps grants and audit history');
SELECT 'FINANCE_EXPENSE_EXACT_OPERATOR_PASS';
