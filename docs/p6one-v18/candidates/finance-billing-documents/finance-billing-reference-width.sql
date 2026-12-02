-- Forward-only data format expansion. Install after the exact BL acceptance,
-- allocation and BdF issuance candidates. Existing numbers are kept verbatim.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION p6one_billing_drafts.valid_official_reference(p_reference text,p_kind text)
RETURNS boolean LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT CASE WHEN p_reference ~ CASE p_kind WHEN 'bl' THEN
   '^BL-[1-9][0-9]{3}-(00[1-9]|0[1-9][0-9]|[1-9][0-9]{2,9})$' WHEN 'bdf' THEN
   '^BFA-[1-9][0-9]{3}-(00[1-9]|0[1-9][0-9]|[1-9][0-9]{2,9})$' END
 THEN split_part(p_reference,'-',3)::bigint<=2147483647 ELSE false END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.valid_official_reference(text,text)
 FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_billing_drafts.billing_reference_ceiling()
RETURNS integer LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT 2147483647
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.billing_reference_ceiling()
 FROM PUBLIC, anon, authenticated, service_role;

DO $migration$
DECLARE
 v_allocator regprocedure:=to_regprocedure('p6one_delivery.next_number(uuid,text)');
 v_bl_read regprocedure:=to_regprocedure('p6one_billing_drafts.read_accepted_bl_source(uuid,text,boolean)');
 v_bdf_issue regprocedure:=to_regprocedure('p6one_billing_drafts.issue_bdf(uuid,uuid,integer,jsonb)');
 v_reference_checks name[];
 v_definition text;
 v_old text[];
 v_new text[];
BEGIN
 IF v_allocator IS NULL OR v_bl_read IS NULL OR v_bdf_issue IS NULL
    OR to_regclass('p6one_billing_drafts.bdf_line_allocations') IS NULL
    OR EXISTS (SELECT FROM unnest(ARRAY['anon','authenticated','service_role']) actor(role_name)
      WHERE has_function_privilege(actor.role_name,v_allocator,'EXECUTE'))
 THEN RAISE EXCEPTION 'BILLING_REFERENCE_WIDTH_PREREQUISITES'; END IF;

 SELECT array_agg(conname) INTO v_reference_checks FROM pg_constraint
 WHERE conrelid='p6one_billing_drafts.issued_references'::regclass
   AND contype='c' AND convalidated
   AND strpos(pg_get_constraintdef(oid),'^BFA-')>0
   AND strpos(pg_get_constraintdef(oid),'''000''')>0;
 IF cardinality(v_reference_checks) IS DISTINCT FROM 1 THEN
   RAISE EXCEPTION 'BILLING_REFERENCE_WIDTH_REFERENCE_CONSTRAINT_CHANGED';
 END IF;
 EXECUTE format('ALTER TABLE p6one_billing_drafts.issued_references DROP CONSTRAINT %I',v_reference_checks[1]);
 ALTER TABLE p6one_billing_drafts.issued_references
   ADD CONSTRAINT billing_document_official_reference_width CHECK (
     p6one_billing_drafts.valid_official_reference(reference,document_type));

 IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='p6one_delivery.counters'::regclass
   AND conname='p6one_billing_counter_prefix_scope' AND contype='c' AND convalidated
   AND strpos(pg_get_constraintdef(oid),'''BFA''')>0 AND strpos(pg_get_constraintdef(oid),'999')>0)
 THEN RAISE EXCEPTION 'BILLING_REFERENCE_WIDTH_COUNTER_CONSTRAINT_CHANGED'; END IF;
 ALTER TABLE p6one_delivery.counters
   DROP CONSTRAINT p6one_billing_counter_prefix_scope,
   ADD CONSTRAINT p6one_billing_counter_prefix_scope CHECK (
     CASE entity_type
      WHEN 'bl' THEN prefix='BL' AND year>0 AND padding=3 AND counter BETWEEN 1 AND 2147483647
      WHEN 'bdf' THEN prefix='BFA' AND year>0 AND padding=3 AND counter BETWEEN 1 AND 2147483647
      ELSE prefix NOT IN ('BL','BFA')
     END);

 -- Patch canonical anchors in place, preserving OID, owner and existing ACL.
 -- For every other entity keep the existing three-digit ceiling and parsing.
 v_definition:=pg_get_functiondef(v_allocator);
 v_old:=ARRAY[
   'assigned integer := 0;',
   'prefix := CASE p_entity WHEN ''bl'' THEN ''BL'' ELSE ''BFA'' END;',
   'CASE WHEN length(suffix)>3 THEN 1000',
   'FROM unnest(array_append(legacy_prefixes,prefix)) AS candidate),document_type;',
   'IF consumed >= 999 THEN',
   'WHERE greatest(counter_state.counter,consumed)<999',
   $old$lpad(issued::text,3,'0')$old$
 ];
 v_new:=ARRAY[
   'assigned bigint := 0;'||chr(10)||'  reference_limit integer := 999;',
   'prefix := CASE p_entity WHEN ''bl'' THEN ''BL'' ELSE ''BFA'' END;'||chr(10)||
   '      reference_limit := p6one_billing_drafts.billing_reference_ceiling();',
   'CASE WHEN $4 AND length(suffix)<=10 THEN coalesce(nullif(suffix,''''),''0'')::bigint'||
   chr(10)||'                               WHEN $4 THEN 2147483648'||
   chr(10)||'                               WHEN length(suffix)>3 THEN 1000',
   'FROM unnest(array_append(legacy_prefixes,prefix)) AS candidate),document_type,p_entity IN (''bl'',''bdf'');',
   'IF consumed >= reference_limit THEN',
   'WHERE greatest(counter_state.counter,consumed)<reference_limit',
   $new$lpad(issued::text,greatest(3,length(issued::text)),'0')$new$
 ];
 FOR i IN 1..cardinality(v_old) LOOP
   IF (length(v_definition)-length(replace(v_definition,v_old[i],'')))<>length(v_old[i]) THEN
     RAISE EXCEPTION 'BILLING_REFERENCE_WIDTH_ALLOCATOR_ANCHOR_CHANGED_%',i;
   END IF;
   v_definition:=replace(v_definition,v_old[i],v_new[i]);
 END LOOP;
 EXECUTE v_definition;

 v_definition:=pg_get_functiondef(v_bl_read);
 v_old:=ARRAY[$old$p_reference !~ '^BL-[1-9][0-9]{3}-[0-9]{3}$'$old$];
 IF (length(v_definition)-length(replace(v_definition,v_old[1],'')))<>length(v_old[1]) THEN
   RAISE EXCEPTION 'BILLING_REFERENCE_WIDTH_BL_READ_ANCHOR_CHANGED';
 END IF;
 EXECUTE replace(v_definition,v_old[1],
   $new$NOT p6one_billing_drafts.valid_official_reference(p_reference,'bl')$new$);

 v_definition:=pg_get_functiondef(v_bdf_issue);
 v_old:=ARRAY[$old$(item->>'blReference') !~ '^BL-[1-9][0-9]{3}-(?!000)[0-9]{3}$'$old$];
 IF (length(v_definition)-length(replace(v_definition,v_old[1],'')))<>length(v_old[1]) THEN
   RAISE EXCEPTION 'BILLING_REFERENCE_WIDTH_BDF_ISSUE_ANCHOR_CHANGED';
 END IF;
 EXECUTE replace(v_definition,v_old[1],
   $new$NOT p6one_billing_drafts.valid_official_reference(item->>'blReference','bl')$new$);
END
$migration$;

COMMIT;
