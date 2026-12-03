\set ON_ERROR_STOP on
\ir admin-access-rule-page.test.pg.sql
\ir admin-access-rule-page.sql

INSERT INTO public.organization_members
 SELECT '10000000-0000-0000-0000-000000000001'::uuid,
        ('40000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'user'
 FROM generate_series(1,6000) n;

INSERT INTO public.canonical_access_grants (
 id,organization_id,user_id,module_key,permission_key,scope_key,effect,starts_at,created_at
)
 SELECT ('50000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,
        '10000000-0000-0000-0000-000000000001'::uuid,
        ('40000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,
        'projects','READ','project','allow',now(),now()
 FROM generate_series(1,6000) n
 UNION ALL
 SELECT ('50000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,
        '10000000-0000-0000-0000-000000000001'::uuid,
        '40000000-0000-0000-0000-000000006000'::uuid,
        'projects','READ','project','allow',now(),now()
 FROM generate_series(6001,9000) n;

ANALYZE public.organization_members;
ANALYZE public.canonical_access_grants;

SET ROLE authenticated;
SET fixture.aal='aal2';
SET fixture.role='tenant_admin';
SET fixture.allowed_tenant='10000000-0000-0000-0000-000000000001';

DO $test$
DECLARE
 tenant CONSTANT uuid:='10000000-0000-0000-0000-000000000001';
 recipient CONSTANT uuid:='40000000-0000-0000-0000-000000006000';
 page jsonb;
 cursor_data jsonb;
 seen uuid[]:='{}';
BEGIN
 IF public.p6_admin_access_rule_page(tenant,'40000000-0000-0000-0000-000000005999')#>>'{coverage,returned}'
      IS DISTINCT FROM '1'
 THEN RAISE EXCEPTION 'Adjacent recipient was lost or combined'; END IF;

 FOR page_index IN 1..31 LOOP
  page:=public.p6_admin_access_rule_page(tenant,recipient,100,
    (cursor_data->>'created_at')::timestamptz,(cursor_data->>'id')::uuid);
  IF page#>>'{coverage,returned}' IS DISTINCT FROM (CASE WHEN page_index<31 THEN '100' ELSE '1' END)
     OR page#>>'{coverage,has_more}' IS DISTINCT FROM (page_index<31)::text
     OR EXISTS(SELECT FROM jsonb_array_elements(page->'rules') r WHERE r->>'user_id'<>recipient::text)
  THEN RAISE EXCEPTION 'Invalid scale page or recipient at %',page_index; END IF;
  seen:=seen||ARRAY(SELECT (value->>'id')::uuid FROM jsonb_array_elements(page->'rules'));
  cursor_data:=page->'next_cursor';
 END LOOP;
 IF seen IS DISTINCT FROM ARRAY(
    SELECT ('50000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid
    FROM generate_series(6000,9000) n ORDER BY n DESC
  ) THEN RAISE EXCEPTION 'Repeated, omitted or misordered rules at scale'; END IF;
END
$test$;
RESET ROLE;

SELECT 'ADM13_SCALE_6000_RECIPIENTS_3001_RULES_PASS' AS proof;
