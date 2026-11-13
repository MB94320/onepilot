-- Local additive hardening of the existing canonical masters. No grant or RLS widening.
BEGIN;
CREATE FUNCTION p6one_delivery.quality_scope_structure_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE r jsonb:=to_jsonb(NEW); d jsonb:=r->'eight_d'; t jsonb:=r->'five_whys'; item jsonb; k text;
BEGIN
 IF NEW.project_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_projects p WHERE p.id=NEW.project_id AND p.organization_id=NEW.organization_id)
 THEN RAISE EXCEPTION 'QUALITY_PROJECT_SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 IF TG_TABLE_NAME='project_nonconformities' THEN
  IF d->>'version'='1' THEN
   IF jsonb_typeof(d) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(d) key WHERE key<>ALL(ARRAY['version','steps','team','problem','effectiveness','capitalization'])) OR
    jsonb_typeof(d->'steps') IS DISTINCT FROM 'object' OR jsonb_typeof(d->'problem') IS DISTINCT FROM 'object' OR jsonb_typeof(d->'effectiveness') IS DISTINCT FROM 'object' OR jsonb_typeof(d->'capitalization') IS DISTINCT FROM 'string'
   THEN RAISE EXCEPTION 'QUALITY_INVALID_8D'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(d->'steps') key WHERE key<>ALL(ARRAY['d1','d2','d3','d4','d5','d6','d7','d8'])) OR
    EXISTS(SELECT 1 FROM jsonb_object_keys(d->'problem') key WHERE key<>ALL(ARRAY['what','who','where','when','quantity','detection'])) OR
    EXISTS(SELECT 1 FROM jsonb_object_keys(d->'effectiveness') key WHERE key<>ALL(ARRAY['expected','criterion','reviewDate','verifierId','result','effective','comment']))
   THEN RAISE EXCEPTION 'QUALITY_INVALID_8D'; END IF;
   FOREACH k IN ARRAY ARRAY['d1','d2','d3','d4','d5','d6','d7','d8'] LOOP
    item:=d->'steps'->k;
    IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(item) key WHERE key<>ALL(ARRAY['status','summary','evidence'])) OR jsonb_typeof(item->'summary') IS DISTINCT FROM 'string' OR jsonb_typeof(item->'evidence') IS DISTINCT FROM 'string'
    THEN RAISE EXCEPTION 'QUALITY_INVALID_8D'; END IF;
   END LOOP;
   FOR item IN SELECT value FROM jsonb_array_elements(d->'team') LOOP
    IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(item) key WHERE key<>ALL(ARRAY['employeeId','role'])) THEN RAISE EXCEPTION 'QUALITY_INVALID_8D'; END IF;
   END LOOP;
   IF jsonb_typeof(d->'effectiveness'->'effective') NOT IN ('null','boolean') THEN RAISE EXCEPTION 'QUALITY_INVALID_8D'; END IF;
   IF nullif(d->'effectiveness'->>'reviewDate','') IS NOT NULL THEN
    IF d->'effectiveness'->>'reviewDate' !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'QUALITY_INVALID_8D'; END IF;
    PERFORM (d->'effectiveness'->>'reviewDate')::date;
   END IF;
  END IF;
  IF t->>'version'='1' THEN
   IF jsonb_typeof(t) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(t) key WHERE key<>ALL(ARRAY['version','nodes'])) THEN RAISE EXCEPTION 'QUALITY_INVALID_CAUSE_TREE'; END IF;
   FOR item IN SELECT value FROM jsonb_array_elements(t->'nodes') LOOP
    IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(item) key WHERE key<>ALL(ARRAY['id','parentId','cause','nature','category','validated','evidence'])) OR
     item->>'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' OR jsonb_typeof(item->'validated') IS DISTINCT FROM 'boolean' OR jsonb_typeof(item->'evidence') IS DISTINCT FROM 'string'
    THEN RAISE EXCEPTION 'QUALITY_INVALID_CAUSE_TREE'; END IF;
   END LOOP;
  END IF;
 END IF;
 RETURN NEW;
END;$fn$;
REVOKE ALL ON FUNCTION p6one_delivery.quality_scope_structure_guard() FROM PUBLIC;
CREATE TRIGGER p6_quality_scope_structure BEFORE INSERT OR UPDATE ON public.project_risks FOR EACH ROW EXECUTE FUNCTION p6one_delivery.quality_scope_structure_guard();
CREATE TRIGGER p6_quality_scope_structure BEFORE INSERT OR UPDATE ON public.project_nonconformities FOR EACH ROW EXECUTE FUNCTION p6one_delivery.quality_scope_structure_guard();
CREATE TRIGGER p6_quality_scope_structure BEFORE INSERT OR UPDATE ON public.project_actions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.quality_scope_structure_guard();
NOTIFY pgrst,'reload schema';
COMMIT;
