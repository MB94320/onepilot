\set ON_ERROR_STOP on
-- Reuse the functional fixture. It leaves the source tables and baseline projection
-- in place in this isolated database after exercising the pagination rollback.
\ir admin-access-rule-page.test.pg.sql
\ir admin-access-rule-page.sql

INSERT INTO public.organization_members(organization_id,user_id,role)
SELECT '10000000-0000-0000-0000-000000000001', ('40000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid, 'user'
FROM generate_series(1,6000) n;

INSERT INTO public.canonical_access_grants (
 id,organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at,revoked_at,created_at
)
SELECT ('50000000-0000-0000-0000-'||lpad((100*(n-1)+i)::text,12,'0'))::uuid,
 '10000000-0000-0000-0000-000000000001',
 ('40000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,
 'projects','READ','project',NULL,'allow',NOW(),NULL,NULL,'2026-01-01T00:00:00Z'::timestamptz+i*interval '1 second'
FROM generate_series(1,6000) n CROSS JOIN generate_series(1,20) i;

INSERT INTO public.canonical_access_grants (
 id,organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at,revoked_at,created_at
)
SELECT ('60000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,
 '10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000006000',
 'projects','READ','project',NULL,'allow',NOW(),NULL,NULL,'2026-01-01T00:00:00Z'::timestamptz
FROM generate_series(1,5000) n;

ANALYZE public.organization_members;
ANALYZE public.canonical_access_grants;

DO $plan$
DECLARE row record; plan text:='';
BEGIN
 FOR row IN EXECUTE $sql$
   EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
   SELECT id,created_at FROM public.canonical_access_grants
   WHERE organization_id='10000000-0000-0000-0000-000000000001'
    AND user_id='40000000-0000-0000-0000-000000006000'
    AND (created_at,id)<('2026-01-01T00:00:00Z','60000000-0000-0000-0000-000000003000')
   ORDER BY created_at DESC,id DESC LIMIT 51
 $sql$ LOOP
   plan:=plan||row."QUERY PLAN"||E'\n';
 END LOOP;
 IF position('p6_admin_access_rule_page_idx' in plan)=0
 THEN RAISE EXCEPTION 'Cursor did not use the installed index'; END IF;
 RAISE NOTICE 'Cursor plan: %',plan;
END
$plan$;

SET ROLE authenticated;
SET fixture.aal='aal2';
SET fixture.role='tenant_admin';
SET fixture.allowed_tenant='10000000-0000-0000-0000-000000000001';
DO $scale$
DECLARE
 tenant CONSTANT uuid:='10000000-0000-0000-0000-000000000001';
 recipient CONSTANT uuid:='40000000-0000-0000-0000-000000006000';
 cursor_data jsonb;
 response jsonb;
 batch_ids uuid[];
 seen uuid[]:='{}';
 started timestamptz:=clock_timestamp();
BEGIN
 IF jsonb_array_length(public.p6_admin_access_sources(tenant,ARRAY(
    SELECT ('40000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid
    FROM generate_series(5951,6000) n
 ))->'rules')<>251 THEN RAISE EXCEPTION 'Projection limit no longer signalled'; END IF;

 IF public.p6_admin_access_rule_page(tenant,'40000000-0000-0000-0000-000000005999')#>>'{coverage,returned}'
      IS DISTINCT FROM '20'
 THEN RAISE EXCEPTION 'Adjacent recipient was lost or combined'; END IF;

 FOR i IN 1..101 LOOP
   response:=public.p6_admin_access_rule_page(tenant,recipient,50,(cursor_data->>'created_at')::timestamptz,(cursor_data->>'id')::uuid);
   batch_ids:=ARRAY(SELECT (value->>'id')::uuid FROM jsonb_array_elements(response->'rules'));
   IF cardinality(batch_ids) <> (CASE WHEN i<101 THEN 50 ELSE 20 END)
      OR response#>>'{coverage,has_more}' IS DISTINCT FROM (i<101)::text
      OR response#>>'{coverage,from_start}' IS DISTINCT FROM (i=1)::text
      OR batch_ids && seen
      OR EXISTS(SELECT FROM jsonb_array_elements(response->'rules') r WHERE r->>'user_id'<>recipient::text)
   THEN RAISE EXCEPTION 'Unexpected or duplicate entry on page %',i; END IF;
   seen:=seen||batch_ids;
   cursor_data:=response->'next_cursor';
 END LOOP;
 IF seen IS DISTINCT FROM (
    ARRAY(SELECT ('50000000-0000-0000-0000-'||lpad((599900+n)::text,12,'0'))::uuid
          FROM generate_series(1,20) n ORDER BY n DESC)
    || ARRAY(SELECT ('60000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid
             FROM generate_series(1,5000) n ORDER BY n DESC)
 ) OR cursor_data IS DISTINCT FROM 'null'::jsonb
 THEN RAISE EXCEPTION 'The full history was not returned'; END IF;
 RAISE NOTICE 'ADMIN_ACCESS_RULE_SCALE_PASS employees=6000 added_grants=125000 read_rules=5020 pages=101 elapsed_ms=%',
    round(extract(epoch from (clock_timestamp()-started))*1000);
END
$scale$;
RESET ROLE;
