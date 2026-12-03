\set ON_ERROR_STOP on
\ir admin-tenant-membership-role.test.pg.sql

CREATE TABLE auth.users(id uuid PRIMARY KEY,email text NOT NULL);
CREATE TABLE public.platform_subscriptions(
  organization_id uuid NOT NULL, plan_version_id uuid NOT NULL, is_current boolean NOT NULL,status text NOT NULL
);
CREATE TABLE public.canonical_module_registry(module_key text PRIMARY KEY,active boolean NOT NULL);
CREATE TABLE public.canonical_plan_entitlements(plan_version_id uuid,entitlement_key text,enabled boolean NOT NULL);
CREATE TABLE public.admin_user_invitations(
  id uuid PRIMARY KEY,organization_id uuid NOT NULL,email text NOT NULL,first_name text,last_name text,intended_role text NOT NULL,
  access_type text NOT NULL,module_keys text[] NOT NULL,invited_by uuid NOT NULL,reason text NOT NULL,status text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (statement_timestamp()+interval '7 days'),invited_user_id uuid,
  sent_at timestamptz,accepted_at timestamptz,revoked_at timestamptz,updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE UNIQUE INDEX admin_user_invitations_open_email_idx ON public.admin_user_invitations(organization_id,lower(email))
 WHERE status IN ('pending','sent');
ALTER TABLE public.admin_user_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_user_invitations FORCE ROW LEVEL SECURITY;
CREATE OR REPLACE VIEW public.canonical_tenant_seats AS
 SELECT o.id AS organization_id,
  (current_setting('fixture.seats',true)::integer-(SELECT count(*)::int FROM public.admin_user_invitations i
   WHERE i.organization_id=o.id AND i.status IN ('pending','sent') AND i.expires_at>statement_timestamp())) AS seats_available
 FROM public.organizations o;

INSERT INTO auth.users VALUES
 ('20000000-0000-4000-8000-000000000001','owner@example.test'),
 ('20000000-0000-4000-8000-000000000003','admin@example.test'),
 ('20000000-0000-4000-8000-000000000004','member@example.test'),
 ('20000000-0000-4000-8000-000000000006','platform@example.test'),
 ('20000000-0000-4000-8000-000000000007','founder-bound@example.test');
INSERT INTO public.platform_superadmins VALUES ('20000000-0000-4000-8000-000000000007');
INSERT INTO public.organization_members(organization_id,user_id,role,status)
 VALUES ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000007','admin','active');
INSERT INTO public.platform_subscriptions VALUES
 ('10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001',true,'active');
INSERT INTO public.canonical_module_registry VALUES ('profile',true),('finance',true),('obsolete',false);
INSERT INTO public.canonical_plan_entitlements VALUES
 ('50000000-0000-4000-8000-000000000001','module.profile',true),
 ('50000000-0000-4000-8000-000000000001','module.finance',false),
 ('50000000-0000-4000-8000-000000000001','module.obsolete',true);
CREATE TEMP TABLE invite_lifecycle_before AS
 SELECT oid,pg_get_functiondef(oid) AS definition,proacl::text AS acl
 FROM pg_proc WHERE oid='public.p6_admin_command(text,uuid,text,uuid,text,jsonb)'::regprocedure;

\ir admin-tenant-invitation-commands.sql

DO $acl$
DECLARE wrapper regprocedure;
BEGIN
 FOR wrapper IN SELECT unnest(ARRAY[
  'public.p6_admin_invitation_command(uuid,text,uuid,text,jsonb)'::regprocedure,
  'public.p6_admin_invitation_capability(uuid)'::regprocedure,
  'public.p6_admin_invitation_read(uuid,uuid)'::regprocedure
 ]) LOOP
  IF has_function_privilege('anon',wrapper,'EXECUTE')
    OR has_function_privilege('service_role',wrapper,'EXECUTE')
    OR NOT has_function_privilege('authenticated',wrapper,'EXECUTE')
    OR (SELECT prosecdef FROM pg_proc WHERE oid=wrapper)
  THEN RAISE EXCEPTION 'Unexpected invitation wrapper ACL/security'; END IF;
 END LOOP;
 IF has_table_privilege('authenticated','public.admin_user_invitations','INSERT')
    OR has_table_privilege('authenticated','public.admin_user_invitations','UPDATE')
 THEN RAISE EXCEPTION 'Direct writes expanded'; END IF;
END
$acl$;

CREATE FUNCTION public.fixture_invite(
 p_action text, p_target integer, p_payload jsonb DEFAULT '{}'::jsonb,p_tenant integer DEFAULT 1
)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER AS $call$
 SELECT public.p6_admin_invitation_command(
   ('10000000-0000-4000-8000-00000000000'||p_tenant)::uuid,p_action,
   ('60000000-0000-4000-8000-00000000000'||p_target)::uuid,'Synthetic invitation test',p_payload)
$call$;
CREATE FUNCTION public.fixture_invite_denied(
 p_error text,p_action text,p_target integer,p_payload jsonb DEFAULT '{}'::jsonb,p_tenant integer DEFAULT 1
)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $expect$
BEGIN
 PERFORM public.fixture_invite(p_action,p_target,p_payload,p_tenant);
 RAISE EXCEPTION 'expected failure %',p_error;
EXCEPTION WHEN OTHERS THEN
 IF SQLERRM<>p_error THEN RAISE; END IF;
END
$expect$;

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal1';
SET fixture.session='active';
SET fixture.blocked='no';
SET fixture.seats='1';
SELECT public.fixture_invite_denied('MFA_REQUIRED','create_invitation',1,'{"email":"new@example.test","role":"member","module_keys":["profile"]}');
SET fixture.aal='aal2';
SET fixture.session='missing';
SELECT public.fixture_invite_denied('SESSION_REQUIRED','create_invitation',1,'{"email":"new@example.test","role":"member","module_keys":["profile"]}');
SET fixture.session='active';
SELECT public.fixture_invite_denied('ENTITLEMENT_DENIED','create_invitation',1,'{"email":"new@example.test","role":"member","module_keys":["profile"]}',2);
SELECT public.fixture_invite_denied('VALIDATION_ERROR','create_invitation',1,'{"email":"new@example.test","role":"member","module_keys":["profile"],"send":true}');
SELECT public.fixture_invite_denied('VALIDATION_ERROR','create_invitation',1,'{"email":"new@example.test","role":"member","module_keys":[1]}');
SELECT public.fixture_invite_denied('ROLE_DENIED','create_invitation',1,'{"email":"new@example.test","role":"owner","module_keys":["profile"]}');
SELECT public.fixture_invite_denied('ROLE_DENIED','create_invitation',1,'{"email":"new@example.test","role":"admin","module_keys":["profile"]}');
SELECT public.fixture_invite_denied('ROLE_DENIED','create_invitation',1,'{"email":"platform@example.test","role":"member","module_keys":["profile"]}');
SELECT public.fixture_invite_denied('CONFLICT','create_invitation',1,'{"email":"member@example.test","role":"member","module_keys":["profile"]}');
SELECT public.fixture_invite_denied('ENTITLEMENT_DENIED','create_invitation',1,'{"email":"new@example.test","role":"member","module_keys":["finance"]}');
SELECT public.fixture_invite_denied('ENTITLEMENT_DENIED','create_invitation',1,'{"email":"new@example.test","role":"member","module_keys":["obsolete"]}');

DO $roundtrip$
DECLARE
 v_tenant uuid := '10000000-0000-4000-8000-000000000001';
 v_target uuid := '60000000-0000-4000-8000-000000000001';
 v_receipt jsonb;
BEGIN
 IF public.p6_admin_invitation_capability(v_tenant) IS DISTINCT FROM
   jsonb_build_object('organization_id',v_tenant,'authority','tenant_admin','actions',jsonb_build_array('create_invitation','cancel_invitation'))
 THEN RAISE EXCEPTION 'capability does not bind authority or tenant'; END IF;
 v_receipt:=public.fixture_invite('create_invitation',1,'{"email":" NEW@example.test ","first_name":"New","role":"member","module_keys":["profile","profile"]}');
 IF v_receipt IS DISTINCT FROM public.p6_admin_invitation_read(v_tenant,v_target)
    OR v_receipt->>'status' IS DISTINCT FROM 'pending' OR v_receipt->>'email_sent' IS DISTINCT FROM 'false'
    OR v_receipt->'sent_at' IS DISTINCT FROM 'null'::jsonb OR v_receipt->'module_keys' IS DISTINCT FROM '["profile"]'::jsonb
 THEN RAISE EXCEPTION 'prepared receipt mismatch'; END IF;
END
$roundtrip$;
SELECT public.fixture_invite_denied('CONFLICT','create_invitation',2,'{"email":"new@example.test","role":"member","module_keys":["profile"]}');
SELECT public.fixture_invite_denied('SEAT_LIMIT_EXCEEDED','create_invitation',2,'{"email":"second@example.test","role":"member","module_keys":["profile"]}');
SELECT public.fixture_invite_denied('NOT_FOUND','cancel_invitation',2);

SET fixture.actor='20000000-0000-4000-8000-000000000007';
DO $founder$
DECLARE
 v_tenant uuid := '10000000-0000-4000-8000-000000000001';
 v_target uuid := '60000000-0000-4000-8000-000000000001';
 v_receipt jsonb := public.fixture_invite('cancel_invitation',1);
BEGIN
 IF v_receipt IS DISTINCT FROM public.p6_admin_invitation_read(v_tenant,v_target)
    OR v_receipt->>'status' IS DISTINCT FROM 'revoked' OR v_receipt->>'revoked_at' IS NULL
 THEN RAISE EXCEPTION 'cancellation receipt mismatch'; END IF;
END
$founder$;
SELECT public.fixture_invite_denied('CONFLICT','cancel_invitation',1);
SELECT public.fixture_invite_denied('ROLE_DENIED','create_invitation',2,'{"email":"second@example.test","role":"member","module_keys":["profile"]}',2);

SET fixture.actor='20000000-0000-4000-8000-000000000001';
SELECT public.fixture_invite('create_invitation',2,'{"email":"second@example.test","role":"admin","module_keys":["profile"]}') AS owner_prepared;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SELECT public.fixture_invite_denied('ROLE_DENIED','cancel_invitation',2);
RESET ROLE;

DO $audit$
BEGIN
 IF 2<>(SELECT count(*) FROM public.admin_user_invitations)
    OR EXISTS(SELECT FROM public.admin_user_invitations WHERE sent_at IS NOT NULL OR invited_user_id IS NOT NULL)
    OR 2<>(SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.create_invitation')
    OR 1<>(SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.cancel_invitation'
      AND metadata#>>'{before,status}'='pending' AND metadata#>>'{after,status}'='revoked')
    OR 5<>(SELECT count(*) FROM auth.users)
 THEN RAISE EXCEPTION 'Invitation lifecycle or audit mismatch'; END IF;
END
$audit$;

\ir admin-tenant-invitation-commands-rollback.sql

DO $rollback$
BEGIN
 IF to_regnamespace('p6one_admin_invitation') IS NOT NULL
    OR to_regprocedure('public.p6_admin_invitation_command(uuid,text,uuid,text,jsonb)') IS NOT NULL
    OR 2<>(SELECT count(*) FROM public.admin_user_invitations)
    OR 3<>(SELECT count(*) FROM public.canonical_audit_events WHERE action_key IN ('admin.create_invitation','admin.cancel_invitation'))
    OR EXISTS(SELECT FROM invite_lifecycle_before b LEFT JOIN pg_proc p USING(oid)
      WHERE pg_get_functiondef(p.oid) IS DISTINCT FROM b.definition OR p.proacl::text IS DISTINCT FROM b.acl)
 THEN RAISE EXCEPTION 'Rollback did not preserve business state or canonical membership command'; END IF;
END
$rollback$;
SELECT 'ADMIN_TENANT_INVITATION_WITHOUT_DELIVERY_AND_ROLLBACK_QUALIFIED' AS proof;
