\set ON_ERROR_STOP on
\ir admin-tenant-membership-role.test.pg.sql
\ir admin-tenant-membership-role.sql

ALTER TABLE public.canonical_audit_events
 ADD COLUMN id bigint GENERATED ALWAYS AS IDENTITY,
 ADD COLUMN occurred_at timestamptz NOT NULL DEFAULT statement_timestamp();
ALTER TABLE public.canonical_audit_events ENABLE ROW LEVEL SECURITY;
UPDATE public.organization_members SET role='member'
 WHERE organization_id='10000000-0000-4000-8000-000000000001'
 AND user_id='20000000-0000-4000-8000-000000000004';

CREATE TEMP TABLE fixture_role_definitions AS
SELECT oid,pg_get_functiondef(oid) AS definition,proacl::text AS acl
FROM pg_proc
WHERE oid IN ('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'::regprocedure,
              'public.p6_admin_membership_capabilities(uuid)'::regprocedure);
\ir admin-membership-external-role.sql

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal1';
SELECT public.fixture_admin_refuse(4,'{"role":"external"}','MFA_REQUIRED');
SET fixture.aal='aal2';
SELECT public.fixture_admin_refuse(4,'{"role":"external"}','ENTITLEMENT_DENIED',2);
SELECT public.fixture_admin_refuse(1,'{"role":"external"}','ROLE_DENIED');
SELECT public.fixture_admin_refuse(8,'{"role":"member"}','ROLE_DENIED');

DO $$BEGIN
 IF public.p6_admin_membership_capabilities('10000000-0000-4000-8000-000000000001')
     -> 'external_role_transition' IS DISTINCT FROM 'true'::jsonb
 THEN RAISE EXCEPTION 'Missing transition capability'; END IF;
 IF public.fixture_admin_assign(4,'{"role":"external"}')#>>'{result,role}' IS DISTINCT FROM 'external'
 THEN RAISE EXCEPTION 'Expected persisted external role'; END IF;
END$$;
SELECT public.fixture_admin_refuse(4,'{"role":"manager"}','ROLE_DENIED');
SET fixture.actor='20000000-0000-4000-8000-000000000001';
SELECT public.fixture_admin_refuse(4,'{"role":"member"}','ROLE_DENIED');
SET fixture.actor='20000000-0000-4000-8000-000000000003';
DO $$BEGIN
 IF public.fixture_admin_assign(4,'{"role":"member"}')#>>'{result,role}' IS DISTINCT FROM 'member'
 THEN RAISE EXCEPTION 'Expected original role restored'; END IF;
END$$;
RESET ROLE;

\ir admin-membership-external-role-rollback.sql
DO $$BEGIN
 IF EXISTS (
   SELECT FROM fixture_role_definitions original JOIN pg_proc actual USING(oid)
   WHERE pg_get_functiondef(actual.oid) IS DISTINCT FROM original.definition
      OR actual.proacl::text IS DISTINCT FROM original.acl
 ) OR 2<>(SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.set_membership_role'
 AND 'external' IN (metadata#>>'{previous_state,role}',metadata#>>'{resulting_state,role}'))
 OR NOT EXISTS (
   SELECT FROM public.organization_members WHERE organization_id='10000000-0000-4000-8000-000000000001'
   AND user_id='20000000-0000-4000-8000-000000000004' AND role='member'
 )
 THEN RAISE EXCEPTION 'Rollback or audit continuity failed'; END IF;
END$$;
SELECT 'ADM06_EXTERNAL_ROLE_TRANSITION_PASS' AS proof;
